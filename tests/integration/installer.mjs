import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFile, readlink, readdir, rm, stat, access } from 'node:fs/promises'
import { join, resolve } from 'node:path'

function run(command, ...args) {
  return execFileSync(command, args, { timeout: 120000, encoding: 'utf8' }).trim()
}

export async function install(app) {
  const { name, bundle, home, license } = app
  const dmg = resolve('out', name + '.dmg')
  const record = JSON.parse(await readFile(dmg + '.json'))
  assert.equal(record.revision, run('git', 'rev-parse', 'HEAD'))
  assert.equal(record.name, name)
  assert.equal(record.target, 'darwin-arm64')
  assert.equal(record.version, '1.0.0')
  assert.equal(record.node, '24.24.0')
  const desktop = await readFile('out/artificium-desktop-0.1.0.tgz')
  assert.equal(record.desktopPin, createHash('sha256').update(desktop).digest('hex') + '  artificium-desktop-0.1.0.tgz')
  const clients = await readFile('out/artificium-clients-0.1.0.tgz')
  assert.equal(record.clientPin, createHash('sha256').update(clients).digest('hex') + '  artificium-clients-0.1.0.tgz')
  const server = await readFile('out/artificium-server-0.1.0.tgz')
  assert.equal(record.serverPin, createHash('sha256').update(server).digest('hex') + '  artificium-server-0.1.0.tgz')
  assert.equal(record.pin, (await readFile('out/artificium-build-0.1.0.tgz.sha256', 'utf8')).trim())
  const packed = await readFile('out/artificium-build-0.1.0.tgz')
  assert.equal(record.pin, createHash('sha256').update(packed).digest('hex') + '  artificium-build-0.1.0.tgz')
  assert.equal(record.sha256, createHash('sha256').update(await readFile(dmg)).digest('hex'))
  console.log('Installing', record)
  run('hdiutil', 'verify', dmg)
  const mount = join(home, 'media')
  run('hdiutil', 'attach', '-readonly', '-nobrowse', '-mountpoint', mount, dmg)
  app.mounted = true
  try {
    assert.equal(await readlink(join(mount, 'Applications')), '/Applications')
    assert.ok((await stat(join(mount, '.VolumeIcon.icns'))).size > 0)
    const source = join(mount, name + '.app')
    run('codesign', '--verify', '--strict', '--deep', source)
    await rm(bundle, { recursive: true, force: true })
    run('ditto', source, bundle)
  } finally {
    run('hdiutil', 'detach', mount)
    app.mounted = false
  }

  run('codesign', '--verify', '--deep', '--strict', bundle)
  const contents = join(bundle, 'Contents')
  const metadata = JSON.parse(run('plutil', '-convert', 'json', '-o', '-', join(contents, 'Info.plist')))
  assert.equal(metadata.CFBundleIdentifier, 'org.artificium.' + name.toLowerCase())
  assert.equal(metadata.CFBundleExecutable, name)
  assert.equal(metadata.CFBundleShortVersionString, record.version)
  assert.equal(metadata.LSMinimumSystemVersion, '15.0')
  const bin = join(contents, 'MacOS')
  app.executable = join(bin, metadata.CFBundleExecutable)
  assert.deepEqual((await readdir(bin)).sort(), [name, 'node'])
  run('codesign', '--verify', '--strict', join(bin, 'node'))
  const resources = join(contents, 'Resources')
  const notice = await readFile(join(resources, license))
  assert.equal(createHash('sha256').update(notice).digest('hex'), record.licenseSha256)
  assert.deepEqual((await readdir(resources)).sort(), [
    'App.icns', 'Artificium-LICENSE', license, 'app.mjs', 'endpoint.mjs',
    'node_modules', 'package-lock.json', 'package.json', 'relay.mjs', 'server.mjs', 'model.mjs', 'setup.mjs',
    ...(name === 'Lucerna' ? ['reader.mjs'] : ['headless.mjs', 'review.md', 'listener.mjs'])
  ].sort())
  const modules = join(resources, 'node_modules')
  const lock = JSON.parse(await readFile('apps/' + name.toLowerCase() + '/package-lock.json'))
  const installed = JSON.parse(await readFile(join(modules, '.package-lock.json')))
  const root = JSON.parse(await readFile('package-lock.json'))
  for (const dep of ['node_modules/jsonc-parser', 'node_modules/@decimalturn/toml-patch']) {
    lock.packages[dep] = root.packages[dep]
  }
  const packages = Object.keys(lock.packages).filter(Boolean)
  assert.deepEqual(Object.keys(installed.packages).sort(), [...packages, 'node_modules/artificium-server', 'node_modules/artificium-clients'].sort())
  for (const key of packages) {
    assert.equal(installed.packages[key].integrity, lock.packages[key].integrity)
  }
  assert.equal(installed.packages['node_modules/@modelcontextprotocol/ext-apps'] !== undefined, name === 'Lucerna')
  for (const file of [license, 'Artificium-LICENSE', 'App.icns', 'node_modules/jsonc-parser/LICENSE.md',
    ...['@decimalturn/toml-patch', 'artificium-clients', '@modelcontextprotocol/core',
    '@modelcontextprotocol/server', 'zod'].map(dep => 'node_modules/' + dep + '/LICENSE')]) {
    assert.ok((await stat(join(resources, file))).size > 0)
  }
  await assert.rejects(access(join(bundle, 'obsolete')), { code: 'ENOENT' })
  app.registration = { command: join(bin, 'node'), args: [join(resources, 'relay.mjs')] }
}
