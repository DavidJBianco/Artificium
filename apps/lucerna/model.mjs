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

export function create({ signal }) {
  const server = new McpServer({ name, version })
  const advance = reader(signal)
  registerCatalog(server, {
    reservedTools: ['read_document'], reservedUris: [viewer],
    tools: [{
      name: tool, description, annotations: { readOnlyHint: true },
      inputSchema: z.strictObject({ search: z.string().max(128).optional() }),
      run: ({ search = '' }) => ({ content: [{
        type: 'text', text: read().toLowerCase().includes(search.toLowerCase()) ? read() : 'No match'
      }] })
    }]
  }, import.meta.dirname)
  registerAppTool(server, 'read_document', {
    description: 'Move this reader forward by an optional number of pages.',
    inputSchema: z.strictObject({ advance: z.number().int().min(0).max(10).default(0) }),
    outputSchema: z.object({ page: z.number() }),
    _meta: { ui: { resourceUri: viewer } }
  }, async ({ advance: offset }) => {
    const page = await advance(offset)
    return { content: [{ type: 'text', text: 'Page ' + page }], structuredContent: { page } }
  })
  registerAppResource(server, 'Reader', viewer, {}, () => ({
    contents: [{ uri: viewer, mimeType: RESOURCE_MIME_TYPE,
      text: '<!doctype html><html lang="en"><title>Reader</title><details><summary>Atlas of imaginary islands</summary><p>Chart of the glass coast.</p></details></html>' }]
  }))
  return server
}
