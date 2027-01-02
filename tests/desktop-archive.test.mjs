import assert from 'node:assert/strict'
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { checkDesktopInputs } from '../scripts/packed.mjs'

test('new Swift sources and tests require archive review, including nested files', async t => {
  const root = await mkdtemp(join(tmpdir(), 'Desktop inputs '))
  t.after(() => rm(root, { recursive: true, force: true }))
  const trees = ['Sources/ArtificiumDesktop', 'tests/ArtificiumDesktopTests',
    'Sources/ArtificiumUI', 'tests/ArtificiumUITests']
  for (const path of trees) await cp(path, join(root, path), { recursive: true })
  await checkDesktopInputs(root)
  for (const path of trees) {
    const nested = join(root, path, 'Nested')
    await mkdir(nested)
    const extra = join(nested, 'Omitted.swift')
    await writeFile(extra, '// synthetic addition')
    await assert.rejects(checkDesktopInputs(root), /swiftInputs/)
    await rm(extra)
  }
  await checkDesktopInputs(root)
})
