import { readFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { inspectClient, applyClient } from 'artificium-clients'
import { name } from './app.mjs'
import { endpoint } from './endpoint.mjs'

// The examples always operate on a synthetic home and project inside their own private profile.
try {
  endpoint()
  const [client, transport, action, revision, command, relay] = process.argv.slice(2)
  const home = join(process.cwd(), 'Fixtures')
  const project = join(home, 'Project')
  if (client === 'claude-code') mkdirSync(project, { recursive: true, mode: 0o700 })
  const connection = transport === 'stdio' ? { transport, command, args: [relay] } : {
    transport, port: Number(new URL(JSON.parse(readFileSync('http.json')).url).port),
    bearerTokenEnvVar: name.toUpperCase() + '_TOKEN'
  }
  const setup = { client, name, home, project, connection }
  const result = action === 'check' ? inspectClient(setup)
    : applyClient(setup, revision, action, join(process.cwd(), 'Recovery'))
  process.stdout.write(JSON.stringify({ state: result.state, file: result.file, revision: result.revision }))
} catch { process.exitCode = 1 }
