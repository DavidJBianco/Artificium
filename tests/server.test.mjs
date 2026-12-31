import test from 'node:test'
import assert from 'node:assert/strict'
import { PassThrough } from 'node:stream'
import { randomBytes } from 'node:crypto'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { createHost, checkCatalog } from 'artificium-server'

const revision = '2025-11-25'
const modern = '2026-07-28'
const initialize = { jsonrpc: '2.0', id: 1, method: 'initialize',
  params: { protocolVersion: revision, capabilities: {}, clientInfo: { name: 'fixture', version: '1' } } }

async function fixture(t, overrides = {}) {
  const token = randomBytes(32).toString('hex')
  const host = createHost({ limit: 1, create: () => new McpServer({ name: 'fixture', version: '1' }), ...overrides })
  t.after(() => host.close())
  const base = await host.listenHttp({ token, paths: ['/mcp', '/other'] })
  const headers = { authorization: 'Bearer ' + token, 'Content-Type': 'application/json',
    accept: 'application/json, text/event-stream' }
  const url = base + '/mcp'
  async function send(body = initialize, extra = {}, path = '/mcp') {
    const response = await fetch(base + path, {
      method: 'POST', headers: { ...headers, ...extra }, body: JSON.stringify(body)
    })
    await response.text()
    return response
  }
  const client = new Client({ name: 'fixture', version: '1' })
  const transport = new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers } })
  t.after(() => client.close())
  return { host, send, client, transport, url, headers }
}

test('a lost write response cannot trigger another dispatch after reconnect', { timeout: 10000 }, async t => {
  let writes = 0
  const sent = Promise.withResolvers()
  const resume = Promise.withResolvers()
  const { client, transport, url, headers, host, send } = await fixture(t, {
    create() {
      const server = new McpServer({ name: 'fixture', version: '1' })
      server.registerTool('append', {}, async () => {
        writes++
        sent.resolve()
        await resume.promise
        return { content: [{ type: 'text', text: 'written' }] }
      })
      return server
    }
  })
  await client.connect(transport)
  const abort = new AbortController()
  const response = fetch(url, {
    method: 'POST', signal: abort.signal,
    headers: { ...headers, 'mcp-session-id': transport.sessionId, 'mcp-protocol-version': revision },
    body: JSON.stringify({ jsonrpc: '2.0', id: 41, method: 'tools/call',
      params: { name: 'append', arguments: {} } })
  })
  await sent.promise
  abort.abort()
  await assert.rejects(response, { name: 'AbortError' })
  resume.resolve()
  await transport.terminateSession()
  assert.equal(host.count, 0)
  assert.equal((await send()).status, 200)
  assert.equal(writes, 1)
})

test('HTTP guard and protocol failures do not reserve a slot', async t => {
  const { host, send, url, headers } = await fixture(t)
  assert.equal((await send(initialize, { authorization: '' })).status, 401)
  assert.equal((await send(initialize, { origin: 'https://example.invalid' })).status, 403)
  assert.equal((await send(initialize, {}, '/unknown')).status, 404)
  assert.equal((await send({ ...initialize, params: { ...initialize.params, protocolVersion: modern } })).status, 400)
  assert.equal((await send({ ...initialize, method: 'tools/call' }, { 'MCP-Protocol-Version': modern })).status, 400)
  assert.equal((await send('x'.repeat(1024 * 1024))).status, 413)
  const chunked = await fetch(url, {
    method: 'POST', headers, duplex: 'half',
    body: (async function * () {
      yield Buffer.alloc(1024 * 1024)
      yield Buffer.from('x')
    })()
  })
  assert.equal(chunked.status, 413)
  await chunked.text()
  assert.equal(host.count, 0)
})

test('parallel calls share one session, enforce scope and refuse excess clients in both directions', async t => {
  const closed = []
  let active = 0
  let release
  const barrier = new Promise(resolve => { release = resolve })
  const { host, client, transport, send } = await fixture(t, {
    onClose: scope => closed.push(scope.id),
    create(scope) {
      const server = new McpServer({ name: 'fixture', version: '1' })
      server.registerTool('check', {}, async () => {
        if (++active === 2) release()
        await barrier
        return { content: [{ type: 'text', text: scope.id }] }
      })
      return server
    }
  })
  await client.connect(transport)
  assert.ok(transport.sessionId)
  const session = { 'mcp-session-id': transport.sessionId, 'mcp-protocol-version': revision }
  const list = { jsonrpc: '2.0', id: 4, method: 'tools/list' }
  assert.equal((await send(list, session, '/other')).status, 404)
  assert.equal((await send(list, { ...session, authorization: 'Bearer invalid' })).status, 401)
  assert.equal((await send()).status, 429)
  assert.equal(host.accept(new PassThrough()), false)
  const call = () => client.callTool({ name: 'check', arguments: {} })
  const [a, b] = await Promise.all([call(), call()])
  assert.equal(a.content[0].text, b.content[0].text)
  assert.equal(host.count, 1)
  await transport.terminateSession()
  assert.equal((await send(list, session)).status, 404)
  assert.deepEqual(closed, [a.content[0].text])
  const stream = new PassThrough()
  assert.ok(host.accept(stream))
  assert.equal((await send()).status, 429)
  stream.destroy()
  await new Promise(resolve => stream.once('close', resolve))
  assert.equal(host.count, 0)
  assert.equal((await send()).status, 200)
  host.invalidate()
  host.invalidate()
  assert.equal(host.count, 0)
  assert.equal(new Set(closed).size, 3)
})

test('release failed setup and reclaim abandoned sessions', async t => {
  let fail = true
  const { host, send } = await fixture(t, { create() {
    if (fail) throw Error('Synthetic failure')
    return new McpServer({ name: 'fixture', version: '1' })
  }, idleMs: 1000 })
  assert.equal((await send()).status, 500)
  assert.equal(host.count, 0)
  fail = false
  t.mock.timers.enable({ apis: ['setTimeout'] })
  assert.equal((await send()).status, 200)
  assert.equal(host.count, 1)
  t.mock.timers.tick(1001)
  assert.equal(host.count, 0)
  t.mock.timers.reset()
})

test('catalog rejects ambiguous identifiers, unresolved guides and missing assets', async t => {
  const root = await mkdtemp(join(tmpdir(), 'guides-'))
  t.after(() => rm(root, { recursive: true }))
  const guide = { name: 'help', file: 'guide.md', description: 'Read', when: 'Before edits', uri: 'guide://topic' }
  const tools = [{ name: 'list', description: 'List', guides: ['help'] }]
  const config = { guides: [guide], guideTool: 'read', tools }
  assert.throws(() => checkCatalog(config, root))
  await writeFile(join(root, guide.file), '# Help')
  assert.deepEqual(checkCatalog(config, root), ['guide.md'])
  for (const invalid of [{ reservedTools: ['list'] }, { reservedUris: [guide.uri] }, { guides: [] },
    { guides: [{ ...guide, file: '../guide.md' }] }, { guides: [guide, guide] }]) {
    assert.throws(() => checkCatalog({ ...config, ...invalid }, root))
  }
})
