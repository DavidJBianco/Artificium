import { homedir } from 'node:os'
import { join } from 'node:path'
import { lstatSync } from 'node:fs'
import { name } from './app.mjs'

// Use a relative socket name so a long home path cannot truncate it.
export function endpoint() {
  const profile = join(homedir(), '.artificium-' + name.toLowerCase())
  const stat = lstatSync(profile)
  if (!stat.isDirectory() || stat.uid !== process.getuid() || (stat.mode & 0o077)) {
    throw Error('Unsafe profile')
  }
  process.chdir(profile)
  return './mcp.sock'
}
