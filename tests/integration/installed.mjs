import assert from 'node:assert/strict'
import { spawn, execFileSync, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import { mkdtemp, mkdir, rm, readFile, writeFile, access, realpath, stat } from 'node:fs/promises'
import { parse } from '@decimalturn/toml-patch'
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
  if (!event.setup || event.setup === 'Check settings') assert.equal(event.destination, undefined)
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
    if (command === 'http') app.http = true
    assert.equal(Boolean(match[4]), app.http)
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

function duplicate(app) {
  const result = spawnSync(app.executable, ['--drive-ui'], { cwd, env, timeout: 8000 })
  assert.equal(result.status, 2)
}

async function reopen(app, state) {
  await expectState(app, state, 'close', false)
  duplicate(app)
  // Only the original owner's reopen callback can report a visible window here.
  await expectState(app, state)
  refused(app)
}

function startShell(app) {
  app.http = false
  app.shell = spawn(app.executable, ['--drive-ui'], { cwd, env, stdio: ['pipe', 'pipe', 'inherit'] })
  app.exit = once(app.shell, 'exit')
  app.events = createInterface({ input: app.shell.stdout })[Symbol.asyncIterator]()
}

async function launch(app) {
  startShell(app)
  if (app.name === 'Lucerna') {
    await expectState(app, 'waiting')
    await reopen(app, 'waiting')
    await expectState(app, 'ready', 'toggle')
  } else await expectState(app, 'ready')
  duplicate(app)
}

async function read(app, client) {
  const reply = await bounded(client.callTool({ name: app.tool, arguments: {} }), app.tool)
  assert.ok(!reply.isError)
  assert.deepEqual(reply.content, [{ type: 'text', text: app.text }])
}

async function connect(app, modern = false, generated) {
  const registered = generated ?? JSON.parse(await readFile(registrations))[app.name]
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

async function checkBridge(enabled) {
  const { base, peer } = JSON.parse(await readFile(join(home, '.artificium-tabula/status.json')))
  assert.equal((await fetch(base + '/mcp')).status, enabled ? 401 : 404)
  const ws = new WebSocket(base.replace('http:', 'ws:') + '/workspace', peer)
  try {
    await bounded(once(ws, 'open'), 'workspace upgrade')
    const pong = once(ws, 'message')
    ws.send('ping')
    const [message] = await bounded(pong, 'workspace response')
    assert.equal(message.data, 'pong')
  } finally { ws.close() }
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
  const modern = new Client({ name: 'modern', version: '1' }, { versionNegotiation: { mode: 'auto' } })
  clients.add(modern)
  const request = new StreamableHTTPClientTransport(new URL(url), {
    requestInit: { headers: { authorization: 'Bearer ' + token } }
  })
  await bounded(modern.connect(request), 'mixed HTTP discovery')
  assert.equal(modern.getProtocolEra(), 'modern')
  assert.equal(request.sessionId, undefined)
  await Promise.all([read(app, modern), read(app, client), read(app, stdio.client)])
  await read(app, modern)
  if (app.name === 'Tabula') await checkBridge(true)
  const call = (c, name, args = {}) => bounded(c.callTool({ name, arguments: args }), name)
  await Promise.all([read(app, client), read(app, client)])
  if (app.name === 'Lucerna') {
    assert.ok(!(await modern.listTools()).tools.some(t => t.name === 'read_document'))
    const denied = await call(modern, 'read_document').catch(error => {
      assert.match(error.message, /not found|unknown|unavailable/i)
      return { isError: true }
    })
    assert.equal(denied.isError, true)
    assert.equal((await expectState(app, 'ready', 'clients')).setup, 'clients 2')
    const result = await call(client, 'read_document', { advance: 3 })
    assert.equal(result.structuredContent.page, 3)
    const range = { handle: result._meta.preview, offset: 0, size: 5 }
    assert.equal((await call(client, 'read_preview', range))._meta.fragment, 'Atlas')
    assert.ok((await call(stdio.client, 'read_preview', range)).isError)
    const second = new Client({ name: 'second-reader', version: '1' })
    clients.add(second)
    const other = new StreamableHTTPClientTransport(new URL(url), {
      requestInit: { headers: { authorization: 'Bearer ' + token } }
    })
    await second.connect(other)
    assert.ok((await call(second, 'read_preview', range)).isError)
    await other.terminateSession()
    await second.close()
    clients.delete(second)
    assert.equal((await call(stdio.client, 'read_document')).structuredContent.page, 0)
    const view = await client.readResource({ uri: 'ui://lucerna/reader.html' })
    assert.match(view.contents[0].text, /<details>/)
    assert.equal((await call(client, 'read_document')).structuredContent.page, 3)
    assert.ok((await call(client, 'read_preview', range)).isError)
  } else {
    const list = async () => (await client.listTools()).tools.map(t => t.name)
    assert.ok(!(await list()).includes('create_note'))
    const guide = await call(stdio.client, 'get_skill', { skill: 'review' })
    const resource = await client.readResource({ uri: 'guide://tabula/review' })
    assert.equal(guide.content[0].text, resource.contents[0].text)
    const editing = { skill: 'workspace.edit' }
    assert.ok((await call(client, 'get_skill', editing)).isError)
    const notified = Promise.withResolvers()
    modern.setNotificationHandler('notifications/tools/list_changed', () => notified.resolve())
    const sub = await modern.listen({ toolsListChanged: true })
    await call(stdio.client, 'simulate_workspace', { mode: 'edit' })
    await bounded(notified.promise, 'workspace notification')
    await sub.close()
    assert.ok((await list()).includes('create_note'))
    const help = await call(modern, 'get_skill', editing)
    assert.deepEqual(help.structuredContent, editing)
    assert.match(help.content[0].text, /access/)
    assert.equal((await client.listResources()).resources.find(r => r.uri === 'guide://tabula/editing').description, '')
    assert.equal(help.content[0].text, (await client.readResource({ uri: 'guide://tabula/editing' })).contents[0].text)
    await call(client, 'create_note', { text: 'Shared note' })
    assert.match((await call(stdio.client, 'list_notes')).content[0].text, /Shared note/)
    assert.match((await call(modern, 'list_notes')).content[0].text, /Shared note/)
    const east = new Client({ name: 'east', version: '1' }, { versionNegotiation: { mode: { pin: '2026-07-28' } } })
    clients.add(east)
    await east.connect(new StreamableHTTPClientTransport(new URL(url + '/east'), {
      requestInit: { headers: { authorization: 'Bearer ' + token } }
    }))
    await read(app, east)
    assert.ok(!(await east.listTools()).tools.some(t => t.name === 'create_note'))
    await east.close()
    clients.delete(east)
    await call(client, 'simulate_workspace', { mode: 'read' })
    assert.ok(!(await list()).includes('create_note'))
    assert.ok((await call(stdio.client, 'get_skill', editing)).isError)
    await assert.rejects(client.readResource({ uri: 'guide://tabula/editing' }))
    const stale = await call(stdio.client, 'create_note', { text: 'Forbidden' })
      .catch(error => { assert.match(error.message, /disabled|not found|unavailable/i); return { isError: true } })
    assert.ok(stale.isError)
    assert.doesNotMatch((await call(client, 'list_notes')).content[0].text, /Forbidden/)
  }
  await modern.close()
  clients.delete(modern)
  await disconnect(stdio)
  assert.ok((await client.listTools()).tools.some(t => t.name === app.tool))
  await transport.terminateSession()
  await client.close()
  clients.delete(client)
  if (app.name === 'Lucerna') {
    const old = await connect(app)
    assert.equal((await expectState(app, 'ready', 'replace')).setup, 'replaced')
    await disconnect(old)
    await disconnect(await connect(app))
  }
  console.log(app.name, 'both HTTP generations and stdio coexistence passed')
}

// Keep another copy of the installed server alive independently of the UI.
// This makes contention deterministic without suspending a process or racing EOF.
async function survivingServer(app) {
  const profile = join(home, '.artificium-' + app.name.toLowerCase())
  const socket = join(profile, 'mcp.sock')
  const config = join(profile, 'http.json')
  const entry = join(app.bundle, 'Contents/Resources/server.mjs')
  const owner = spawn(app.registered.command, [entry, '--http'], {
    cwd, env: { ...env, ARTIFICIUM_LAUNCH: 'previous' }, stdio: ['pipe', 'ignore', 'inherit']
  })
  const exited = once(owner, 'exit')
  try {
    if (app.name === 'Lucerna') owner.stdin.write('library synthetic\n')
    for (let attempt = 0; attempt < 200; attempt++) {
      assert.equal(owner.exitCode, null)
      try { if ((await stat(socket)).isSocket()) break }
      catch (error) { if (error.code !== 'ENOENT') throw error }
      await delay(25)
    }
    const before = await stat(socket)
    const settings = await readFile(config)
    const active = await connect(app)
    await expectState(app, 'failed', 'toggle')
    assert.equal((await stat(socket)).ino, before.ino)
    assert.ok((await readFile(config)).equals(settings), 'Owner configuration changed')
    await read(app, active.client)
    await disconnect(await connect(app, true))
    await disconnect(active)
    owner.stdin.end()
    assert.deepEqual(await bounded(exited, 'previous owner shutdown'), [0, null])
    refused(app)
    console.log(app.name, 'preserved the existing server during contention')
  } finally {
    if (owner.exitCode === null && owner.signalCode === null) owner.kill('SIGKILL')
    await exited
  }
}

async function exerciseSetup(app, http) {
  const profile = join(home, '.artificium-' + app.name.toLowerCase())
  const fixtures = join(profile, 'Fixtures')
  const action = async (command, expected) => assert.equal((await expectState(app, 'ready', command)).setup, expected)
  for (const [target, path] of [
    ['codex', '.codex/config.toml'], ['claude-code', 'Project/.mcp.json'],
    ['claude-desktop', 'Library/Application Support/Claude/claude_desktop_config.json']
  ]) {
    if (http && target === 'claude-desktop') continue
    const file = join(fixtures, path)
    const review = await expectState(app, 'ready', target + (http ? '-http' : ''))
    assert.equal(review.setup, 'Missing')
    if (app.name === 'Lucerna') assert.equal(review.destination.normalize(), file.normalize())
    else assert.equal(review.destination, undefined)
    await action('configure', 'Configured')
    await action('configure', 'Configured')
    const text = await readFile(file, 'utf8')
    const entry = (target === 'codex' ? parse(text).mcp_servers : JSON.parse(text).mcpServers)[app.name]
    if (http) {
      const { url, token } = JSON.parse(await readFile(join(profile, 'http.json')))
      assert.ok(!text.includes(token))
      assert.equal(entry.url, url)
      const variable = app.name.toUpperCase() + '_TOKEN'
      if (target === 'codex') assert.equal(entry.bearer_token_env_var, variable)
      else assert.equal(entry.headers.Authorization, 'Bearer ${' + variable + '}')
    } else {
      await disconnect(await connect(app, false, { command: entry.command, args: entry.args }))
    }
    await action('remove', 'Removed')
    if (target === 'claude-desktop') {
      for (const conflict of ['{', JSON.stringify({ mcpServers: { [app.name]: { command: '/manual' } } })]) {
        await writeFile(file, conflict)
        await action(target, conflict === '{' ? 'Check settings' : 'Different')
        assert.equal(await readFile(file, 'utf8'), conflict)
      }
      await rm(file)
    }
  }
}

async function awaitMarker(marker) {
  for (let n = 0; n < 100; n++) {
    if (await access(marker).then(() => true, () => false)) return
    await delay(50)
  }
  assert.fail('Owner barrier not reached')
}

async function exercise(app) {
  const profile = join(home, '.artificium-' + app.name.toLowerCase())
  await mkdir(profile, { recursive: true, mode: 0o700 })
  const starting = join(profile, 'hold-start')
  await writeFile(starting, '')
  try {
    startShell(app)
    if (app.name === 'Lucerna') {
      await expectState(app, 'waiting')
      await reopen(app, 'waiting')
      app.shell.stdin.write('toggle\n')
    }
    await awaitMarker(join(profile, 'starting'))
    duplicate(app)
    refused(app)
  } finally { await rm(starting, { force: true }) }
  await expectState(app, 'ready')
  if (app.name === 'Tabula') {
    await checkBridge(false)
    const { pid, generation } = JSON.parse(await readFile(join(profile, 'status.json')))
    assert.equal(pid, app.pid)
    await writeFile(join(profile, 'stop.json'), JSON.stringify({ pid, generation }))
    await expectState(app, 'stopped', 'external-stop')
    await gone(pid)
    await expectState(app, 'ready', 'toggle')
    // An otherwise clean exit with the previous launch's receipt is unexpected.
    await expectState(app, 'failed', 'external-stop')
    await gone(app.pid)
    await expectState(app, 'ready', 'toggle')
  }
  await exerciseSetup(app, false)
  await assert.rejects(access(join(home, '.artificium-' + app.name.toLowerCase(), 'http.json')), { code: 'ENOENT' })
  const first = await connect(app)
  await disconnect(await connect(app, true))
  await read(app, first.client)
  await expectState(app, 'stopped', 'toggle')
  await gone(app.pid)
  await gone(first.relay)
  await disconnect(first)
  refused(app)
  if (app.name === 'Lucerna') await reopen(app, 'stopped')
  await expectState(app, 'stopped', 'close', false)
  await expectState(app, 'stopped', 'show')
  refused(app)
  await survivingServer(app)
  await expectState(app, 'ready', 'http')
  await exerciseSetup(app, true)
  await exerciseHttp(app)
  process.kill(app.pid, 'SIGKILL')
  await expectState(app, 'failed')
  refused(app)
  await quit(app)
  await launch(app)
  const hold = join(profile, 'hold')
  const old = app.pid
  await writeFile(hold, '')
  try {
    app.shell.kill('SIGKILL')
    await bounded(app.exit, 'owner death')
    await awaitMarker(join(profile, 'draining'))
    startShell(app)
    if (app.name === 'Lucerna') await expectState(app, 'waiting')
    await expectState(app, 'failed', app.name === 'Lucerna' ? 'toggle' : undefined)
    await disconnect(await connect(app))
  } finally { await rm(hold, { force: true }) }
  await gone(old)
  refused(app)
  await expectState(app, 'ready', 'toggle')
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
