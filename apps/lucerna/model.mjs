import { randomUUID } from 'node:crypto'
import { Worker } from 'node:worker_threads'
import { z } from 'zod'
import { McpServer } from '@modelcontextprotocol/server'
import { registerAppResource, registerAppTool, RESOURCE_MIME_TYPE } from '@modelcontextprotocol/ext-apps/server'
import { registerCatalog } from 'artificium-server'
import { description, name, read, tool, version } from './app.mjs'

const viewer = 'ui://lucerna/reader.html'

function reader(signal) {
  let worker, timer
  let queue = Promise.resolve()
  const retire = () => {
    clearTimeout(timer)
    void worker?.terminate()
    worker = undefined
  }
  signal.addEventListener('abort', retire, { once: true })
  return offset => {
    const next = queue.then(() => new Promise((resolve, reject) => {
      signal.throwIfAborted()
      clearTimeout(timer)
      worker ??= new Worker(new URL('./reader.mjs', import.meta.url))
      const active = worker
      const fail = () => { retire(); reject(Error('Reader closed')) }
      active.once('error', fail).once('exit', fail).once('message', page => {
        active.off('error', fail).off('exit', fail)
        timer = setTimeout(retire, 30000)
        resolve(page)
      })
      active.postMessage(offset)
    }))
    queue = next.catch(() => {})
    return next
  }
}

// Reading position belongs to a persistent transport, never a shared bearer.
const readers = new WeakMap()
export function create({ signal, lifetime }) {
  const server = new McpServer({ name, version })

  registerCatalog(server, {
    reservedTools: ['read_document', 'read_preview'], reservedUris: [viewer],
    tools: [{
      name: tool, description, annotations: { readOnlyHint: true },
      inputSchema: z.strictObject({ search: z.string().max(128).optional() }),
      run: ({ search = '' }) => ({ content: [{
        type: 'text', text: read().toLowerCase().includes(search.toLowerCase()) ? read() : 'No match'
      }] })
    }]
  }, import.meta.dirname)
  if (lifetime === 'request') return server
  let state = readers.get(signal)
  if (!state) {
    state = { advance: reader(signal) }
    readers.set(signal, state)
    signal.addEventListener('abort', () => { state.preview = undefined }, { once: true })
  }
  // Only the latest preview can be read, and only from this reader.
  server.registerTool('read_preview', {
    description: 'Read part of the last synthetic page preview.',
    inputSchema: z.strictObject({ handle: z.string(), offset: z.number().int().min(0), size: z.number().int().min(1).max(32) })
  }, ({ handle, offset, size }) => {
    signal.throwIfAborted()
    const preview = state.preview
    if (!preview || preview.id !== handle || preview.expires <= Date.now()) {
      return { isError: true, content: [{ type: 'text', text: 'Preview unavailable' }] }
    }
    return { content: [], _meta: { fragment: preview.text.slice(offset, offset + size) } }
  })
  registerAppTool(server, 'read_document', {
    description: 'Move this reader forward by an optional number of pages.',
    inputSchema: z.strictObject({ advance: z.number().int().min(0).max(10).default(0) }),
    outputSchema: z.object({ page: z.number() }),
    _meta: { ui: { resourceUri: viewer } }
  }, async ({ advance: offset }) => {
    const page = await state.advance(offset)
    signal.throwIfAborted()
    state.preview = { id: randomUUID(), text: read() + ' ' + page, expires: Date.now() + 60000 }
    return { content: [{ type: 'text', text: 'Page ' + page }], structuredContent: { page }, _meta: { preview: state.preview.id } }
  })
  registerAppResource(server, 'Reader', viewer, {}, () => ({
    contents: [{ uri: viewer, mimeType: RESOURCE_MIME_TYPE,
      text: '<!doctype html><html lang="en"><title>Reader</title><details><summary>Atlas of imaginary islands</summary><p>Chart of the glass coast.</p></details></html>' }]
  }))
  return server
}
