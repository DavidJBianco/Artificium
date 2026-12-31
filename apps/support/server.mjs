import { McpServer } from '@modelcontextprotocol/server'
import { serveStdio, StdioServerTransport } from '@modelcontextprotocol/server/stdio'
import { createServer } from 'node:net'
import { lstatSync, unlinkSync } from 'node:fs'
import { name, version, tool, description, read } from './app.mjs'
import { endpoint } from './endpoint.mjs'

function makeServer() {
  const server = new McpServer({ name, version })
  server.registerTool(tool, { description }, async () => ({
    content: [{ type: 'text', text: read() }]
  }))
  return server
}

// The shell holds the exclusive profile lock across this child's lifetime.
const path = endpoint()
if (lstatSync(path, { throwIfNoEntry: false })?.isSocket()) unlinkSync(path)
const clients = new Set()
const listener = createServer(socket => {
  clients.add(socket)
  socket.on('error', () => socket.destroy())
  const session = serveStdio(makeServer, {
    transport: new StdioServerTransport(socket, socket, { maxBufferSize: 1024 * 1024 }),
    onerror: () => console.error('MCP connection error')
  })
  socket.once('close', () => {
    clients.delete(socket)
    void session.close()
  })
})

function stop() {
  listener.close()
  for (const socket of clients) socket.destroy()
  process.stdin.destroy()
}

process.stdin.once('end', stop).resume()
process.once('SIGTERM', stop)
listener.listen(path, () => process.stdout.write('ready\n'))
