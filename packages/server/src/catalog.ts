import type { McpServer, CallToolResult, ServerContext, ToolAnnotations } from '@modelcontextprotocol/server'
import { z } from 'zod'
import { readFileSync, realpathSync, statSync } from 'node:fs'
import { join, dirname } from 'node:path'

interface Definition {
  name: string
  description: string
  available?: () => boolean
}

export interface Tool extends Definition {
  inputSchema: z.ZodObject
  outputSchema?: z.ZodObject
  annotations?: ToolAnnotations
  guides?: string[]
  run: (input: Record<string, unknown>, context: ServerContext) => CallToolResult | Promise<CallToolResult>
}

// The SDK validates inputs and applies Zod transforms before calling run.
export function defineTool<S extends z.ZodObject>(definition: Omit<Tool, 'inputSchema' | 'run'> & {
  inputSchema: S
  run(input: z.output<S>, context: ServerContext): ReturnType<Tool['run']>
}): Tool {
  return { ...definition, run: (args, ctx) => definition.run(args as z.output<S>, ctx) }
}

export interface Guide extends Definition {
  uri: string
  id?: string
  when?: string
  file?: string
  read?: () => string
}

export interface Catalog {
  tools: Tool[]
  guides?: Guide[]
  guideTool?: string
  guideContract?: (ids: readonly string[], read: (id: string) => string) => Tool
  reservedTools?: string[]
  reservedUris?: string[]
}

function unique(names: string[]) {
  if (names.some(name => !name.trim()) || new Set(names).size !== names.length) {
    throw Error('Duplicate or empty identifier')
  }
}

function guidePath(root: string, file: string) {
  if (!/^[A-Za-z0-9_-]+\.md$/.test(file)) throw Error('Invalid guide filename')
  const path = join(root, file)
  if (dirname(realpathSync(path)) !== realpathSync(root) || !statSync(path).isFile()) {
    throw Error('Invalid guide source')
  }
  return path
}

/** Check the app-owned manifest before registration and during assembly. */
export function checkCatalog(catalog: Catalog, root?: string): string[] {
  const { tools, guides = [], guideTool, reservedTools = [], reservedUris = [] } = catalog
  if ((guides.length || catalog.guideContract) && !guideTool) throw Error('Missing guide tool name')
  unique([...reservedTools, ...tools.map(t => t.name), ...(guideTool ? [guideTool] : [])])
  unique([...reservedUris, ...guides.map(g => g.uri)])
  unique(guides.map(g => g.name))
  unique(guides.map(g => g.id ?? g.name))
  for (const tool of tools) {
    if (!tool.description.trim() || tool.guides?.some(name => !guides.some(g => g.name === name))) {
      throw Error('Invalid tool or guide reference')
    }
  }
  for (const guide of guides) {
    // A custom reader can supply its own loading guidance without changing resource metadata.
    const verbatimEmpty = catalog.guideContract && guide.description === '' && guide.when === undefined
    if (!URL.canParse(guide.uri) || (!verbatimEmpty && !guide.description.trim()) ||
        (guide.when !== undefined && !guide.when.trim()) ||
        (guide.file !== undefined ? (!root || guide.read !== undefined || !statSync(guidePath(root, guide.file)).size)
          : typeof guide.read !== 'function')) throw Error('Invalid guide')
  }
  return [...new Set(guides.flatMap(g => g.file ? [g.file] : []))].sort()
}

function available(item: Definition) { return item.available?.() ?? true }
const denied = () => ({ isError: true, content: [{ type: 'text' as const, text: 'Currently unavailable' }] })

export function registerCatalog(server: McpServer, catalog: Catalog, root?: string) {
  checkCatalog(catalog, root)
  const { tools, guides = [], guideTool } = catalog
  const updates: Array<() => void> = []
  function bind(item: Definition, handle: { enabled: boolean, enable(): void, disable(): void }) {
    updates.push(() => {
      const enabled = available(item)
      if (handle.enabled !== enabled) enabled ? handle.enable() : handle.disable()
    })
  }
  for (const item of tools) {
    const { name, description, annotations, inputSchema, outputSchema } = item
    bind(item, server.registerTool(name, { description, annotations, inputSchema, outputSchema },
      (args, context) => available(item) ? item.run(args, context) : denied()))
  }
  function read(guide: Guide) {
    if (!available(guide)) throw Error('Currently unavailable')
    if (guide.read) return guide.read()
    if (!root || !guide.file) throw Error('Missing guide source')
    return readFileSync(guidePath(root, guide.file), 'utf8')
  }
  for (const guide of guides) {
    const { name, description, uri, when } = guide
    const mimeType = 'text/markdown'
    bind(guide, server.registerResource(name, uri, { description: when ? description + ' ' + when : description, mimeType },
      () => ({ contents: [{ uri, mimeType, text: read(guide) }] })))
  }
  if (guideTool && catalog.guideContract) {
    const contract = catalog.guideContract
    const visible = () => guides.filter(available).map(g => g.id ?? g.name)
    const checked = (id: string) => {
      const guide = guides.find(g => (g.id ?? g.name) === id)
      if (!guide) throw Error('Currently unavailable')
      return read(guide)
    }
    function build(ids: string[]): Tool {
      const item = contract(Object.freeze(ids), checked)
      if (item.name !== guideTool || !item.description.trim()) throw Error('Invalid guide contract')
      return item
    }
    let ids = visible()
    let item = build(ids)
    const handle = server.registerTool(guideTool, {
      description: item.description, annotations: item.annotations,
      inputSchema: item.inputSchema, outputSchema: item.outputSchema
    }, (args, context) => ids.length && available(item) ? item.run(args, context) : denied())
    updates.push(() => {
      const next = visible()
      if (next.length !== ids.length || next.some((id, i) => id !== ids[i])) {
        item = build(next)
        ids = next
        handle.update({ paramsSchema: item.inputSchema, description: item.description,
          annotations: item.annotations, outputSchema: item.outputSchema, enabled: !!ids.length && available(item) })
      } else if (handle.enabled !== (!!ids.length && available(item))) {
        if (handle.enabled) handle.disable()
        else handle.enable()
      }
    })
  } else if (guideTool) {
    server.registerTool(guideTool, {
      description: 'Read a listed Markdown guide by name.',
      inputSchema: z.strictObject({ name: z.string() })
    }, ({ name }) => {
      const guide = guides.find(g => (g.id ?? g.name) === name && available(g))
      return guide ? { content: [{ type: 'text', text: read(guide) }] } : denied()
    })
  }
  function refresh() { for (const update of updates) update() }
  refresh()
  return refresh
}
