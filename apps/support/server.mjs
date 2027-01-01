import { createServer, createConnection } from 'node:net'
import { once } from 'node:events'
import { basename, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { lstatSync, unlinkSync, writeFileSync, rmSync, renameSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { claimServerLock, createHost } from 'artificium-server'
import { create } from './model.mjs'
import { name } from './app.mjs'
import { endpoint } from './endpoint.mjs'

process.umask(0o077)
const path = endpoint()
const library = name === 'Lucerna'
const commands = createInterface({ input: process.stdin })[Symbol.asyncIterator]()
if (library && (await commands.next()).value !== 'library synthetic') throw Error('Missing startup configuration')
// The installed test can pause an owned child during startup or EOF shutdown.
async function barrier(hold, marker) {
  if (process.env.ARTIFICIUM_FIXTURE !== '1' || !lstatSync(hold, { throwIfNoEntry: false })) return
  writeFileSync(marker, '', { flag: 'wx', mode: 0o600 })
  for (let n = 0; n < 400 && lstatSync(hold, { throwIfNoEntry: false }); n++) {
    await new Promise(resolve => setTimeout(resolve, 50))
  }
  rmSync(marker, { force: true })
}
await barrier('hold-start', 'starting')
const lock = library ? undefined : await claimServerLock(resolve('server.lock'))
if (!library && !lock) throw Error('Workspace server busy')
if (lock) process.once('exit', () => lock.close())

// A stopped menu can leave a child draining. Never unlink a reachable socket.
const previous = lstatSync(path, { throwIfNoEntry: false })
if (previous) {
  if (!previous.isSocket() || previous.uid !== process.getuid()) throw Error('Unexpected endpoint')
  const probe = createConnection(path)
  try {
    await once(probe, 'connect', { signal: AbortSignal.timeout(1000) })
    throw Error('Endpoint still owned')
  } catch (error) {
    if (error.code !== 'ECONNREFUSED') throw error
    const now = lstatSync(path)
    if (!now.isSocket() || now.ino !== previous.ino || now.dev !== previous.dev) throw Error('Endpoint changed')
    unlinkSync(path)
  } finally { probe.destroy() }
}

const host = createHost({ limit: 4, requestLimit: 8, stdioIdleMs: false,
  create: scope => create({ ...scope, changed: route => host.notifications(route)?.toolsChanged() }),
  maxBytes: (library ? 1 : 23) * 1024 * 1024, onError: phase => console.error('MCP', phase, 'failed') })
const listener = createServer(socket => host.accept(socket))
const http = process.argv.includes('--http') ? {
  token: randomBytes(32).toString(library ? 'base64' : 'hex'), modern: true, legacy: 'stateful'
} : undefined
const config = './http.json'
const status = './status.json'
for (const file of [config, status]) rmSync(file, { force: true })
const bridge = library ? undefined : await (await import('./listener.mjs')).startListener(host, http)
if (http) {
  const base = bridge?.base ?? await host.listenHttp(http)
  writeFileSync(config, JSON.stringify({ url: base + '/mcp', token: http.token }), { mode: 0o600 })
}

let stopping = false
async function stop() {
  if (stopping) return
  stopping = true
  listener.close()
  bridge?.close()
  for (const file of [config, status]) rmSync(file, { force: true })
  process.stdin.destroy()
  await host.close()
}

listener.listen(path)
await once(listener, 'listening')
process.once('SIGTERM', stop)
if (library) {
  process.stdout.write('ready\nlibrary online\n')
} else {
  const temp = basename(status) + '.' + process.pid
  writeFileSync(temp, JSON.stringify({ pid: process.pid, generation: process.env.ARTIFICIUM_LAUNCH,
    base: bridge.base, peer: bridge.peer }), { flag: 'wx', mode: 0o600 })
  renameSync(temp, status)
}
for await (const command of commands) {
  if (!library && process.env.ARTIFICIUM_FIXTURE === '1' && command === 'external-stop') break
  if (library && command === 'status') process.stdout.write('clients ' + host.count + '\n')
  if (library && command === 'replace') { host.invalidate(); process.stdout.write('replaced\n') }
}
await barrier('hold', 'draining')
await stop()
