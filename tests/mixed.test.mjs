import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { randomBytes } from 'node:crypto'
import { createServer, request } from 'node:http'
import { Duplex, PassThrough } from 'node:stream'
import { createInterface } from 'node:readline'
import { setTimeout as wait } from 'node:timers/promises'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { z } from 'zod'
import { McpServer } from '@modelcontextprotocol/server'
import { createHost } from 'artificium-server'

const token = randomBytes(32).toString('base64')
const auth = { authorization: 'Bearer ' + token }
const headers = { ...auth, 'content-type': 'application/json', accept: 'application/json, text/event-stream' }
const info = { name: 'local-fixture', version: '1' }
const modern = '2026-07-28'
const pin = { pin: modern }
const init = { jsonrpc: '2.0', id: 1, method: 'initialize',
  params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: info } }
const list = { jsonrpc: '2.0', id: 2, method: 'tools/list' }
function create(scope) {
  const server = new McpServer(info)
  server.registerTool('scope', {}, () => ({ content: [{ type: 'text', text: scope.path + '-' + scope.lifetime }] }))
  return server
}
async function setup(t, opts = {}, config = {}, embedded = false) {
  const host = createHost({ limit: 1, create, ...opts })
  const options = { token, modern: true, paths: ['/mcp', '/more'], ...config }
  let base, listener
  if (embedded) {
    listener = createServer()
    listener.listen(0, '127.0.0.1')
    await once(listener, 'listening')
    const port = listener.address().port
    const route = host.httpHandler({ ...options, port })
    listener.on('request', (req, res) => req.url === '/peer' ? res.end('peer') : route(req, res))
    base = 'http://127.0.0.1:' + port
  } else base = await host.listenHttp(options)
  const clients = []
  t.after(async () => {
    await Promise.allSettled(clients.map(c => c.close()))
    await host.close()
    listener?.close()
    listener?.closeAllConnections()
  })
  const url = base + '/mcp'
  async function connect(mode, path = '/mcp') {
    const c = new Client(info, { versionNegotiation: { mode } })
    const transport = new StreamableHTTPClientTransport(new URL(base + path), { requestInit: { headers: auth } })
    clients.push(c)
    await c.connect(transport)
    return { c, transport }
  }
  async function send(data, extra = {}) {
    const r = await fetch(url, { method: 'POST', headers: { ...headers, ...extra }, body: JSON.stringify(data) })
    await r.text()
    return r
  }
  return { host, base, url, connect, send }
}
const call = async c => (await c.callTool({ name: 'scope', arguments: {} })).content[0].text

for (const embedded of [false, true]) {
  for (const legacy of ['stateful', 'stateless']) {
    test('mixed HTTP, embedded=' + embedded + ', legacy=' + legacy, { timeout: 9000 }, async t => {
      const { host, base, connect, send } = await setup(t, {}, { legacy }, embedded)
      const newer = embedded ? await connect(pin) : undefined
      const old = await connect('legacy')
      const next = newer ?? await connect(pin)
      const auto = await connect('auto', '/more')
      const stateful = legacy === 'stateful'
      assert.equal(!!old.transport.sessionId, stateful)
      assert.equal(next.transport.sessionId, undefined)
      assert.equal(auto.c.getProtocolEra(), 'modern')
      for (let n = 0; n < 2; n++) {
        assert.deepEqual(await Promise.all([call(old.c), call(next.c), call(auto.c)]),
          [stateful ? '/mcp-connection' : '/mcp-request', '/mcp-request', '/more-request'])
      }
      assert.equal(host.count, stateful ? 1 : 0)
      const denied = await send(init, { authorization: '' })
      assert.equal(denied.status, 401)
      assert.equal(denied.headers.get('www-authenticate'), 'Bearer')
      assert.equal((await send(list, { 'mcp-session-id': 'stale' })).status, stateful ? 404 : 400)
      await old.c.close()
      assert.equal(host.count, stateful ? 1 : 0)
      if (stateful) {
        const r = await fetch(base + '/mcp', { method: 'DELETE',
          headers: { ...auth, 'mcp-session-id': old.transport.sessionId, 'mcp-protocol-version': '2025-11-25' } })
        assert.equal(r.status, 200)
      }
      assert.equal(host.count, 0)
      await host.close()
      if (embedded) assert.equal(await (await fetch(base + '/peer')).text(), 'peer')
    })
  }
}

test('explicit transport restrictions and invalid configurations', async t => {
  const { host, send, connect } = await setup(t, { stdio: false }, { legacy: false })
  assert.equal(host.accept(new PassThrough()), false)
  assert.equal((await send(init)).status, 400)
  assert.equal(await call((await connect(pin)).c), '/mcp-request')
  assert.throws(() => createHost({ limit: 1, create, maxBytes: 0 }))
  const other = createHost({ limit: 1, create })
  for (const bad of ['x'.repeat(33) + '=a', 'x'.repeat(33) + '\n', 'x'.repeat(33) + ' ']) {
    await assert.rejects(other.listenHttp({ token: bad }))
  }
  await assert.rejects(other.listenHttp({ token, legacy: false, modern: false }))
  await other.close()
})

test('disabled ceilings retain accounting and independent upload limits', async t => {
  for (const opt of ['limit', 'requestLimit', 'streamLimit']) {
    for (const value of [0, true, null, Infinity]) assert.throws(() => createHost({ limit: 1, create, [opt]: value }))
  }
  assert.throws(() => createHost({ limit: false, create, pendingLimit: false }))
  const { host, connect, send } = await setup(t, {
    limit: false, requestLimit: false, streamLimit: false, maxBytes: 2048
  })
  const modern = await connect(pin)
  const sub = await modern.c.listen({ toolsListChanged: true })
  assert.equal(host.activeStreams, 1)
  const first = await connect('legacy')
  await connect('legacy')
  assert.equal(host.count, 2)
  assert.equal((await send({ ...list, extra: 'x'.repeat(2048) })).status, 413)
  assert.equal(await call(first.c), '/mcp-connection')
  await sub.close()
})

test('a partial initialization cannot cross invalidate', { timeout: 5000 }, async t => {
  const seen = Promise.withResolvers()
  const { host, url, send } = await setup(t, {}, { authorize() { seen.resolve(); return true } })
  const req = request(url, { method: 'POST', headers })
  const response = once(req, 'response')
  const data = JSON.stringify(init)
  req.write(data.slice(0, 30))
  await seen.promise
  host.invalidate()
  req.end(data.slice(30))
  const [res] = await response
  res.resume()
  assert.equal(res.statusCode, 503)
  assert.equal(res.headers['retry-after'], undefined)
  assert.equal(host.count, 0)
  assert.equal((await send(init)).status, 200)
})

test('active calls defer idle expiry and excess requests leave clients intact', { timeout: 6500 }, async t => {
  const entered = Promise.withResolvers(), resume = Promise.withResolvers()
  const { host, connect, send } = await setup(t, { httpIdleMs: 200, requestLimit: 1, create(scope) {
    const server = create(scope)
    server.registerTool('pause', {}, async () => {
      entered.resolve()
      await resume.promise
      return { content: [] }
    })
    return server
  } })
  const newer = await connect(pin)
  const { c, transport } = await connect('legacy')
  const pending = c.callTool({ name: 'pause', arguments: {} })
  try {
    await entered.promise
    await wait(300)
    assert.equal(host.count, 1)
    assert.equal(host.activeRequests, 1)
    const busy = await send(list, { 'mcp-session-id': transport.sessionId })
    assert.equal(busy.status, 429)
    assert.equal(busy.headers.get('retry-after'), '3')
  } finally { resume.resolve() }
  await pending
  assert.equal(await call(c), '/mcp-connection')
  assert.equal(await call(newer.c), '/mcp-request')
  await wait(300)
  assert.equal(host.activeRequests, 0)
  assert.equal(host.count, 0)
})

function relay(host, factory) {
  const input = new PassThrough(), output = new PassThrough()
  const lines = createInterface({ input: output })[Symbol.asyncIterator]()
  const stream = Duplex.from({ readable: input, writable: output })
  assert.ok(host.accept(stream, factory))
  return { input, stream, send: msg => input.write(JSON.stringify(msg) + '\n'),
    next: async () => JSON.parse((await lines.next()).value) }
}

test('reverse stdio openings, discovery probe disposal and quiet relays', { timeout: 4500 }, async t => {
  const scopes = []
  const host = createHost({ limit: 2, idleMs: 50, stdioIdleMs: false, create })
  t.after(() => host.close())
  const a = relay(host, s => { scopes.push(['a', s]); return create(s) })
  const b = relay(host, s => { scopes.push(['b', s]); return create(s) })
  b.send({ jsonrpc: '2.0', method: 'server/discover', id: 7, params: { _meta: {
    'io.modelcontextprotocol/protocolVersion': modern, 'io.modelcontextprotocol/clientCapabilities': {},
    'io.modelcontextprotocol/clientInfo': info
  } } })
  assert.ok((await b.next()).result)
  b.send(init)
  assert.ok((await b.next()).result)
  a.send(init)
  assert.ok((await a.next()).result)
  assert.deepEqual(scopes.map(([label]) => label), ['b', 'b', 'a'])
  assert.equal(scopes[0][1].id, scopes[1][1].id)
  assert.equal(scopes[0][1].instanceSignal.aborted, true)
  assert.equal(scopes[0][1].signal.aborted, false)
  await wait(100)
  assert.equal(host.count, 2)
  host.invalidate()
  assert.ok(scopes.every(([, s]) => s.signal.aborted && s.instanceSignal.aborted))
})

test('byte ceilings apply to each stdio line and fixed or chunked uploads', { timeout: 6000 }, async t => {
  const maxBytes = 1024
  const { host, url, send } = await setup(t, { maxBytes, limit: 2 })
  const padded = JSON.stringify(init).padEnd(maxBytes)
  const a = relay(host)
  a.input.write(padded + '\n' + JSON.stringify(list) + '\n')
  assert.ok((await a.next()).result)
  assert.ok((await a.next()).result)
  assert.equal((await fetch(url, { method: 'POST', headers, body: padded })).status, 200)
  assert.equal((await send('X'.repeat(maxBytes))).status, 413)
  const response = await fetch(url, { method: 'POST', headers, duplex: 'half',
    body: (async function * () { yield padded; yield ' ' })() })
  assert.equal(response.status, 413)
  a.input.write(padded + ' \n')
  await new Promise(resolve => a.stream.once('close', resolve))
  assert.equal(host.count, 1)
})

test('legacy session negotiation preserves earlier revisions and missing follow-up headers', async t => {
  const { send } = await setup(t, { limit: 3 })
  for (const protocolVersion of ['2025-03-26', '2025-06-18', '2025-11-25']) {
    const r = await send({ ...init, params: { ...init.params, protocolVersion } })
    assert.equal(r.status, 200)
    const session = { 'mcp-session-id': r.headers.get('mcp-session-id') }
    assert.ok(session['mcp-session-id'])
    assert.equal((await send(list, session)).status, 200)
    assert.equal((await send(list, { ...session, 'mcp-protocol-version': protocolVersion })).status, 200)
    assert.equal((await send(list, { ...session, 'mcp-protocol-version': modern })).status, 400)
  }
})

test('stdio overload rejects only the excess request and recovers capacity', { timeout: 5000 }, async t => {
  const gate = Promise.withResolvers()
  const host = createHost({ limit: 1, requestLimit: 1, create(scope) {
    const server = create(scope)
    server.registerTool('wait', {}, async () => { await gate.promise; return { content: [] } })
    return server
  } })
  t.after(() => host.close())
  const stream = relay(host)
  stream.send(init)
  await stream.next()
  stream.send({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'wait', arguments: {} } })
  stream.send(list)
  const error = await stream.next()
  assert.equal(error.id, list.id)
  assert.match(error.error.message, /busy.*not started.*try again/i)
  gate.resolve()
  assert.equal((await stream.next()).id, 3)
  await wait(0)
  stream.send(list)
  assert.ok((await stream.next()).result)
})

// Drive the SDK's cancellation and subscription protocols over real stdio framing.
async function stdioClient(t, host, mode) {
  const client = new Client(info, { versionNegotiation: { mode } })
  const stream = new Duplex({
    read() {},
    write(data, _, done) {
      const message = JSON.parse(data)
      queueMicrotask(() => transport.onmessage?.(message))
      done()
    }
  })
  const transport = {
    async start() {},
    async send(message) { stream.push(JSON.stringify(message) + '\n') },
    async close() { stream.push(null); this.onclose?.() }
  }
  assert.ok(host.accept(stream))
  t.after(() => client.close())
  await client.connect(transport)
  await client.listTools()
  return client
}

for (const mode of ['legacy', pin]) {
  test('stdio cancellation frees a slot without reconnecting, ' + (mode.pin ?? mode), { timeout: 5000 }, async t => {
    let started, cancelled, finish
    const host = createHost({ limit: 2, requestLimit: 1, create(scope) {
      const server = create(scope)
      server.registerTool('hold', {}, async ctx => {
        ctx.mcpReq.signal.addEventListener('abort', () => cancelled.resolve(), { once: true })
        started.resolve()
        await finish.promise
        return { content: [] }
      })
      return server
    } })
    t.after(() => host.close())
    const client = await stdioClient(t, host, mode)
    const peer = await stdioClient(t, host, mode)
    for (let i = 0; i < 3; i++) {
      started = Promise.withResolvers()
      cancelled = Promise.withResolvers()
      finish = Promise.withResolvers()
      const controller = new AbortController()
      const result = client.callTool({ name: 'hold', arguments: {} }, { signal: controller.signal })
      await started.promise
      try {
        assert.equal(host.activeRequests, 1)
        controller.abort()
        await assert.rejects(result)
        await cancelled.promise
        assert.equal(host.activeRequests, 0)
        assert.equal(await call(peer), '-connection')
      } finally { finish.resolve() }
      assert.equal(await call(client), '-connection')
      assert.equal(host.count, 2)
    }
  })
}

test('closing a modern stdio subscription permits repeated listens on the same connection',
  { timeout: 5000 }, async t => {
    const host = createHost({ limit: 1, streamLimit: 1, create })
    t.after(() => host.close())
    const client = await stdioClient(t, host, pin)
    for (let i = 0; i < 3; i++) {
      const sub = await client.listen({ toolsListChanged: true })
      assert.equal(host.activeStreams, 1)
      await sub.close()
      await client.listTools()
      assert.equal(host.activeStreams, 0)
      assert.equal(host.count, 1)
    }
  })

test('stdio cancellation is scoped to the sending connection and settles only once', async t => {
  const gate = Promise.withResolvers(), started = Promise.withResolvers()
  const host = createHost({ limit: 2, requestLimit: 1, create(scope) {
    const server = create(scope)
    server.registerTool('hold', {}, async () => { started.resolve(); await gate.promise; return { content: [] } })
    return server
  } })
  t.after(async () => { gate.resolve(); await host.close() })
  const a = relay(host), b = relay(host)
  for (const c of [a, b]) { c.send(init); await c.next() }
  const cancel = { jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: 10 } }
  a.send({ jsonrpc: '2.0', method: 'tools/call', id: 10, params: { name: 'hold', arguments: {} } })
  await started.promise
  b.send(cancel)
  b.send(list)
  assert.match((await b.next()).error.message, /busy/i)
  a.send(cancel)
  a.send(cancel)
  a.send(list)
  assert.ok((await a.next()).result)
  gate.resolve()
  a.send(cancel)
  a.send({ ...list, id: 11 })
  assert.equal((await a.next()).id, 11)
  await wait(0)
  assert.equal(host.activeRequests, 0)
  assert.equal(host.count, 2)
})

test('a 14 MiB synthetic payload fits a 23 MiB policy over HTTP and stdio', { timeout: 30000 }, async t => {
  const { send, host } = await setup(t, { limit: 2, maxBytes: 23 * 1024 * 1024, create(scope) {
    const server = create(scope)
    server.registerTool('upload', { inputSchema: z.strictObject({ media: z.string() }) }, ({ media }) => {
      sizes.push(Buffer.from(media, 'base64').length)
      return { content: [] }
    })
    return server
  } })
  const sizes = []
  const message = { jsonrpc: '2.0', id: 2, method: 'tools/call', params: {
    name: 'upload', arguments: { media: Buffer.alloc(14 * 1024 * 1024, 34).toString('base64') }
  } }
  const session = (await send(init)).headers.get('mcp-session-id')
  assert.equal((await send(message, { 'mcp-session-id': session })).status, 200)
  const a = relay(host)
  a.send(init)
  await a.next()
  a.send(message)
  assert.ok((await a.next()).result)
  assert.deepEqual(sizes, [14 * 1024 * 1024, 14 * 1024 * 1024])
})

test('subscription routing and cleanup are independent of ordinary request capacity', { timeout: 5000 }, async t => {
  const { host, connect } = await setup(t, { requestLimit: 1, streamLimit: 2 })
  const west = await connect(pin)
  const east = await connect(pin, '/more')
  const notices = []
  west.c.setNotificationHandler('notifications/tools/list_changed', () => { notices.push('west') })
  east.c.setNotificationHandler('notifications/tools/list_changed', () => { notices.push('east') })
  const one = await west.c.listen({ toolsListChanged: true })
  const two = await east.c.listen({ toolsListChanged: true })
  assert.equal(host.activeStreams, 2)
  assert.equal(await call(west.c), '/mcp-request')
  host.notifications('/more').toolsChanged()
  for (let i = 0; i < 60 && notices.length === 0; i++) await wait(10)
  assert.deepEqual(notices, ['east'])
  await one.close()
  await two.close()
  for (let i = 0; i < 60 && host.activeStreams; i++) await wait(10)
  assert.equal(host.activeStreams, 0)
  host.invalidate()
  assert.equal(host.notifications('/more'), undefined)
})

test('pending uploads have a separate budget and teardown leaves the embedded listener usable',
  { timeout: 6000 }, async t => {
    const entered = Promise.withResolvers()
    const { host, url, send, base } = await setup(t, { pendingLimit: 1 },
      { authorize() { entered.resolve(); return true } }, true)
    const req = request(url, { method: 'POST', headers })
    const closed = new Promise(resolve => { req.on('error', resolve); req.on('close', resolve) })
    req.write('{')
    await entered.promise
    assert.equal((await send(init)).status, 503)
    assert.equal(host.count, 0)
    await host.close()
    await closed
    assert.equal(await (await fetch(base + '/peer')).text(), 'peer')
  })

test('HTTP cancellation needs upload capacity and cannot confirm a dispatched outcome', { timeout: 5000 }, async t => {
  const entered = Promise.withResolvers(), started = Promise.withResolvers(), finish = Promise.withResolvers()
  let dispatches = 0
  const { url, send, host } = await setup(t, {
    pendingLimit: 1, requestLimit: 1, create(scope) {
      const server = create(scope)
      server.registerTool('hold', {}, async () => {
        dispatches++
        started.resolve()
        await finish.promise
        return { content: [] }
      })
      return server
    }
  }, { legacy: 'stateless', authorize() { if (dispatches) entered.resolve(); return true } }, true)
  const result = send({ jsonrpc: '2.0', method: 'tools/call', id: 7, params: { name: 'hold', arguments: {} } })
  await started.promise
  const req = request(url, { method: 'POST', headers })
  const response = once(req, 'response')
  const cancel = { jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: 7 } }
  try {
    req.write('{')
    await entered.promise
    const busy = await send(cancel)
    assert.equal(busy.status, 503)
    assert.equal(busy.headers.get('retry-after'), '3')
    req.end('}')
    const [res] = await response
    res.resume()
    assert.equal(res.statusCode, 400)
    assert.equal((await send(cancel)).status, 202)
    assert.equal(host.activeRequests, 1)
  } finally { req.destroy(); finish.resolve() }
  assert.equal((await result).status, 200)
  assert.equal(dispatches, 1)
  assert.equal(host.activeRequests, 0)
})

test('numeric and opt-in localhost authorities require exact ports and authentication', async t => {
  const { url } = await setup(t, {}, { localhost: true, capacityStatus: 503 })
  const port = new URL(url).port
  async function post(host, origin) {
    const req = request(url, { method: 'POST', headers: { ...headers, host, origin } })
    const response = once(req, 'response')
    req.end(JSON.stringify(init))
    const [res] = await response
    res.resume()
    return res.statusCode
  }
  const host = 'localhost:' + port
  assert.equal(await post('localhost:0', 'http://' + host), 403)
  assert.equal(await post(host, 'http://localhost:0'), 403)
  assert.equal(await post(host, 'http://' + host), 200)
  assert.equal(await post(host, 'http://' + host), 503)
})

test('typed tools transform once and embedded guides are only loaded on demand', async t => {
  const { checkCatalog, defineTool, registerCatalog } = await import('artificium-server')
  let reads = 0
  const tool = defineTool({ name: 'length', description: 'Show length',
    inputSchema: z.strictObject({ label: z.string().transform(text => text.length) }),
    run: ({ label }) => ({ content: [{ type: 'text', text: String(label) }] }) })
  const catalog = { tools: [tool], guideTool: 'guide', guides: [{ name: 'help', uri: 'guide://example/help',
    description: 'Read', when: 'If needed', read() { reads++; return 'Embedded help' } }] }
  assert.deepEqual(checkCatalog(catalog), [])
  assert.throws(() => checkCatalog({ ...catalog, reservedTools: ['length'] }))
  assert.throws(() => checkCatalog({ ...catalog, reservedUris: ['guide://example/help'] }))
  const { connect } = await setup(t, { create() {
    const server = new McpServer(info)
    registerCatalog(server, catalog)
    return server
  } })
  const { c } = await connect(pin)
  const reply = await c.callTool({ name: 'length', arguments: { label: 'test' } })
  assert.equal(reply.content[0].text, '4')
  assert.equal(reads, 0)
  const result = await c.callTool({ name: 'guide', arguments: { name: 'help' } })
  assert.equal(result.content[0].text, 'Embedded help')
  assert.equal(reads, 1)
})

for (const behavior of ['resume', 'timeout', 'overflow']) {
  test('stdio blocked output ' + behavior + ' independent of input and peers', { timeout: 5000 }, async t => {
    const size = 2 * 1024 * 1024
    const host = createHost({ limit: 2, maxBytes: 1024, stdioIdleMs: false,
      stdioOutputBytes: size + 4096, stdioWriteMs: behavior === 'timeout' ? 100 : 2000, create })
    t.after(() => host.close())
    const peer = await stdioClient(t, host, 'legacy')
    const stalled = Promise.withResolvers(), resumed = Promise.withResolvers()
    const stream = new Duplex({ read() {}, write(data, _, done) {
      const { id } = JSON.parse(data)
      if (id === 2) {
        assert.ok(data.length > size)
        stalled.resolve(done)
      } else {
        done()
        if (id === 3) resumed.resolve()
      }
    } })
    host.accept(stream, scope => {
      const server = create(scope)
      server.registerTool('big', {}, () => ({ content: [{ type: 'text', text: 'a'.repeat(size) }] }))
      return server
    })
    const send = msg => stream.push(JSON.stringify(msg) + '\n')
    const big = { jsonrpc: '2.0', method: 'tools/call', id: 2, params: { name: 'big', arguments: {} } }
    send(init)
    send(big)
    const unblock = await stalled.promise
    const closed = once(stream, 'close')
    if (behavior === 'resume') {
      send({ ...list, id: 3 })
      await wait(20)
      assert.ok(!stream.destroyed)
      unblock()
      await resumed.promise
      stream.push(null)
    } else if (behavior === 'overflow') send({ ...big, id: 3 })
    await closed
    assert.equal(host.count, 1)
    assert.equal(host.activeRequests, 0)
    assert.equal(await call(peer), '-connection')
  })
}

for (const mode of ['legacy', pin]) {
  test('guide contract and checked refresh ' + (mode.pin ?? mode), async t => {
    const { registerCatalog, checkCatalog, defineTool } = await import('artificium-server')
    let allowed = true, reads = 0
    const updates = new Set()
    const guide = { id: 'group.one', name: 'One/SKILL.md', uri: 'guide://fixture/one', description: '',
      available: () => allowed, read() { reads++; return 'One page' } }
    const catalog = {
      tools: [], guides: [guide, { id: 'two', name: 'Two', uri: 'guide://fixture/two', description: 'Two',
        read: () => 'Second page' }], guideTool: 'get',
      guideContract: (ids, read) => defineTool({ name: 'get', description: 'Help',
        annotations: { readOnlyHint: true }, inputSchema: z.strictObject({ skill: z.enum(ids) }),
        outputSchema: z.strictObject({ text: z.string() }),
        run: ({ skill }) => ({ content: [], structuredContent: { text: read(skill) } }) })
    }
    assert.throws(() => checkCatalog({ ...catalog, guides: [guide, { ...guide, name: 'x', uri: 'guide://x' }] }))
    assert.throws(() => checkCatalog({ ...catalog, guideContract: undefined }), /Invalid guide/)
    for (const override of [{ description: '  ' }, { when: 'Before editing' }, { read: undefined }]) {
      assert.throws(() => checkCatalog({ ...catalog, guides: [{ ...guide, ...override }] }), /Invalid guide/)
    }
    const { connect, host } = await setup(t, { limit: 2, create(scope) {
      const server = create(scope)
      const update = registerCatalog(server, catalog)
      updates.add(update)
      scope.instanceSignal.addEventListener('abort', () => updates.delete(update), { once: true })
      return server
    } })
    const clients = [await stdioClient(t, host, mode), (await connect(mode)).c]
    const listing = async client => (await client.listTools()).tools.find(tool => tool.name === 'get')
    const get = client => client.callTool({ name: 'get', arguments: { skill: guide.id } })
    for (const client of clients) {
      const tool = await listing(client)
      assert.equal(tool.annotations.readOnlyHint, true)
      assert.deepEqual(tool.inputSchema.properties.skill.enum, ['group.one', 'two'])
      const resources = (await client.listResources()).resources
      const resource = resources.find(r => r.uri === guide.uri)
      assert.equal(resource.description, '')
      assert.equal(resource.name, guide.name)
      assert.equal(resources.find(r => r.name === 'Two').description, 'Two')
      await call(client)
    }
    assert.equal(reads, 0)
    for (const client of clients) {
      const result = await get(client)
      assert.equal(result.structuredContent.text, (await client.readResource({ uri: guide.uri })).contents[0].text)
    }
    allowed = false
    for (const client of clients) assert.ok((await get(client)).isError)
    for (const refresh of updates) refresh()
    for (const client of clients) {
      assert.doesNotMatch(JSON.stringify((await listing(client)).inputSchema), /group\.one/)
      await assert.rejects(client.readResource({ uri: guide.uri }))
    }
    assert.equal(reads, 4)
  })

  test('validating client checks nested output after a simulated write ' + (mode.pin ?? mode), async t => {
    let writes = 0
    const host = createHost({ limit: 1, create() {
      const server = new McpServer(info)
      for (const [name, schema] of [['closed', z.object], ['open', z.looseObject], ['strict', z.strictObject], ['error', z.strictObject]]) {
        server.registerTool(name, { outputSchema: schema({ item: schema({ id: z.string() }) }) }, () => {
          writes++
          return { isError: name === 'error', content: [], structuredContent: { item: { id: 'a', extra: true }, other: 1 } }
        })
      }
      return server
    } })
    t.after(() => host.close())
    const client = await stdioClient(t, host, mode)
    const invoke = name => client.callTool({ name, arguments: {} })
    await assert.rejects(invoke('closed'), /schema|valid/i)
    assert.equal(writes, 1)
    assert.equal((await invoke('open')).structuredContent.item.extra, true)
    assert.ok((await invoke('strict')).isError)
    assert.ok((await invoke('error')).isError)
    assert.equal(writes, 4)
  })
}
