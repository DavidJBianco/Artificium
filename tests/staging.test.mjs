import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { chmod, mkdtemp, readdir, readFile, rm, writeFile, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { Header } from 'tar'
import { stageNode } from 'artificium-build'
import { stage, verifyMac } from '../packages/build/archive.mjs'

const version = '24.24.0'
const pin = { version, platform: 'darwin', arch: 'arm64' }
const root = 'node-v' + version + '-darwin-arm64'
const binary = [root + '/bin/node', Buffer.from('dummy')]
const notice = [root + '/LICENSE', Buffer.from([0, 255, 97, 10])]
const link = name => [name, Buffer.alloc(0), 'SymbolicLink']
const good = [binary, notice, ...['npm', 'npx', 'corepack'].map(n => link(root + '/bin/' + n))]

function archive(entries) {
  const blocks = entries.flatMap(([path, data, type = 'File']) => {
    const header = new Header({ path, type, size: data.length, linkpath: type === 'File' ? '' : '../other' })
    header.encode()
    return [header.block, data, Buffer.alloc((512 - data.length % 512) % 512)]
  })
  return gzipSync(Buffer.concat([...blocks, Buffer.alloc(1024)]))
}

async function fixture(t, entries = good) {
  const parent = await mkdtemp(join(tmpdir(), 'Staging é '))
  t.after(() => rm(parent, { force: true, recursive: true }))
  const file = join(parent, 'node.tar.gz')
  const data = entries instanceof Buffer ? entries : archive(entries)
  await writeFile(file, data)
  return {
    ...pin, parent, archive: file, sha256: createHash('sha256').update(data).digest('hex'),
    executable: 'MacOS/node', license: 'Resources/Node-LICENSE'
  }
}

test('two layouts, concurrent staging and replacement pin', async t => {
  const opts = await fixture(t)
  const verify = async (path, target) => {
    assert.deepEqual(await readFile(path), binary[1])
    assert.deepEqual(target, pin)
  }
  const outputs = await Promise.all(['', '.txt'].map(suffix =>
    stage({ ...opts, license: opts.license + suffix }, verify)))
  assert.notEqual(outputs[0].directory, outputs[1].directory)
  for (const out of outputs) {
    assert.deepEqual(await readFile(out.licensePath), notice[1])
    assert.equal((await readdir(out.directory, { recursive: true })).length, 4)
    if (process.platform !== 'win32') assert.ok((await stat(out.nodePath)).mode & 0o100)
  }
  const next = await fixture(t, [binary, notice].map(([p, b]) => [p.replace(version, '24.25.0'), b]))
  await stage({ ...next, version: '24.25.0' }, (_, target) => assert.equal(target.version, '24.25.0'))
  await writeFile(opts.archive, 'cache changed')
  await assert.rejects(stage(opts, verify), /digest mismatch/)
})

for (const [name, entries] of Object.entries({
  duplicate: [...good, binary], missing: [notice], empty: [binary, [notice[0], Buffer.alloc(0)]],
  symlink: [link(binary[0]), notice], ancestor: [link(root + '/bin'), ...good],
  hardlink: [[binary[0], Buffer.alloc(0), 'Link'], notice],
  traversal: [...good, [root + '/dir/../LICENSE', notice[1]]],
  alias: [...good, [root + '/bin/./node', binary[1]]],
  absolute: [...good, ['/' + binary[0], binary[1]]], wrongRoot: [['bad/bin/node', binary[1]], notice],
  oversized: [binary, [notice[0], Buffer.alloc(2 * 1024 * 1024 + 1)]],
  truncated: archive(good).subarray(0, -8)
})) {
  test('reject ' + name + ' before verification', async t => {
    const opts = await fixture(t, entries)
    let called = false
    await assert.rejects(stage(opts, () => { called = true }))
    assert.equal(called, false)
    assert.deepEqual(await readdir(opts.parent), ['node.tar.gz'])
  })
}

test('unwritable staging parent preserves the input', {
  skip: process.platform === 'win32' || process.getuid() === 0
}, async t => {
  const opts = await fixture(t)
  await chmod(opts.parent, 0o500)
  try {
    await assert.rejects(stage(opts, assert.fail), { code: 'EACCES' })
    assert.deepEqual(await readdir(opts.parent), ['node.tar.gz'])
  } finally { await chmod(opts.parent, 0o700) }
})

test('public entry rejects unsupported platforms and invalid input', async t => {
  const opts = await fixture(t)
  await assert.rejects(async () => stageNode({ ...opts, platform: 'win32' }), /Unsupported|requires/)
  await assert.rejects(async () => stageNode({ ...opts, sha256: '0'.repeat(64) }), /digest mismatch|requires/)
})

test('contain outputs, clean up on write and verifier failures', async t => {
  const opts = await fixture(t)
  for (const license of ['../escape', '/outside', 'C:\\outside', 'macos/NODE', 'a/./b']) {
    await assert.rejects(stage({ ...opts, license }, assert.fail), /path/)
  }
  await assert.rejects(stage({ ...opts, license: 'MacOS/node/file' }, assert.fail))
  await assert.rejects(stage(opts, () => { throw Error('verification failed') }), /verification failed/)
  assert.deepEqual(await readdir(opts.parent), ['node.tar.gz'])
})

test('verify signature before probing with limited time and clean environment', () => {
  const calls = []
  assert.throws(() => verifyMac('/stage/node', pin, command => {
    calls.push(command)
    throw Error('failure')
  }), /signature/)
  assert.deepEqual(calls, ['/usr/bin/codesign'])
  for (const result of ['22.0.0/darwin/arm64', version + '/linux/arm64', version + '/darwin/x64', null]) {
    assert.throws(() => verifyMac('/stage/node', pin, (command, args, options) => {
      if (command !== '/stage/node') return
      assert.deepEqual(Object.keys(options.env), ['PATH'])
      assert.equal(options.timeout, 10000)
      if (!result) throw Error('timeout')
      return result
    }), /Unexpected Node|timed out/)
  }
})
