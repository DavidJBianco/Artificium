import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cp, mkdir, mkdtemp, readFile, rename, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { npm, pack, withPackage } from './packed.mjs'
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
  await cp(src, project, { recursive: true, filter: path => !['.build', '.swiftpm'].includes(basename(path)) })
  await cp('apps/support/ExampleShell.swift', join(project, 'Sources/ExampleShell.swift'))
  const args = ['build', '--package-path', project, '-c', 'release']
  console.log(run('swift', ...args))
  const bin = run('swift', ...args, '--show-bin-path')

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
  await cp(join(src, 'app.mjs'), join(resources, 'app.mjs'))
  for (const file of ['endpoint.mjs', 'server.mjs', 'relay.mjs', 'package.json', 'package-lock.json']) {
    await cp(join('apps/support', file), join(resources, file))
  }
  npm(['ci', '--omit=dev'], resources)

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
  const evidence = { name, version, pin, sha256, revision: run('git', 'rev-parse', 'HEAD'),
    node: runtime.version, licenseSha256, target: 'darwin-arm64',
    buildNode: process.version, host: run('sw_vers', '-productVersion') }
  await writeFile(dmg + '.json', JSON.stringify(evidence, null, 2) + '\n')
  console.log(evidence)
}

const apps = process.argv.length === 2 ? ['lucerna', 'tabula'] : process.argv.slice(2)
if (apps.some(id => !['lucerna', 'tabula'].includes(id))) throw Error('Expected lucerna or tabula')
const file = await pack()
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
