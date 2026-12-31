import { randomUUID, timingSafeEqual } from 'node:crypto'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { Duplex } from 'node:stream'
import { once } from 'node:events'
import type { McpServer } from '@modelcontextprotocol/server'
import { serveStdio, StdioServerTransport } from '@modelcontextprotocol/server/stdio'
import { NodeStreamableHTTPServerTransport } from '@modelcontextprotocol/node'

export interface ClientScope {
  readonly id: string
  readonly transport: 'stdio' | 'http'
  readonly path: string
  readonly signal: AbortSignal
}

export interface HostOptions {
  limit: number
  handshakeMs?: number
  idleMs?: number
  create: (client: ClientScope) => McpServer
  onOpen?: (client: ClientScope) => void
  onClose?: (client: ClientScope) => void
  onError?: (phase: 'setup' | 'transport' | 'cleanup') => void
}

export interface HttpOptions {
  token: string
  port?: number
  paths?: string[]
  authorize?: (path: string) => boolean
}

const revision = '2025-11-25'
const maxBody = 1024 * 1024

function matches(value: string | undefined, expected: Buffer) {
  const supplied = Buffer.from(value ?? '')
  return supplied.length === expected.length && timingSafeEqual(supplied, expected)
}

async function parse(req: IncomingMessage) {
  let size = 0
  const chunks: Buffer[] = []
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length
    if (size > maxBody) throw RangeError()
    chunks.push(chunk)
  }
  const data = JSON.parse(Buffer.concat(chunks).toString())
  if (data?.jsonrpc !== '2.0') throw SyntaxError()
  return data
}

/** One host owns both transports for one application generation. */
export function createHost(options: HostOptions) {
  const { limit, handshakeMs = 10000, idleMs = 300000 } = options
  if (!Number.isSafeInteger(limit) || limit < 1 ||
      [handshakeMs, idleMs].some(n => !Number.isInteger(n) || n < 1 || n > 2147483647)) {
    throw RangeError('Invalid connection policy')
  }
  let stopped = false
  const clients = new Map<string, () => void>()
  const sessions = new Map<string, {
    path: string, transport: NodeStreamableHTTPServerTransport,
    release: () => void, touch: () => void
  }>()
  const pending = new Set<Promise<void>>()
  let listener: ReturnType<typeof createServer> | undefined

  function reserve(kind: ClientScope['transport'], path: string) {
    if (stopped || clients.size >= limit) return
    const abort = new AbortController()
    const scope: ClientScope = Object.freeze({ id: randomUUID(), transport: kind, path, signal: abort.signal })
    let timer: NodeJS.Timeout
    let dispose: (() => Promise<void>) | undefined
    function touch(ms = idleMs) {
      if (abort.signal.aborted) return
      clearTimeout(timer)
      timer = setTimeout(release, ms)
      timer.unref()
    }
    function release() {
      if (!clients.delete(scope.id)) return
      abort.abort()
      clearTimeout(timer)
      const done = Promise.resolve().then(() => dispose?.()).catch(() => options.onError?.('cleanup'))
      pending.add(done)
      void done.finally(() => pending.delete(done))
      try { options.onClose?.(scope) } catch { options.onError?.('cleanup') }
    }
    clients.set(scope.id, release)
    touch(handshakeMs)
    return {
      scope, release, touch,
      open(cleanup: () => Promise<void>) {
        dispose = cleanup
        options.onOpen?.(scope)
      }
    }
  }

  function accept(stream: Duplex) {
    if (stream.destroyed) return false
    const slot = reserve('stdio', '')
    if (!slot) { stream.destroy(); return false }
    const { scope, release, touch } = slot
    stream.once('error', release).once('end', release).once('close', release)
    try {
      const handle = serveStdio(() => {
        if (scope.signal.aborted) throw Error('Closed client')
        try {
          const server = options.create(scope)
          touch()
          stream.on('data', () => touch())
          return server
        } catch (error) { release(); throw error }
      }, {
        transport: new StdioServerTransport(stream, stream, { maxBufferSize: maxBody }),
        onerror: () => { options.onError?.('transport'); release() }
      })
      slot.open(async () => { stream.destroy(); await handle.close() })
      return true
    } catch {
      stream.destroy()
      release()
      options.onError?.('setup')
      return false
    }
  }

  async function listenHttp(config: HttpOptions) {
    if (stopped || listener) throw Error('HTTP unavailable')
    if (!/^[A-Za-z0-9._~-]{32,256}$/.test(config.token)) throw Error('Expected a private bearer token')
    const bearer = Buffer.from('Bearer ' + config.token)
    const paths = new Set(config.paths ?? ['/mcp'])
    if (!paths.size || [...paths].some(path => !/^\/[a-zA-Z0-9_/-]+$/.test(path))) {
      throw Error('Expected explicit HTTP paths')
    }
    let authority = ''
    async function route(req: IncomingMessage, res: ServerResponse) {
      const reject = (status: number) => {
        if (res.headersSent) return res.destroy()
        req.resume()
        res.writeHead(status, { 'cache-control': 'no-store', connection: 'close' }).end()
      }
      const headers = req.headers
      const path = req.url ?? ''
      if (stopped) return reject(503)
      if (['host', 'origin', 'authorization', 'mcp-session-id', 'mcp-protocol-version']
        .some(key => (req.headersDistinct[key]?.length ?? 0) > 1)) return reject(400)
      if (headers.host !== authority || (headers.origin !== undefined &&
          headers.origin !== 'http://' + authority)) return reject(403)
      if (!matches(headers.authorization, bearer)) return reject(401)
      if (!paths.has(path)) return reject(404)
      if (config.authorize && !config.authorize(path)) return reject(403)
      const method = req.method
      if (!['GET', 'POST', 'DELETE'].includes(method ?? '')) return reject(405)
      const version = headers['mcp-protocol-version']
      if (version !== undefined && version !== revision) return reject(400)
      let body
      if (method === 'POST') {
        if (headers['content-type']?.split(';')[0]?.trim() !== 'application/json') return reject(415)
        // Enforce the same streaming bound for fixed and chunked requests.
        // Closing from headers alone can reset an in-flight upload before
        // the client receives the 413 response on macOS.
        try { body = await parse(req) } catch (e) { return reject(e instanceof RangeError ? 413 : 400) }
      }
      if (stopped) return reject(503)
      if (config.authorize && !config.authorize(path)) return reject(403)
      const id = headers['mcp-session-id']
      if (id !== undefined) {
        const entry = typeof id === 'string' && sessions.get(id)
        if (!entry || entry.path !== path) return reject(404)
        if (body?.method === 'initialize' || version !== revision) return reject(400)
        if (method !== 'GET') entry.touch()
        await entry.transport.handleRequest(req, res, body)
        return
      }
      if (body?.method !== 'initialize' || body.params?.protocolVersion !== revision ||
          body.id == null) return reject(400)
      const slot = reserve('http', path)
      if (!slot) return reject(429)
      const { scope, release, touch } = slot
      let key: string | undefined
      try {
        const transport = new NodeStreamableHTTPServerTransport({
          sessionIdGenerator: randomUUID, enableJsonResponse: true,
          supportedProtocolVersions: [revision], maxRequestBodySize: maxBody,
          onsessioninitialized: session => {
            if (scope.signal.aborted) throw Error('Expired handshake')
            key = session
            sessions.set(session, { path, transport, release, touch })
            touch()
          },
          onsessionclosed: () => release()
        })
        slot.open(async () => {
          if (key) sessions.delete(key)
          await transport.close()
        })
        const server = options.create(scope)
        await server.connect(transport)
        if (scope.signal.aborted) return reject(503)
        await transport.handleRequest(req, res, body)
        if (!key || res.statusCode >= 400) release()
      } catch {
        release()
        options.onError?.('setup')
        reject(500)
      }
    }

    listener = createServer({ requestTimeout: handshakeMs, headersTimeout: handshakeMs }, (req, res) => {
      void route(req, res).catch(() => { options.onError?.('transport'); res.destroy() })
    })
    try {
      listener.listen(config.port ?? 0, '127.0.0.1')
      await once(listener, 'listening', { signal: AbortSignal.timeout(handshakeMs) })
    } catch (error) {
      listener.close()
      listener = undefined
      throw error
    }
    const address = listener.address()
    if (!address || typeof address === 'string') throw Error('HTTP bind failed')
    authority = '127.0.0.1:' + address.port
    return 'http://' + authority
  }

  function invalidate() {
    for (const release of [...clients.values()]) release()
  }

  async function close() {
    stopped = true
    invalidate()
    listener?.close()
    listener?.closeAllConnections()
    let timeout: NodeJS.Timeout | undefined
    try {
      await Promise.race([Promise.all([...pending]), new Promise((_, reject) => {
        timeout = setTimeout(() => reject(Error('Cleanup timed out')), 3000)
      })])
    } finally { clearTimeout(timeout) }
  }

  return { accept, listenHttp, invalidate, close, get count() { return clients.size } }
}
