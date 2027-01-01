import { z } from 'zod'
import { McpServer } from '@modelcontextprotocol/server'
import { defineTool, registerCatalog } from 'artificium-server'
import { description, name, read, tool, version } from './app.mjs'

// This synthetic peer is shared only by clients of this process.
const workspaces = new Map()
function workspace(key) {
  if (!workspaces.has(key)) workspaces.set(key, { notes: [read()], observers: new Set(), mode: 'offline' })
  return workspaces.get(key)
}
const reply = text => ({ content: [{ type: 'text', text }] })
const text = z.string().trim().min(1).max(512)
const guide = { name: 'review', uri: 'guide://tabula/review', description: 'Review edits.',
  when: 'Read before changing a note.', file: 'review.md' }

export function create({ signal, instanceSignal = signal, path = '/mcp', changed }) {
  const state = workspace(path || '/mcp')
  const { notes, observers } = state
  const writable = () => state.mode === 'edit'
  const server = new McpServer({ name, version })
  const refresh = registerCatalog(server, {
    guides: [guide, { name: 'editing', id: 'workspace.edit', available: writable, uri: 'guide://tabula/editing', description: 'Edit notes.',
      when: 'Before writing a note.', read: () => 'Check current access before editing.' }], guideTool: 'get_skill',
    guideContract: (ids, read) => defineTool({
      name: 'get_skill', description: 'Read a listed workspace skill.',
      annotations: { readOnlyHint: true }, inputSchema: z.strictObject({ skill: z.enum(ids) }),
      outputSchema: z.strictObject({ skill: z.string() }),
      run: ({ skill }) => ({ ...reply(read(skill)), structuredContent: { skill } })
    }),
    tools: [
      { name: tool, description, inputSchema: z.strictObject({}), annotations: { readOnlyHint: true },
        run: () => reply(notes.join('\n')) },
      { name: 'simulate_workspace', description: 'Change this fictional workspace for all test clients.',
        inputSchema: z.strictObject({ mode: z.enum(['offline', 'read', 'edit']) }),
        run: input => {
          state.mode = input.mode
          for (const notify of observers) notify()
          changed?.(path || '/mcp')
          return reply(state.mode)
        } },
      { name: 'create_note', description: 'Append a synthetic note.', guides: [guide.name],
        inputSchema: z.strictObject({ text }), available: writable,
        run: input => {
          signal.throwIfAborted()
          if (!writable()) throw Error('Workspace is read-only')
          notes.push(input.text)
          return reply('Created')
        } },
      { name: 'update_note', description: 'Edit a synthetic note.', guides: [guide.name],
        inputSchema: z.strictObject({ index: z.number().int().nonnegative(), text }), available: writable,
        run: input => {
          signal.throwIfAborted()
          if (!writable() || input.index >= notes.length) throw Error('Cannot edit note')
          notes[input.index] = input.text
          return reply('Updated')
        } }
    ]
  }, import.meta.dirname)
  observers.add(refresh)
  instanceSignal.addEventListener('abort', () => observers.delete(refresh), { once: true })
  return server
}
