import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { tmpdir } from 'node:os'
import { mkdtemp, rm, mkdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { claimServerLock } from 'artificium-server'

test('server exclusion interoperates with an independent SQLite writer, even after owner death',
  { timeout: 12000 }, async t => {
    const root = await mkdtemp(join(tmpdir(), 'Lock é '))
    const file = join(root, 'server.lock')
    t.after(() => rm(root, { recursive: true, force: true }))
    const bad = join(root, 'directory')
    await mkdir(bad)
    await assert.rejects(claimServerLock(bad), /Unsafe/)
    const owner = await claimServerLock(file)
    const inode = (await stat(file)).ino
    const child = spawn(process.execPath, ['--input-type=module', '-e', `
      import { DatabaseSync } from 'node:sqlite'
      const db = new DatabaseSync(process.argv[1])
      process.stdin.on('data', () => {
        try { db.exec('BEGIN IMMEDIATE'); console.log('owned') }
        catch (e) { if (e.errcode !== 5) throw e; console.log('busy') }
      })
    `, file])
    const exited = once(child, 'exit')
    const attempt = async () => {
      child.stdin.write('try')
      return (await once(child.stdout, 'data'))[0].toString().trim()
    }
    try {
      assert.equal(await attempt(), 'busy')
      owner.close()
      owner.close()
      assert.equal(await attempt(), 'owned')
      assert.equal(await claimServerLock(file), undefined)
    } finally {
      owner.close()
      child.kill('SIGKILL')
      await exited
    }
    const next = await claimServerLock(file)
    next.close()
    assert.equal((await stat(file)).ino, inode)
  })
