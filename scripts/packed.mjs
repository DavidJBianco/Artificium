import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

export function npm(args, cwd) {
  return execFileSync(process.execPath, [process.env.npm_execpath, ...args,
    '--offline', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd, encoding: 'utf8' })
}

export async function pack() {
  const out = resolve('out')
  await mkdir(out, { recursive: true })
  const [info] = JSON.parse(npm(['pack', '--pack-destination', out, '--json'], 'packages/build'))
  assert.deepEqual(info.files.map(f => f.path).sort(),
    ['LICENSE', 'README.md', 'archive.mjs', 'index.mjs', 'package.json'])
  const file = join(out, info.filename)
  const hash = createHash('sha256').update(await readFile(file)).digest('hex')
  await writeFile(file + '.sha256', hash + '  ' + info.filename + '\n')
  console.log(info.filename, hash)
  return file
}

export async function withPackage(file, check) {
  const dir = await mkdtemp(join(tmpdir(), 'Packed app é '))
  try {
    await writeFile(join(dir, 'package.json'), '{"private":true}')
    npm(['install', '--save-dev', file], dir)
    npm(['ci'], dir)
    const lock = JSON.parse(await readFile(join(dir, 'package-lock.json')))
    const expected = JSON.parse(await readFile('package-lock.json'))
    assert.equal(lock.packages['node_modules/tar'].integrity, expected.packages['node_modules/tar'].integrity)
    const base = join(dir, 'node_modules/artificium-build')
    assert.equal((await readFile(join(base, 'LICENSE'), 'utf8')), await readFile('LICENSE', 'utf8'))
    await writeFile(join(dir, 'public.mjs'), "export * from 'artificium-build'")
    const api = await import(pathToFileURL(join(dir, 'public.mjs')))
    assert.deepEqual(Object.keys(api), ['stageNode'])
    await assert.rejects(async () => api.stageNode({ platform: 'unsupported' }), /Unsupported|requires/)
    await check?.(api)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

if (fileURLToPath(import.meta.url) === process.argv[1]) await withPackage(await pack())
