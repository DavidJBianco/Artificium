import assert from 'node:assert/strict'
import { spawn, execFileSync, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import { mkdtemp, mkdir, rm, readFile, writeFile, access, realpath } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { install } from './installer.mjs'

assert.equal(process.platform, 'darwin')
assert.equal(process.arch, 'arm64')
const home = await mkdtemp('/private/tmp/Installed é ')
const cwd = join(home, 'unrelated')
const env = { HOME: home, CFFIXED_USER_HOME: home, TMPDIR: cwd, PATH: '/usr/bin:/bin' }
const apps = [
  { name: 'Lucerna', license: 'Node-LICENSE', tool: 'list_documents', text: 'Atlas of imaginary islands' },
  { name: 'Tabula', license: 'Node-LICENSE.txt', tool: 'list_notes', text: 'Sketch a new map' }
]
const clients = new Set()
const registrations = join(home, 'clients.json')

async function bounded(operation, label) {
  let timer
  try {
    return await Promise.race([operation, new Promise((_, reject) => {
      timer = setTimeout(() => reject(Error('Timeout waiting for ' + label)), 20000)
    })])
  } finally { clearTimeout(timer) }
}

async function gone(pid) {
  for (let i = 0; i < 60; i++) {
    try { process.kill(pid, 0) } catch (error) {
      if (error.code === 'ESRCH') return
      throw error
    }
    await delay(100)
  }
  assert.fail('Owned process did not exit')
}

async function expectState(app, state, command, visible = true) {
  if (command) app.shell.stdin.write(command + '\n')
  const { value, done } = await bounded(app.events.next(), app.name + ' ' + state)
  assert.ok(!done, app.name + ' exited before ' + state)
  const event = JSON.parse(value)
  assert.equal(event.state, state)
  assert.equal(event.window, visible)
  assert.equal(event.menu, true)
  // Foundation may return the decomposed spelling of the same APFS path.
  assert.deepEqual(Object.keys(event.registration), [app.name])
  const actual = event.registration[app.name]
  assert.deepEqual(JSON.parse(JSON.stringify(actual).normalize()), app.registration)
  if (!app.registered) {
    const entries = JSON.parse(await readFile(registrations))
    entries[app.name] = actual
    await writeFile(registrations, JSON.stringify(entries))
    app.registered = actual
  }
  assert.deepEqual(actual, app.registered)
  if (state === 'ready') {
    assert.ok(event.pid > 1)
    const owner = execFileSync('ps', ['-p', String(event.pid), '-o', 'ppid=,command='], { encoding: 'utf8' })
    const match = owner.trim().match(/^(\d+)\s+(.+\/MacOS\/node) (.+\/server\.mjs)( --http)?$/)
    assert.ok(match, 'Expected bundled Node and server entry point')
    assert.equal(Boolean(match[4]), command === 'http')
    assert.equal(Number(match[1]), app.shell.pid)
    assert.equal(await realpath(match[2]), await realpath(actual.command))
    assert.equal(await realpath(match[3]), await realpath(join(app.bundle, 'Contents/Resources/server.mjs')))
    app.pid = event.pid
  } else assert.equal(event.pid, 0)
  console.log(app.name, state, visible ? 'visible' : 'hidden')
  return event
}

function refused(app) {
  const { command, args } = app.registration
  const result = spawnSync(command, args, { cwd, env, timeout: 6000, encoding: 'utf8' })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /Cannot reach/)
  assert.equal(result.stdout, '')
}

async function launch(app) {
  app.shell = spawn(app.executable, ['--drive-ui'], { cwd, env, stdio: ['pipe', 'pipe', 'inherit'] })
  app.exit = once(app.shell, 'exit')
  app.events = createInterface({ input: app.shell.stdout })[Symbol.asyncIterator]()
  if (app.name === 'Lucerna') {
    await expectState(app, 'waiting')
    refused(app)
    await expectState(app, 'ready', 'toggle')
  } else await expectState(app, 'ready')
  const duplicate = spawnSync(app.executable, ['--drive-ui'], { cwd, env, timeout: 8000 })
  assert.equal(duplicate.status, 2)
}

async function read(app, client) {
  const reply = await bounded(client.callTool({ name: app.tool, arguments: {} }), app.tool)
  assert.ok(!reply.isError)
  assert.deepEqual(reply.content, [{ type: 'text', text: app.text }])
}

async function connect(app, modern = false) {
  const registered = JSON.parse(await readFile(registrations))[app.name]
  assert.deepEqual(registered, app.registered)
  const transport = new StdioClientTransport({ ...registered, env, cwd, stderr: 'inherit' })
  const client = new Client({ name: 'fixture', version: '1.0.0' },
    { versionNegotiation: { mode: modern ? { pin: '2026-07-28' } : 'legacy' } })
  clients.add(client)
  client.onerror = () => assert.fail('Unexpected MCP error or non-protocol stdout')
  await bounded(client.connect(transport), 'client connection')
  const listing = await bounded(client.listTools(), 'discovery')
  assert.equal(client.getProtocolEra(), modern ? 'modern' : 'legacy')
  assert.ok(listing.tools.some(tool => tool.name === app.tool))
  await read(app, client)
  console.log(app.name, client.getProtocolEra(), app.tool, 'passed')
  return { client, relay: transport.pid }
}

async function disconnect({ client, relay }) {
  await bounded(client.close(), 'client shutdown')
  await gone(relay)
  clients.delete(client)
}

async function quit(app) {
  app.shell.stdin.write('quit\n')
  assert.deepEqual(await bounded(app.exit, 'quit'), [0, null])
  await gone(app.pid)
  refused(app)
  app.shell = null
}

async function exerciseHttp(app) {
  const { url, token } = JSON.parse(await readFile(join(home, '.artificium-' + app.name.toLowerCase(), 'http.json')))
  assert.equal(new URL(url).hostname, '127.0.0.1')
  assert.equal((await fetch(url)).status, 401)
  const client = new Client({ name: 'local-http', version: '1' })
  const transport = new StreamableHTTPClientTransport(new URL(url), {
    requestInit: { headers: { authorization: 'Bearer ' + token } }
  })
  clients.add(client)
  await bounded(client.connect(transport), 'HTTP initialization')
  assert.ok(transport.sessionId)
  assert.equal(client.getProtocolEra(), 'legacy')
  const stdio = await connect(app)
  const call = (c, name, args = {}) => bounded(c.callTool({ name, arguments: args }), name)
  await Promise.all([read(app, client), read(app, client)])
  if (app.name === 'Lucerna') {
    const result = await call(client, 'read_document', { advance: 3 })
    assert.equal(result.structuredContent.page, 3)
    assert.equal((await call(stdio.client, 'read_document')).structuredContent.page, 0)
    const view = await client.readResource({ uri: 'ui://lucerna/reader.html' })
    assert.match(view.contents[0].text, /<details>/)
    assert.equal((await call(client, 'read_document')).structuredContent.page, 3)
  } else {
    const list = async () => (await client.listTools()).tools.map(t => t.name)
    assert.ok(!(await list()).includes('create_note'))
    const guide = await call(stdio.client, 'get_skill', { name: 'review' })
    const resource = await client.readResource({ uri: 'guide://tabula/review' })
    assert.equal(guide.content[0].text, resource.contents[0].text)
    await call(stdio.client, 'simulate_workspace', { mode: 'edit' })
    assert.ok((await list()).includes('create_note'))
    await call(client, 'create_note', { text: 'Shared note' })
    assert.match((await call(stdio.client, 'list_notes')).content[0].text, /Shared note/)
    await call(client, 'simulate_workspace', { mode: 'read' })
    assert.ok(!(await list()).includes('create_note'))
    const stale = await call(stdio.client, 'create_note', { text: 'Forbidden' })
      .catch(error => { assert.match(error.message, /disabled|not found|unavailable/i); return { isError: true } })
    assert.ok(stale.isError)
    assert.doesNotMatch((await call(client, 'list_notes')).content[0].text, /Forbidden/)
  }
  await disconnect(stdio)
  assert.ok((await client.listTools()).tools.some(t => t.name === app.tool))
  await transport.terminateSession()
  await client.close()
  clients.delete(client)
  console.log(app.name, 'authenticated stateful HTTP and stdio coexistence passed')
}

async function exercise(app) {
  await launch(app)
  if (app.name === 'Tabula') {
    const sample = join(home, '.artificium-tabula/sample-client.json')
    const original = '{"Other":{"args":[],"command":"/fixture"}}'
    await writeFile(sample, original)
    for (let i = 0; i < 2; i++) {
      assert.equal((await expectState(app, 'ready', 'configure')).setup, 'Configured')
      assert.deepEqual(JSON.parse(await readFile(sample)).Tabula, app.registered)
    }
    assert.equal((await expectState(app, 'ready', 'remove')).setup, 'Removed')
    assert.equal(await readFile(sample, 'utf8'), original)
    for (const conflict of ['{', '{"Tabula":{"args":[],"command":"/manual"}}']) {
      await writeFile(sample, conflict)
      assert.equal((await expectState(app, 'ready', 'configure')).setup, 'Check settings')
      assert.equal(await readFile(sample, 'utf8'), conflict)
    }
  }
  await assert.rejects(access(join(home, '.artificium-' + app.name.toLowerCase(), 'http.json')), { code: 'ENOENT' })
  const first = await connect(app)
  await disconnect(await connect(app, true))
  await read(app, first.client)
  await expectState(app, 'stopped', 'toggle')
  await gone(app.pid)
  await gone(first.relay)
  await disconnect(first)
  refused(app)
  await expectState(app, 'stopped', 'close', false)
  await expectState(app, 'stopped', 'show')
  refused(app)
  await expectState(app, 'ready', 'http')
  await exerciseHttp(app)
  process.kill(app.pid, 'SIGKILL')
  await expectState(app, 'failed')
  refused(app)
  await quit(app)
  await launch(app)
  app.shell.kill('SIGKILL')
  await bounded(app.exit, 'owner death')
  await gone(app.pid)
  refused(app)
  await launch(app)
}

async function replaceWhileServing(app, peer) {
  const active = await connect(peer)
  await disconnect(await connect(app, true))
  await quit(app)
  await writeFile(join(app.bundle, 'obsolete'), 'stale')
  await install(app)
  await read(peer, active.client)
  await launch(app)
  await disconnect(await connect(app))
  await quit(app)
  await rm(app.bundle, { recursive: true })
  await assert.rejects(access(app.executable), { code: 'ENOENT' })
  await read(peer, active.client)
  await disconnect(active)
  for (const entry of apps) assert.equal(await readFile(entry.settings, 'utf8'), entry.name)
  console.log(app.name, 'same-build replacement and removal passed alongside', peer.name)
}

try {
  await mkdir(cwd)
  await mkdir(join(home, 'Applications'))
  for (const app of apps) {
    app.home = home
    app.bundle = join(home, 'Applications', app.name + '.app')
    app.settings = join(home, '.artificium-' + app.name.toLowerCase(), 'fixture.txt')
    await install(app)
    refused(app)
  }
  await writeFile(registrations, JSON.stringify({ Other: { command: 'unrelated' } }))
  for (const app of apps) {
    await exercise(app)
    await writeFile(app.settings, app.name)
  }
  const [a, b] = apps
  const original = await readFile(registrations, 'utf8')
  assert.notEqual(a.pid, b.pid)
  await replaceWhileServing(a, b)
  await install(a)
  await launch(a)
  await replaceWhileServing(b, a)
  await quit(a)
  assert.equal(await readFile(registrations, 'utf8'), original)
  console.log('Both installed checks passed. Prior-version upgrades unavailable.')
} finally {
  for (const client of clients) await client.close().catch(() => {})
  for (const app of apps) {
    if (!app.shell || app.shell.exitCode !== null) continue
    app.shell.stdin.end()
    try { await bounded(app.exit, 'cleanup') } catch { app.shell.kill('SIGKILL') }
  }
  // Never recurse through a volume whose detach failed.
  if (apps.some(app => app.mounted)) throw Error('Installer remains attached. Preserved temporary home.')
  await rm(home, { recursive: true, force: true })
}
