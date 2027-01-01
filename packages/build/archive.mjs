import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { open, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { entriesSync } from 'tar'

const MiB = 1024 * 1024

export function verifyMac(file, pin, run = execFileSync) {
  const options = {
    env: { PATH: '/usr/bin:/bin' }, cwd: dirname(file), timeout: 10000,
    killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', maxBuffer: 16384
  }
  try {
    run('/usr/bin/codesign', ['--verify', '--strict', file], options)
  } catch {
    throw Error('Node signature verification failed')
  }
  let report
  try {
    report = run(file, ['-p', '[process.versions.node,process.platform,process.arch].join("/")'], options)
  } catch {
    throw Error('Node probe failed or timed out')
  }
  if (report.trim() !== [pin.version, pin.platform, pin.arch].join('/')) throw Error('Unexpected Node build')
}

// Build-time only. Hash the exact bounded snapshot that we parse, even for a cache hit.
async function snapshot(archive, sha256) {
  const input = await open(archive, 'r')
  try {
    const stat = await input.stat()
    if (!stat.isFile() || !stat.size || stat.size > 96 * MiB) throw Error('Invalid archive size')
    const bytes = Buffer.alloc(stat.size)
    for (let offset = 0; offset < bytes.length;) {
      const { bytesRead } = await input.read(bytes, offset, bytes.length - offset, offset)
      if (!bytesRead) throw Error('Truncated archive')
      offset += bytesRead
    }
    if (createHash('sha256').update(bytes).digest('hex') !== sha256) throw Error('Archive digest mismatch')
    return bytes
  } finally {
    await input.close()
  }
}

function select(bytes, root) {
  const data = gunzipSync(bytes, { maxOutputLength: 320 * MiB })
  const selected = new Map()
  const node = root + '/bin/node'
  const license = root + '/LICENSE'
  let count = 0
  // Never use entry names as output paths or ask tar to extract links.
  for (const entry of entriesSync(data, { strict: true, platform: 'posix' })) {
    if (++count > 20000) throw Error('Too many archive entries')
    const name = entry.type === 'Directory' ? entry.path.replace(/\/$/, '') : entry.path
    if (name.split('/')[0] !== root || name.includes('\\') ||
        name.split('/').some(part => !part || part === '.' || part === '..')) {
      throw Error('Unexpected archive path')
    }
    if (name === root || name === root + '/bin') {
      if (entry.type !== 'Directory') throw Error('Invalid archive ancestor')
      continue
    }
    if (name !== node && name !== license) continue
    if (selected.has(name) || entry.type !== 'File' || entry.linkpath ||
        !entry.size || entry.size > (name === node ? 192 : 2) * MiB) {
      throw Error('Invalid or duplicate runtime member')
    }
    selected.set(name, entry.bytes())
  }
  if (selected.size !== 2) throw Error('Missing runtime member')
  return [selected.get(node), selected.get(license)]
}

function destination(path) {
  return typeof path === 'string' && path.split('/').every(part =>
    /^[A-Za-z0-9_-][A-Za-z0-9_. -]*$/.test(part) && !/[. ]$/.test(part))
}

// Only the public entry point selects the native verifier. Tests exercise this
// internal boundary with synthetic bytes and no process execution.
export async function stage(options, verify) {
  const { archive, version, platform, arch, sha256, parent, executable, license } = options
  if (platform !== 'darwin' || arch !== 'arm64') throw Error('Unsupported Node target')
  if (!/^\d+\.\d+\.\d+$/.test(version) || !/^[a-f0-9]{64}$/.test(sha256)) throw Error('Invalid Node pin')
  if (!isAbsolute(archive) || !isAbsolute(parent) || !destination(executable) ||
      !destination(license) || executable.toLowerCase() === license.toLowerCase()) {
    throw Error('Invalid staging path')
  }
  const root = `node-v${version}-${platform}-${arch}`
  const [binary, notice] = select(await snapshot(archive, sha256), root)
  const directory = await mkdtemp(join(parent, 'node-stage-'))
  try {
    const nodePath = join(directory, executable)
    const licensePath = join(directory, license)
    for (const [file, content, mode] of [[nodePath, binary, 0o755], [licensePath, notice, 0o644]]) {
      await mkdir(dirname(file), { recursive: true })
      await writeFile(file, content, { flag: 'wx', mode })
    }
    await verify(nodePath, { version, platform, arch })
    return { directory, nodePath, licensePath }
  } catch (error) {
    await rm(directory, { recursive: true, force: true })
    throw error
  }
}
