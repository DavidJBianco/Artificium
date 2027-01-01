import { createServer } from 'node:http'
import { once } from 'node:events'
import { randomBytes } from 'node:crypto'
import { WebSocketServer } from 'ws'

// Independent fixture peer. Only the app owns the upgrade path and listener.
export async function startListener(host, http) {
  const peer = randomBytes(32).toString('hex')
  const listener = createServer()
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 1024 })
  listener.listen(0, '127.0.0.1')
  await once(listener, 'listening')
  const port = listener.address().port
  const authority = '127.0.0.1:' + port
  listener.on('upgrade', (req, socket, head) => {
    socket.on('error', () => socket.destroy())
    if (req.url !== '/workspace' || req.headers.host !== authority ||
        req.headers.origin || req.headers['sec-websocket-protocol'] !== peer || sockets.clients.size >= 4) {
      socket.destroy()
      return
    }
    sockets.handleUpgrade(req, socket, head, ws => {
      ws.on('error', () => ws.terminate())
      ws.on('message', bytes => { if (bytes.toString() === 'ping') ws.send('pong') })
    })
  })
  listener.on('request', http ? host.httpHandler({ ...http, port, paths: ['/mcp', '/mcp/east'] })
    : (_req, res) => res.writeHead(404).end())
  return {
    base: 'http://' + authority, peer,
    close() {
      for (const client of sockets.clients) client.terminate()
      sockets.close()
      listener.close()
      listener.closeAllConnections()
    }
  }
}
