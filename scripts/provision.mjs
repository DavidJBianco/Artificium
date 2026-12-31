import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'

// npm 10 also needs registry metadata to validate peers of a local tarball.
// npm ci alone does not reliably warm the offline cache on all hosts.
const inputs = new Set()
for (const dir of ['apps/lucerna', 'apps/tabula', '.']) {
  const { packages } = JSON.parse(await readFile(dir + '/package-lock.json'))
  for (const [path, entry] of Object.entries(packages)) {
    if (!path.startsWith('node_modules/') || entry.link || entry.dev) continue
    const name = path.split('node_modules/').at(-1)
    inputs.add(name + '@' + entry.version)
  }
}
execFileSync(process.execPath, [process.env.npm_execpath, 'cache', 'add', ...inputs, '--ignore-scripts'],
  { stdio: 'inherit' })
