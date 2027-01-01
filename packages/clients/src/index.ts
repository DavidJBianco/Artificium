import { createHash, randomUUID } from 'node:crypto'
import { closeSync, constants, fstatSync, fsyncSync, linkSync, lstatSync, mkdirSync, openSync,
  readFileSync, renameSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { parse, patch } from '@decimalturn/toml-patch'
import { applyEdits, modify, visit } from 'jsonc-parser'

export type ClientTarget =
  | { client: 'codex', home: string, codexHome?: string }
  | { client: 'claude-desktop', home: string }
  | { client: 'claude-code', project: string }

export type Connection =
  | { transport: 'stdio', command: string, args?: readonly string[] }
  | { transport: 'http', port: number, path?: string, bearerTokenEnvVar: string }

export type Setup = ClientTarget & { name: string, connection: Connection }
export type Review = { file: string, state: 'configured' | 'different' | 'missing', revision: string }
export type Action = 'configure' | 'replace' | 'remove'

function absolute(path: string) {
  if (!isAbsolute(path) || path.includes('\0') || path.split('/').includes('..')) throw Error('Invalid location')
  return resolve(path)
}

export function clientFile(target: ClientTarget): string {
  switch (target.client) {
    case 'codex': return join(target.codexHome === undefined ? join(absolute(target.home), '.codex')
      : absolute(target.codexHome), 'config.toml')
    case 'claude-desktop': return join(absolute(target.home), 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json')
    case 'claude-code': return join(absolute(target.project), '.mcp.json')
    default: throw Error('Unsupported client')
  }
}

type Table = Record<string, unknown>
function registration({ client, connection: c, name }: Setup): Table {
  if (typeof name !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(name) || Object.hasOwn(Object.prototype, name) || name === 'prototype')
    throw Error('Invalid registration name')
  const code = client === 'claude-code'
  if (c.transport === 'stdio') {
    const args = c.args === undefined ? [] : c.args
    if (!isAbsolute(c.command) || !Array.isArray(args) ||
        [c.command, ...args].some(s => typeof s !== 'string' || s.includes('\0') || (code && s.includes('${'))))
      throw Error('Invalid executable or arguments')
    return { ...(code && { type: 'stdio' }), command: c.command, ...(c.args !== undefined && { args: [...args] }) }
  }
  if (c.transport !== 'http' || client === 'claude-desktop') throw Error('Unsupported transport')
  const { port, path = '/mcp', bearerTokenEnvVar: variable } = c
  if (!Number.isInteger(port) || port < 1 || port > 65535 || typeof path !== 'string' ||
      !/^\/[A-Za-z0-9_/-]+$/.test(path) || typeof variable !== 'string' || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(variable))
    throw Error('Invalid loopback registration')
  const url = 'http://127.0.0.1:' + port + path
  return code ? { type: 'http', url, headers: { Authorization: 'Bearer ${' + variable + '}' } }
    : { url, bearer_token_env_var: variable }
}

function table(value: unknown): value is Table {
  return !!value && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date)
}

function document(text: string, toml: boolean): Table {
  if (toml) return parse(text)
  const root: unknown = JSON.parse(text)
  if (!table(root)) throw Error()
  const stack: Set<string>[] = []
  visit(text, {
    onObjectBegin() { stack.push(new Set()) },
    onObjectProperty(key) {
      const keys = stack.at(-1)!
      if (keys.has(key)) throw Error()
      keys.add(key)
    },
    onObjectEnd() { stack.pop() }
  })
  return root
}

// TOML tables have null prototypes. Compare values without relying on Node 24-only options.
const same = (a: unknown, b: unknown) => isDeepStrictEqual(structuredClone(a), structuredClone(b))
const limit = 4 * 1024 * 1024

function directory(path: string, create: boolean, privateOnly = false): boolean {
  if (process.platform !== 'darwin' && process.platform !== 'linux') throw Error('Manual setup required')
  const parent = dirname(path)
  if (path === parent) return true
  if (!directory(parent, create)) return false
  let stat = lstatSync(path, { throwIfNoEntry: false })
  if (!stat && create) {
    mkdirSync(path, { mode: 0o700 })
    stat = lstatSync(path)
  }
  if (!stat) return false
  if (!stat.isDirectory() || (stat.uid !== process.getuid!() && stat.uid !== 0) ||
      (stat.mode & 0o022 && !(stat.uid === 0 && stat.mode & 0o1000)) ||
      (privateOnly && (stat.mode & 0o077 || stat.uid !== process.getuid!()))) throw Error('Unsafe directory')
  return true
}

function snapshot(file: string) {
  if (!directory(dirname(file), false)) return
  const stat = lstatSync(file, { throwIfNoEntry: false })
  if (!stat) return
  if (!stat.isFile()) throw Error()
  const fd = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  try {
    const info = fstatSync(fd)
    if (!info.isFile() || info.ino !== stat.ino || info.dev !== stat.dev || info.uid !== process.getuid!() ||
        info.nlink !== 1 || !(info.mode & 0o200) || info.mode & 0o022 || info.size > limit) throw Error()
    const bytes = readFileSync(fd)
    if (bytes.length !== info.size) throw Error()
    return { bytes, identity: [info.dev, info.ino, info.mode, info.ctimeMs] }
  } finally { closeSync(fd) }
}

function prepare(setup: Setup) {
  const file = clientFile(setup)
  const desired = registration(setup)
  if (setup.client === 'claude-code' && !directory(dirname(file), false)) throw Error()
  const old = snapshot(file)
  const revision = createHash('sha256').update(JSON.stringify([file, setup.name, desired, old?.identity]))
    .update(old?.bytes ?? '').digest('hex')
  const toml = setup.client === 'codex'
  const key = toml ? 'mcp_servers' : 'mcpServers'
  const text = old ? new TextDecoder('utf-8', { fatal: true }).decode(old.bytes) : toml ? '' : '{}'
  const root = document(text, toml)
  const servers = Object.hasOwn(root, key) ? root[key] : {}
  if (!table(servers)) throw Error()
  const state = !Object.hasOwn(servers, setup.name) ? 'missing'
    : same(servers[setup.name], desired) ? 'configured' : 'different'
  const review: Review = { state, file, revision }
  const edit = (remove: boolean) => {
    root[key] = servers
    if (remove) delete servers[setup.name]
    else servers[setup.name] = desired
    const output = toml ? patch(text, root, { inlineTableStart: 2 })
      : !old ? JSON.stringify(root, null, 2) + '\n'
      : applyEdits(text, modify(text, [key, setup.name], remove ? undefined : desired, {}))
    if (!same(document(output, toml), root)) throw Error()
    const bytes = Buffer.from((old?.bytes.subarray(0, 3).equals(Buffer.from('\ufeff')) ? '\ufeff' : '') + output)
    if (bytes.length > limit) throw Error()
    return bytes
  }
  return { old, review, edit }
}

export function inspectClient(setup: Setup): Review {
  try { return prepare(setup).review }
  catch { throw Error('Cannot inspect settings. Check the location, permissions, format and transport.') }
}

function stage(file: string, bytes: Buffer) {
  const fd = openSync(file, 'wx', 0o600)
  try {
    writeFileSync(fd, bytes)
    fsyncSync(fd)
  } catch (error) {
    unlinkSync(file)
    throw error
  } finally { closeSync(fd) }
}

/** Call from an app-owned helper after explicit approval. Never pass raw settings to the UI. */
export function applyClient(setup: Setup, revision: string, action: Action, recoveryDirectory: string):
    Review & { backup?: string } {
  const { file, state, revision: current } = inspectClient(setup)
  if (revision !== current) throw Error('Settings changed. Review again.')
  if (!['configure', 'remove', 'replace'].includes(action) || (action === 'replace') !== (state === 'different'))
    throw Error('Review the different registration before replacing it.')
  const remove = action === 'remove'
  if (state === (remove ? 'missing' : 'configured')) return { file, state, revision }
  const folder = dirname(file)
  const lease = file + '.artificium-lock'
  const temp = join(folder, '.artificium-' + randomUUID() + '.tmp')
  let published = false
  try {
    if (!directory(folder, setup.client !== 'claude-code') || lstatSync(folder).uid !== process.getuid!()) throw Error()
    mkdirSync(lease, { mode: 0o700 })
    try {
      const { review, old, edit } = prepare(setup)
      if (review.revision !== current) throw Error()
      const bytes = edit(remove)
      let backup: string | undefined
      if (old) {
        const recovery = absolute(recoveryDirectory)
        if (recovery === folder || (setup.client === 'claude-code' && recovery.startsWith(folder + '/'))) throw Error()
        directory(recovery, true, true)
        backup = join(recovery, setup.client + '-' + randomUUID() + '.bak')
        stage(backup, old.bytes)
      }
      stage(temp, bytes)
      try {
        if (prepare(setup).review.revision !== current) throw Error()
        if (old) renameSync(temp, file)
        else linkSync(temp, file)
        published = true
      } finally {
        if (lstatSync(temp, { throwIfNoEntry: false })) unlinkSync(temp)
      }
      const result = prepare(setup)
      if (!result.old?.bytes.equals(bytes) || result.review.state !== (remove ? 'missing' : 'configured')) throw Error()
      return { ...result.review, backup }
    } finally { rmdirSync(lease) }
  } catch {
    throw Error(published ? 'Settings may have changed. Inspect the file and backups before continuing.'
      : 'Could not apply settings. Check permissions and concurrent edits, then review again.')
  }
}
