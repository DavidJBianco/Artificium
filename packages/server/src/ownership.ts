import { lstatSync } from 'node:fs'
import { dirname, isAbsolute } from 'node:path'

/** Caller chooses a stable file in a private directory. Never unlink it on release. */
export async function claimServerLock(file: string) {
  if (!isAbsolute(file)) throw Error('Expected absolute lock file')
  const directory = lstatSync(dirname(file))
  if (!directory.isDirectory() || (process.getuid && (directory.uid !== process.getuid() || directory.mode & 0o077))) {
    throw Error('Unsafe lock directory')
  }
  const prior = lstatSync(file, { throwIfNoEntry: false })
  if (prior && (!prior.isFile() || prior.nlink !== 1 || (process.getuid && prior.uid !== process.getuid()))) {
    throw Error('Unsafe lock file')
  }
  // Lazy import keeps the SQLite requirement out of ordinary MCP startup.
  const { DatabaseSync } = await import('node:sqlite')
  const database = new DatabaseSync(file)
  try {
    database.exec('BEGIN IMMEDIATE')
  } catch (error) {
    database.close()
    if ((error as { errcode?: number }).errcode === 5) return undefined
    throw error
  }
  let held = true
  return { close() {
    if (held) { database.close(); held = false }
  } }
}
