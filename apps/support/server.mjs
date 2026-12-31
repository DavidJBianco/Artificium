import { createServer } from 'node:net'
import { lstatSync, unlinkSync, writeFileSync, rmSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { createHost } from 'artificium-server'
import { create } from './model.mjs'
import { endpoint } from './endpoint.mjs'

const path = endpoint()
if (lstatSync(path, { throwIfNoEntry: false })?.isSocket()) unlinkSync(path)
const host = createHost({ limit: 4, create, onError: phase => console.error('MCP', phase, 'failed') })
const listener = createServer(socket => host.accept(socket))
const config = './http.json'
rmSync(config, { force: true })
if (process.argv.includes('--http')) {
  const token = randomBytes(32).toString('hex')
  const base = await host.listenHttp({ token })
  writeFileSync(config, JSON.stringify({ url: base + '/mcp', token }), { mode: 0o600, flag: 'wx' })
}

let stopping = false
async function stop() {
  if (stopping) return
  stopping = true
  listener.close()
  rmSync(config, { force: true })
  process.stdin.destroy()
  await host.close()
}

process.stdin.once('end', stop).resume()
process.once('SIGTERM', stop)
listener.listen(path, () => process.stdout.write('ready\n'))
