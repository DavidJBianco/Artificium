import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, realpath, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'

// Run in a temporary build directory with the packed Swift and JS implementations.
export async function verifyRegistrations(temp, desktop, resources) {
  const executable = join(temp, 'registration-check')
  execFileSync('swiftc', [join(desktop, 'Sources/ArtificiumDesktop/Registration.swift'),
    'tests/integration/RegistrationCheck.swift', '-o', executable])
  const samples = JSON.parse(execFileSync(executable))
  const { clientFile, inspectClient } = await import(pathToFileURL(join(resources,
    'node_modules/artificium-clients/dist/index.js')))
  const home = join(await realpath(temp), 'synthetic')
  const project = join(home, 'project')
  await mkdir(project, { recursive: true, mode: 0o700 })
  const check = async (client, connection, snippet) => {
    const setup = { client, connection, home, project, name: 'fixture' }
    const file = clientFile(setup)
    await mkdir(dirname(file), { recursive: true, mode: 0o700 })
    await writeFile(file, snippet, { mode: 0o600 })
    assert.equal(inspectClient(setup).state, 'configured')
    if (connection.command) {
      const other = connection.command.normalize(connection.command === connection.command.normalize() ? 'NFD' : 'NFC')
      assert.notEqual(other, connection.command)
      assert.equal(inspectClient({ ...setup, connection: { ...connection, command: other } }).state, 'different')
    }
  }
  for (const form of ['NFC', 'NFD']) {
    const command = '/A "café"/relay'.normalize(form)
    for (const args of [[], ['', 'é with spaces', 'a"b', 'a\\b'], ['${HOME}']]) {
      const sample = samples.shift()
      for (const client of ['codex', 'claude-desktop', 'claude-code']) {
        const connection = { transport: 'stdio', command, args }
        if (client === 'codex' && !args.length) delete connection.args
        if (client === 'claude-code' && args.includes('${HOME}')) {
          assert.equal(sample[client], undefined)
          assert.throws(() => inspectClient({ client, connection, project, name: 'fixture' }))
        } else await check(client, connection, sample[client])
      }
    }
  }
  assert.equal(samples.length, 1)
  for (const client of ['codex', 'claude-code']) {
    await check(client, { transport: 'http', port: 8123, path: '/mcp/east', bearerTokenEnvVar: 'FIXTURE_TOKEN' },
      samples[0][client])
  }
  console.log('Swift snippets match the packed client editor')
}
