import { randomUUID, timingSafeEqual } from 'node:crypto'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { AsyncLocalStorage } from 'node:async_hooks'
import { Transform, Writable, type Duplex } from 'node:stream'
import { once } from 'node:events'
import { createMcpHandler, isLegacyRequest, isJSONRPCNotification, isJSONRPCRequest, isJSONRPCResultResponse,
  isJSONRPCErrorResponse, SUPPORTED_PROTOCOL_VERSIONS, type McpServer } from '@modelcontextprotocol/server'
import { serveStdio, StdioServerTransport } from '@modelcontextprotocol/server/stdio'
import { NodeStreamableHTTPServerTransport, toNodeHandler } from '@modelcontextprotocol/node'

export interface ClientScope {
  readonly id: string
  readonly transport: 'stdio' | 'http'
  readonly lifetime: 'connection' | 'request'
  readonly path: string
  readonly signal: AbortSignal
}
export interface ServerScope extends ClientScope {
  /** A discovery probe can be discarded without closing its stdio connection. */
  readonly instanceSignal: AbortSignal
}
type Factory = (client: ServerScope) => McpServer
export interface HostOptions {
  limit: number | false
  requestLimit?: number | false
  streamLimit?: number | false
  maxBytes?: number
  pendingBytes?: number
  stdioOutputBytes?: number
  stdioWriteMs?: number
  pendingLimit?: number
  handshakeMs?: number
  idleMs?: number
  stdioIdleMs?: number | false
  httpIdleMs?: number
  stdio?: boolean
  create: Factory
  onOpen?: (client: ClientScope) => void
  onClose?: (client: ClientScope) => void
  onError?: (phase: 'setup' | 'transport' | 'cleanup') => void
}
export interface HttpOptions {
  token: string
  port?: number
  paths?: string[]
  authorize?: (path: string) => boolean
  legacy?: 'stateful' | 'stateless' | false
  modern?: boolean
  localhost?: boolean
  capacityStatus?: 429 | 503
}

const MiB = 1024 * 1024
const busyMessage = 'Server busy. This request was not started. Try again in a few seconds.'
function validate(config: HttpOptions) {
  if (typeof config.token !== 'string' || !/^(?=.{32,256}$)[a-zA-Z0-9._~+\/-]+={0,2}$/.test(config.token)) throw Error('Expected a private bearer token')
  const paths = new Set(config.paths ?? ['/mcp'])
  if (!paths.size || [...paths].some(path => !/^\/[a-zA-Z0-9_/-]+$/.test(path))) throw Error('Expected explicit HTTP paths')
  if ((config.modern !== undefined && typeof config.modern !== 'boolean') ||
      (config.localhost !== undefined && typeof config.localhost !== 'boolean') ||
      (config.capacityStatus !== undefined && ![429, 503].includes(config.capacityStatus)) ||
      (config.legacy === false && !config.modern) ||
      ![false, 'stateful', 'stateless'].includes(config.legacy ?? 'stateful')) throw Error('Invalid HTTP policy')
  return paths
}

// Present whole lines separately so adjacent frames cannot consume one another's SDK buffer.
function frames(max: number) {
  let size = 0
  let chunks: Buffer[] = []
  return new Transform({
    transform(chunk: Buffer, _, done) {
      let offset = 0
      while (offset < chunk.length) {
        const end = chunk.indexOf(10, offset)
        const part = chunk.subarray(offset, end < 0 ? chunk.length : end + 1)
        size += part.length
        if (size > max + 1) return done(Error('Stdio frame too large'))
        chunks.push(part)
        if (end < 0) break
        this.push(Buffer.concat(chunks, size))
        size = 0
        chunks = []
        offset = end + 1
      }
      done()
    }
  })
}

function instance(scope: ClientScope, factory: Factory) {
  const lifetime = new AbortController()
  const instanceSignal = AbortSignal.any([scope.signal, lifetime.signal])
  try {
    const server = factory(Object.freeze({ ...scope, instanceSignal }))
    const close = server.server.onclose
    server.server.onclose = () => { lifetime.abort(); close?.() }
    return server
  } catch (error) { lifetime.abort(); throw error }
}

function ceiling(value: number | false) {
  if (value === false) return Infinity
  if (!Number.isSafeInteger(value) || value < 1 || value > 2147483647) throw RangeError('Invalid connection policy')
  return value
}

export function createHost(options: HostOptions) {
  const { handshakeMs = 10000, idleMs = 300000, stdioIdleMs = idleMs, httpIdleMs = idleMs,
    stdioOutputBytes = 64 * MiB, stdioWriteMs = 30000,
    pendingLimit = 32, maxBytes = MiB, pendingBytes = 4 * maxBytes } = options
  const limit = ceiling(options.limit)
  const requestLimit = ceiling(options.requestLimit === undefined ? 64 : options.requestLimit)
  const streamLimit = ceiling(options.streamLimit === undefined ? 16 : options.streamLimit)
  if ([pendingLimit, handshakeMs, idleMs, httpIdleMs, stdioIdleMs === false ? 1 : stdioIdleMs,
    maxBytes, pendingBytes, stdioOutputBytes, stdioWriteMs].some(n => !Number.isSafeInteger(n) || n < 1 || n > 2147483647)
    || maxBytes > 64 * MiB || pendingBytes < maxBytes) throw RangeError('Invalid connection policy')
  let stopped = false, generation = 0, requests = 0, streams = 0, buffered = 0
  let listener: ReturnType<typeof createServer> | undefined
  const uploads = new Set<ServerResponse>()
  const pending = new Set<Promise<void>>()
  const clients = new Set<() => void>()
  const exchanges = new Map<ServerResponse, () => void>()
  const handlers = new Map<string, ReturnType<typeof createMcpHandler>>()
  const current = new AsyncLocalStorage<ClientScope>()
  const sessions = new Map<string, { path: string, version: string, slot: Slot, transport: NodeStreamableHTTPServerTransport }>()
  let attached = false
  function cleanup(fn: () => Promise<void>) {
    const task = Promise.resolve().then(fn).catch(() => { options.onError?.('cleanup') })
    pending.add(task)
    void task.finally(() => pending.delete(task))
  }
  function admit(stream: boolean) {
    if (stream ? streams >= streamLimit : requests >= requestLimit) return
    if (stream) streams++
    else requests++
    let done = false
    return () => {
      if (done) return
      done = true
      if (stream) streams--
      else requests--
    }
  }

  function reserve(transport: ClientScope['transport'], path: string) {
    if (stopped || clients.size >= limit) return
    const abort = new AbortController()
    const scope: ClientScope = Object.freeze({ id: randomUUID(), transport, path, lifetime: 'connection', signal: abort.signal })
    const idle = transport === 'stdio' ? stdioIdleMs : httpIdleMs
    let timer: NodeJS.Timeout | undefined
    let dispose: (() => Promise<void>) | undefined
    let active = 0, established = false
    function schedule() {
      clearTimeout(timer)
      if (abort.signal.aborted || (established && (!idle || active))) return
      timer = setTimeout(release, established && idle ? idle : handshakeMs)
      timer.unref()
    }
    function release() {
      if (!clients.delete(release)) return
      clearTimeout(timer)
      abort.abort()
      if (dispose) cleanup(dispose)
      try { options.onClose?.(scope) } catch { options.onError?.('cleanup') }
    }
    clients.add(release)
    schedule()
    return {
      scope, release,
      open(fn: () => Promise<void>) { dispose = fn; options.onOpen?.(scope) },
      ready() { established = true; schedule() },
      busy() {
        active++
        if (established) clearTimeout(timer)
        return () => { if (--active === 0 && established) schedule() }
      }
    }
  }
  type Slot = NonNullable<ReturnType<typeof reserve>>

  function accept(stream: Duplex, factory: Factory = options.create) {
    if (stream.destroyed) return false
    const slot = options.stdio === false ? undefined : reserve('stdio', '')
    if (!slot) { stream.destroy(); return false }
    const { scope, release } = slot
    const input = frames(maxBytes)
    // Keep the serialized bytes in one queue and time each actual write.
    // A silent reader may never send another frame.
    let timer: NodeJS.Timeout | undefined
    const output = new Writable({
      highWaterMark: stdioOutputBytes + 1,
      write(chunk, _, done) {
        if (chunk.length > stdioOutputBytes) { done(Error('Output budget exceeded')); return }
        timer = setTimeout(release, stdioWriteMs)
        stream.write(chunk, error => { clearTimeout(timer); done(error) })
      }
    })
    output.on('error', release)
    const inflight = new Map<string | number, () => void>()
    stream.once('error', release).once('end', release).once('close', release)
    input.once('error', () => { release(); options.onError?.('transport') })
    scope.signal.addEventListener('abort', () => {
      for (const done of inflight.values()) done()
      inflight.clear()
      clearTimeout(timer)
      output.destroy(output.writableLength ? Error('Connection closed') : undefined)
      input.destroy()
      stream.destroy()
    }, { once: true })
    try {
      const wire = new StdioServerTransport(input, output, { maxBufferSize: maxBytes + 1 })
      const send = wire.send.bind(wire)
      function enqueue(message: Parameters<typeof send>[0]) {
        // SDK send writes the framed message synchronously, including busy responses.
        const sent = send(message)
        if (output.writableLength > stdioOutputBytes) release()
        return sent
      }
      wire.send = async message => {
        // A cancellation can arrive while the response is waiting for drain.
        const id = isJSONRPCResultResponse(message) || isJSONRPCErrorResponse(message) ? message.id : null
        const finish = id == null ? undefined : inflight.get(id)
        try { await enqueue(message) } finally { finish?.() }
      }
      const handle = serveStdio(() => {
        scope.signal.throwIfAborted()
        try {
          const server = instance(scope, factory)
          slot.ready()
          return server
        } catch (error) { release(); throw error }
      }, { transport: wire, maxSubscriptions: streamLimit, onerror: () => { options.onError?.('transport') } })
      const receive = wire.onmessage!
      wire.onmessage = message => {
        if (scope.signal.aborted) return
        // Cancelled calls and closed subscriptions may never produce a final response.
        // Pass cancellation through to the SDK even if the request has already ended.
        if (isJSONRPCNotification(message) && message.method === 'notifications/cancelled') {
          const id = message.params?.requestId
          if (typeof id === 'string' || typeof id === 'number') inflight.get(id)?.()
        } else if (isJSONRPCRequest(message)) {
          if (inflight.has(message.id)) { release(); return }
          const subscription = message.method === 'subscriptions/listen'
          const end = admit(subscription)
          if (!end) {
            void enqueue({ jsonrpc: '2.0', id: message.id, error: { code: -32000, message: busyMessage } }).catch(release)
            return
          }
          const idle = subscription ? undefined : slot.busy()
          const id = message.id
          const finish = () => {
            if (inflight.get(id) !== finish) return
            inflight.delete(id)
            end()
            idle?.()
          }
          inflight.set(id, finish)
        }
        receive(message)
      }
      const closed = wire.onclose
      wire.onclose = () => { release(); closed?.() }
      slot.open(() => handle.close())
      if (scope.signal.aborted) return false
      stream.pipe(input)
      return true
    } catch {
      release()
      options.onError?.('setup')
      return false
    }
  }

  async function parse(req: IncomingMessage) {
    let size = 0
    const chunks: Buffer[] = []
    try {
      for await (const chunk of req.iterator({ destroyOnReturn: false })) {
        if (size + chunk.length > maxBytes) throw RangeError()
        if (buffered + chunk.length > pendingBytes) throw Error('busy')
        buffered += chunk.length
        size += chunk.length
        chunks.push(chunk)
      }
      const body = JSON.parse(Buffer.concat(chunks).toString())
      if (body?.jsonrpc !== '2.0') throw SyntaxError()
      return body
    } finally { buffered -= size }
  }

  /** Attach to an already listening IPv4 loopback server without taking ownership. */
  function httpHandler(config: HttpOptions & { port: number }) {
    if (stopped || attached) throw Error('HTTP unavailable')
    const paths = validate(config)
    const { port, legacy = 'stateful', modern = false, authorize, capacityStatus = 429 } = config
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw RangeError('Invalid listener port')
    const hosts = new Set(['127.0.0.1:' + port])
    if (config.localhost) hosts.add('localhost:' + port)
    const expected = Buffer.from('Bearer ' + config.token)
    attached = true
    async function route(req: IncomingMessage, res: ServerResponse) {
      const epoch = generation
      const reject = (status: number, busy = false) => {
        if (res.headersSent || res.destroyed) return res.destroy()
        req.resume()
        if (status === 401) res.setHeader('WWW-Authenticate', 'Bearer')
        if (busy) {
          res.setHeader('Retry-After', '3')
          res.setHeader('Content-Type', 'text/plain; charset=utf-8')
        }
        res.writeHead(status, { 'cache-control': 'no-store', connection: 'close' }).end(busy ? busyMessage : undefined)
      }
      if (stopped) return reject(503)
      const headers = req.headers
      const path = req.url ?? ''
      if (['host', 'origin', 'authorization', 'mcp-session-id', 'mcp-protocol-version', 'mcp-method', 'mcp-name']
        .some(key => (req.headersDistinct[key]?.length ?? 0) > 1)) return reject(400)
      if (req.socket.localAddress !== '127.0.0.1' || req.socket.localPort !== port ||
          !hosts.has(headers.host ?? '') || (headers.origin !== undefined &&
          ![...hosts].some(host => headers.origin === 'http://' + host))) return reject(403)
      const bearer = Buffer.from(headers.authorization ?? '')
      if (bearer.length !== expected.length || !timingSafeEqual(bearer, expected)) return reject(401)
      if (!paths.has(path)) return reject(404)
      if (authorize && !authorize(path)) return reject(403)
      const method = req.method
      if (!['GET', 'POST', 'DELETE'].includes(method ?? '')) return reject(405)
      let body: Awaited<ReturnType<typeof parse>>
      if (method === 'POST') {
        if (headers['content-type']?.split(';')[0]?.trim() !== 'application/json') return reject(415)
        if (uploads.size >= pendingLimit) return reject(503, true)
        uploads.add(res)
        const deadline = setTimeout(() => res.destroy(), handshakeMs)
        try { body = await parse(req) }
        catch (error) {
          if (error instanceof Error && error.message === 'busy') return reject(503, true)
          return reject(error instanceof RangeError ? 413 : 400)
        } finally { clearTimeout(deadline); uploads.delete(res) }
      }
      const metadata = new Headers()
      for (const key of ['mcp-method', 'mcp-name', 'mcp-protocol-version']) {
        const value = headers[key]
        if (typeof value === 'string') metadata.set(key, value)
      }
      const older = await isLegacyRequest(new Request('http://' + headers.host + path, { method, headers: metadata }), body)
      if (stopped || epoch !== generation || res.destroyed) return reject(503)
      if (authorize && !authorize(path)) return reject(403)
      const id = headers['mcp-session-id']
      const version = headers['mcp-protocol-version']
      if (older ? !legacy : !modern) return reject(400)
      const stateful = older && legacy === 'stateful'
      if (!stateful && id !== undefined) return reject(400)
      if (older && version !== undefined && !SUPPORTED_PROTOCOL_VERSIONS.includes(String(version))) return reject(400)
      let session
      if (stateful && id !== undefined) {
        session = typeof id === 'string' ? sessions.get(id) : undefined
        if (!session || session.path !== path || session.slot.scope.signal.aborted) return reject(404)
        if (body?.method === 'initialize' || (version && version !== session.version)) return reject(400)
      } else if (stateful && (body?.method !== 'initialize' || body.id == null ||
        !SUPPORTED_PROTOCOL_VERSIONS.includes(body.params?.protocolVersion) ||
        (version !== undefined && version !== body.params.protocolVersion))) return reject(400)

      // Control messages bypass active admission only after any upload is parsed.
      const control = method === 'DELETE' || body?.method === 'notifications/cancelled' ||
        body?.method === 'notifications/initialized' || (method === 'POST' && body?.method === undefined)
      const stream = method === 'GET' || (!older && body?.method === 'subscriptions/listen')
      const end = control ? () => {} : admit(stream)
      if (!end) return reject(capacityStatus, true)
      const idle = !control && !stream ? session?.slot.busy() : undefined
      const abort = new AbortController()
      const finish = () => {
        if (!exchanges.delete(res)) return
        end()
        idle?.()
        abort.abort()
      }
      exchanges.set(res, finish)
      res.once('finish', finish).once('close', finish)
      if (!stateful) {
        let handler = handlers.get(path)
        if (!handler) {
          handler = createMcpHandler(() => {
            const scope = current.getStore()!
            scope.signal.throwIfAborted()
            return instance(scope, options.create)
          }, { legacy: legacy === 'stateless' ? 'stateless' : 'reject',
            maxRequestBodySize: maxBytes, maxSubscriptions: streamLimit,
            onerror: () => options.onError?.('transport') })
          handlers.set(path, handler)
        }
        const scope: ClientScope = Object.freeze({ id: randomUUID(), lifetime: 'request',
          transport: 'http', path, signal: abort.signal })
        const run = toNodeHandler(handler, { maxRequestBodySize: maxBytes })
        await current.run(scope, () => run(req, res, body))
        return
      }
      if (session) {
        await session.transport.handleRequest(req, res, body)
        return
      }
      const slot = reserve('http', path)
      if (!slot) return reject(capacityStatus, true)
      const { scope, release } = slot
      let key: string | undefined
      try {
        const transport = new NodeStreamableHTTPServerTransport({
          sessionIdGenerator: randomUUID, enableJsonResponse: true, maxRequestBodySize: maxBytes,
          onsessioninitialized: session => {
            scope.signal.throwIfAborted()
            key = session
            sessions.set(session, { path, version: body.params.protocolVersion, transport, slot })
            slot.ready()
          },
          onsessionclosed: release
        })
        slot.open(async () => {
          if (key) sessions.delete(key)
          await transport.close()
        })
        scope.signal.throwIfAborted()
        const server = instance(scope, options.create)
        await server.connect(transport)
        if (scope.signal.aborted || res.destroyed) { release(); return reject(503) }
        await transport.handleRequest(req, res, body)
        if (!key || res.statusCode >= 400) release()
      } catch {
        release()
        options.onError?.('setup')
        reject(500)
      }
    }
    return (req: IncomingMessage, res: ServerResponse) => {
      void route(req, res).catch(() => { options.onError?.('transport'); res.destroy() })
    }
  }

  async function listenHttp(config: HttpOptions) {
    if (stopped || listener || attached) throw Error('HTTP unavailable')
    validate(config)
    listener = createServer({ requestTimeout: handshakeMs, headersTimeout: handshakeMs })
    try {
      listener.listen(config.port ?? 0, '127.0.0.1')
      await once(listener, 'listening', { signal: AbortSignal.timeout(handshakeMs) })
      const address = listener.address()
      if (!address || typeof address === 'string') throw Error('HTTP bind failed')
      listener.on('request', httpHandler({ ...config, port: address.port }))
      return 'http://127.0.0.1:' + address.port
    } catch (error) {
      listener.close()
      listener = undefined
      throw error
    }
  }

  function invalidate() {
    generation++
    for (const release of [...clients]) release()
    for (const [res, finish] of exchanges) { finish(); res.destroy() }
    for (const handler of handlers.values()) cleanup(() => handler.close())
    handlers.clear()
  }

  async function close() {
    stopped = true
    invalidate()
    for (const res of uploads) res.destroy()
    listener?.close()
    listener?.closeAllConnections()
    let timeout: NodeJS.Timeout | undefined
    try {
      await Promise.race([Promise.all([...pending]), new Promise((_, reject) => {
        timeout = setTimeout(() => reject(Error('Cleanup timed out')), 3000)
      })])
    } finally { clearTimeout(timeout) }
  }

  // A bus belongs to a single route and generation. Never publish across paths.
  function notifications(path: string) { return handlers.get(path)?.notify }

  return { accept, notifications, httpHandler, listenHttp, invalidate, close, get count() { return clients.size },
    get activeRequests() { return requests }, get activeStreams() { return streams } }
}
