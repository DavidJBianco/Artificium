import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cp, mkdir, mkdtemp, readFile, rename, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { installServer, pack, withPackage } from './packed.mjs'
import assert from 'node:assert/strict'
import { runtime } from './runtime.mjs'

function run(command, ...args) {
  return execFileSync(command, args, { encoding: 'utf8', timeout: 300000 }).trim()
}

function plist(name, version) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleName</key><string>${name}</string>
<key>CFBundleIdentifier</key><string>org.artificium.${name.toLowerCase()}</string>
<key>CFBundleExecutable</key><string>${name}</string>
<key>CFBundleIconFile</key><string>App.icns</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>${version}</string>
<key>CFBundleVersion</key><string>1</string>
<key>LSMinimumSystemVersion</key><string>15.0</string>
<key>LSUIElement</key><true/>
</dict></plist>`
}

async function assemble(id, temp, stageNode, pin) {
  const src = join('apps', id)
  const { name, version, license } = await import('../apps/' + id + '/app.mjs')
  const project = join(temp, 'project')
  await mkdir(project)
  await cp(join(src, 'Package.swift'), join(project, 'Package.swift'))
  await cp(join(src, 'Sources'), join(project, 'Sources'), { recursive: true })
  await cp('apps/support/ExampleShell.swift', join(project, 'Sources/ExampleShell.swift'))
  // Simulate the release tag only inside the disposable build directory.
  const fixture = join(temp, 'Artificium')
  run('git', 'init', '-q', '--object-format=sha1', fixture)
  for (const item of ['Package.swift', 'Sources', 'tests/ArtificiumDesktopTests', 'LICENSE']) {
    await cp(item, join(fixture, item), { recursive: true })
  }
  run('git', '-C', fixture, 'add', '.')
  run('git', '-C', fixture, '-c', 'user.name=Fixture', '-c', 'user.email=test@example.invalid',
    '-c', 'commit.gpgSign=false', 'commit', '-qm', 'Local build fixture')
  run('git', '-C', fixture, '-c', 'tag.gpgSign=false', 'tag', '0.1.0')
  process.env.ARTIFICIUM_SOURCE = fixture
  const options = ['--package-path', project, '--cache-path', join(temp, 'cache'),
    '--security-path', join(temp, 'security'), '--config-path', join(temp, 'config')]
  run('swift', 'package', ...options, 'resolve')
  const lock = join(project, 'Package.resolved')
  const resolved = await readFile(lock, 'utf8')
  const { pins } = JSON.parse(resolved)
  assert.equal(pins.length, 1)
  assert.equal(pins[0].state.version, '0.1.0')
  assert.equal(pins[0].state.revision, run('git', '-C', fixture, 'rev-parse', 'HEAD'))
  const args = ['build', ...options, '--disable-automatic-resolution', '-c', 'release']
  if (id === 'lucerna') {
    console.log(run('make', '-f', 'apps/lucerna/Makefile', 'PROJECT=' + project, 'ISOLATION=' + temp, 'build'))
  } else console.log(run('swift', ...args))
  const bin = run('swift', ...args, '--show-bin-path')
  assert.equal(await readFile(lock, 'utf8'), resolved)

  const volume = join(temp, 'volume')
  const app = join(volume, name + '.app')
  const contents = join(app, 'Contents')
  const resources = join(contents, 'Resources')
  await mkdir(app, { recursive: true })
  const { directory, licensePath } = await stageNode({ ...runtime, parent: temp, license })
  const licenseSha256 = createHash('sha256').update(await readFile(licensePath)).digest('hex')
  await rename(directory, contents)
  await cp(join(bin, name), join(contents, 'MacOS', name))
  run('strip', '-S', join(contents, 'MacOS', name))
  await writeFile(join(contents, 'Info.plist'), plist(name, version))
  await cp('LICENSE', join(resources, 'Artificium-LICENSE'))
  for (const file of ['endpoint.mjs', 'server.mjs', 'relay.mjs']) {
    await cp(join('apps/support', file), join(resources, file))
  }
  await installServer(id, resources, serverFile, clientsFile)

  const icons = join(temp, 'App.iconset')
  await mkdir(icons)
  run('swift', 'scripts/Icon.swift', icons, name)
  const icon = join(resources, 'App.icns')
  run('iconutil', '-c', 'icns', icons, '-o', icon)
  await cp(icon, join(volume, '.VolumeIcon.icns'))
  await symlink('/Applications', join(volume, 'Applications'))
  run('SetFile', '-a', 'C', volume)
  run('codesign', '--force', '--sign', '-', '--timestamp=none', app)
  run('codesign', '--verify', '--deep', '--strict', app)

  const dmg = resolve('out', name + '.dmg')
  run('hdiutil', 'create', '-fs', 'HFS+', '-format', 'UDZO', '-volname', name,
    '-srcfolder', volume, '-ov', dmg)
  const sha256 = createHash('sha256').update(await readFile(dmg)).digest('hex')
  const evidence = { name, version, pin, serverPin, clientPin, swift: pins[0].state, sha256, revision: run('git', 'rev-parse', 'HEAD'),
    node: runtime.version, licenseSha256, target: 'darwin-arm64',
    buildNode: process.version, host: run('sw_vers', '-productVersion') }
  await writeFile(dmg + '.json', JSON.stringify(evidence, null, 2) + '\n')
  console.log(evidence)
}

const apps = process.argv.length === 2 ? ['lucerna', 'tabula'] : process.argv.slice(2)
if (apps.some(id => !['lucerna', 'tabula'].includes(id))) throw Error('Expected lucerna or tabula')
const file = await pack()
const clientsFile = await pack('clients')
const clientPin = (await readFile(clientsFile + '.sha256', 'utf8')).trim()
const serverFile = await pack('server')
const serverPin = (await readFile(serverFile + '.sha256', 'utf8')).trim()
const pin = (await readFile(file + '.sha256', 'utf8')).trim()
for (const id of apps) {
  console.time(id)
  const temp = await mkdtemp(join(tmpdir(), 'Example build é '))
  try {
    await withPackage(file, ({ stageNode }) => assemble(id, temp, stageNode, pin))
  } finally {
    await rm(temp, { recursive: true, force: true })
  }
  console.timeEnd(id)
}
