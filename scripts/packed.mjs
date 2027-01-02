import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { copyFile, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

export function npm(args, cwd, stderr = 'inherit') {
  return execFileSync(process.execPath, [process.env.npm_execpath, ...args,
    '--offline', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', stderr] })
}

export async function pack(component = 'build') {
  const directory = join('packages', component)
  const files = component === 'build' ? ['README.md', 'archive.mjs', 'index.mjs'] :
    (component === 'clients' ? ['index'] : ['index', 'catalog', 'host', 'ownership']).flatMap(module => ['dist/' + module + '.js', 'dist/' + module + '.d.ts'])
  return packFiles(directory, ['LICENSE', ...files, 'package.json'].sort())
}

const swiftInputs = ['LICENSE', 'Package.swift', 'Sources/ArtificiumDesktop/Registration.swift',
  'Sources/ArtificiumDesktop/ServerSupervisor.swift', 'Sources/ArtificiumUI/CompanionViews.swift',
  'Sources/ArtificiumUI/CompanionPanels.swift',
  'tests/ArtificiumDesktopTests/DesktopTests.swift', 'tests/ArtificiumUITests/CompanionViewsTests.swift']

// Discover omissions independently of the reviewed list. Never automatically ship new files.
async function swiftFiles(root, directory) {
  const files = []
  for (const entry of await readdir(join(root, directory), { withFileTypes: true })) {
    const path = directory + '/' + entry.name
    assert.ok(!entry.isSymbolicLink(), 'Unexpected link in Swift inputs: ' + path)
    if (entry.isDirectory()) files.push(...await swiftFiles(root, path))
    else if (entry.name.endsWith('.swift')) files.push(path)
  }
  return files
}

export async function checkDesktopInputs(root = '.') {
  const files = [...await swiftFiles(root, 'Sources'), ...await swiftFiles(root, 'tests/ArtificiumDesktopTests'),
    ...await swiftFiles(root, 'tests/ArtificiumUITests')]
  assert.deepEqual(files.sort(), swiftInputs.filter(path => path.includes('/')).sort(),
    'Review new or removed Swift sources and tests before updating swiftInputs')
}

export async function packDesktop(out) {
  await checkDesktopInputs()
  const dir = await mkdtemp(join(tmpdir(), 'Desktop source '))
  try {
    for (const file of swiftInputs) {
      await mkdir(join(dir, dirname(file)), { recursive: true })
      await copyFile(file, join(dir, file))
    }
    const { version } = JSON.parse(await readFile('packages/build/package.json'))
    await writeFile(join(dir, 'package.json'), JSON.stringify({
      name: 'artificium-desktop', version, license: 'MIT', description: 'SwiftPM sources for ArtificiumDesktop and optional ArtificiumUI'
    }, null, 2) + '\n')
    return await packFiles(dir, [...swiftInputs, 'package.json'].sort(), out)
  } finally { await rm(dir, { recursive: true, force: true }) }
}

async function packFiles(directory, inputs, out = resolve('out')) {
  await mkdir(out, { recursive: true })
  for (const input of inputs) {
    const path = join(directory, input)
    assert.ok(!(await readFile(path, 'utf8')).includes('\r'), `Expected LF line endings in ${path}`)
  }
  const [info] = JSON.parse(npm(['pack', '--pack-destination', out, '--json'], directory))
  const { version } = JSON.parse(await readFile('packages/build/package.json', 'utf8'))
  assert.equal(info.version, version)
  assert.deepEqual(info.files.map(f => f.path).sort(), inputs)
  const file = join(out, info.filename)
  const hash = createHash('sha256').update(await readFile(file)).digest('hex')
  await writeFile(file + '.sha256', hash + '  ' + info.filename + '\n')
  console.log(info.filename, hash)
  return file
}

async function verifyDesktopArchive(file) {
  const dir = await mkdtemp(join(tmpdir(), 'Desktop integrity '))
  try {
    const rebuilt = await packDesktop(dir)
    const bytes = await readFile(file)
    assert.deepEqual(await readFile(rebuilt), bytes, 'Independent Swift archives differ')
    await writeFile(join(dir, 'package.json'), '{"private":true}')
    npm(['install', '--save-dev', './' + basename(rebuilt)], dir)
    const lock = await readFile(join(dir, 'package-lock.json'))
    const pin = JSON.parse(lock).packages['node_modules/artificium-desktop']
    assert.equal(pin.integrity, 'sha512-' + createHash('sha512').update(bytes).digest('base64'))

    // Change only the gzip timestamp. The tarball still unpacks, but its digest differs.
    // An empty cache forces npm to read the actual file for this negative control.
    bytes[4] ^= 1
    await writeFile(rebuilt, bytes)
    const ci = ['ci', '--cache', join(dir, 'empty-cache')]
    assert.throws(() => npm(ci, dir, 'pipe'), error => /\bEINTEGRITY\b/.test(error.stderr))
    await copyFile(file, rebuilt)
    npm(ci, dir)
    assert.deepEqual(await readFile(join(dir, 'package-lock.json')), lock)
    console.log('Swift archive reproduced, altered bytes rejected and original restored')
  } finally { await rm(dir, { recursive: true, force: true }) }
}

export async function withPackage(file, desktopFile, check) {
  const dir = await mkdtemp(join(tmpdir(), 'Packed app é '))
  try {
    await writeFile(join(dir, 'package.json'), '{"private":true}')
    npm(['install', '--save-dev', file, desktopFile], dir)
    npm(['ci'], dir)
    const lock = JSON.parse(await readFile(join(dir, 'package-lock.json')))
    const expected = JSON.parse(await readFile('package-lock.json'))
    assert.equal(lock.packages['node_modules/tar'].integrity, expected.packages['node_modules/tar'].integrity)
    const desktop = join(dir, 'node_modules/artificium-desktop')
    const pin = lock.packages['node_modules/artificium-desktop']
    assert.equal(pin.dev, true)
    assert.equal(pin.integrity, 'sha512-' + createHash('sha512').update(await readFile(desktopFile)).digest('base64'))
    for (const path of swiftInputs) assert.deepEqual(await readFile(join(desktop, path)), await readFile(path))
    const base = join(dir, 'node_modules/artificium-build')
    assert.equal((await readFile(join(base, 'LICENSE'), 'utf8')), await readFile('LICENSE', 'utf8'))
    await writeFile(join(dir, 'public.mjs'), "export * from 'artificium-build'")
    const api = await import(pathToFileURL(join(dir, 'public.mjs')))
    assert.deepEqual(Object.keys(api), ['stageNode'])
    await assert.rejects(async () => api.stageNode({ platform: 'unsupported' }), /Unsupported|requires/)
    await check?.(api, desktop)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

export async function installServer(id, dir, file, clientsFile) {
  const src = join('apps', id)
  const files = id === 'lucerna' ? ['reader.mjs'] : ['review.md', 'headless.mjs', 'listener.mjs']
  for (const name of ['package.json', 'package-lock.json', 'app.mjs', 'model.mjs', ...files]) {
    await copyFile(join(src, name), join(dir, name))
  }
  await copyFile('apps/support/setup.mjs', join(dir, 'setup.mjs'))
  npm(['ci', '--omit=dev'], dir)
  npm(['install', '--no-save', file, clientsFile], dir)
  npm(['ls', '--all'], dir)
  const model = await import(pathToFileURL(join(dir, 'model.mjs')))
  const controller = new AbortController()
  const server = model.create({ signal: controller.signal })
  controller.abort()
  await server.close()
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  const desktop = await packDesktop()
  await verifyDesktopArchive(desktop)
  await withPackage(await pack(), desktop)
  const file = await pack('server')
  const clientsFile = await pack('clients')
  for (const id of ['lucerna', 'tabula']) {
    const dir = await mkdtemp(join(tmpdir(), 'Packed server é '))
    try {
      await installServer(id, dir, file, clientsFile)
      if (id === 'tabula') {
        const { Client } = await import('@modelcontextprotocol/client')
        const { StdioClientTransport } = await import('@modelcontextprotocol/client/stdio')
        const client = new Client({ name: 'headless', version: '1' })
        try {
          await client.connect(new StdioClientTransport({
            command: process.execPath, args: [join(dir, 'headless.mjs')], cwd: dir, env: { HOME: dir }
          }))
          const reply = await client.callTool({ name: 'list_notes', arguments: {} })
          assert.equal(reply.content[0].text, 'Sketch a new map')
        } finally { await client.close() }
      }
    }
    finally { await rm(dir, { recursive: true, force: true }) }
  }
}
