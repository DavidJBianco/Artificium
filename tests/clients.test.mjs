import assert from 'node:assert/strict'
import { test as run } from 'node:test'
const test = process.platform === 'win32' ? run.skip : run
import { chmodSync, linkSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync,
  symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { parse } from '@decimalturn/toml-patch'
import { inspectClient, applyClient, clientFile } from 'artificium-clients'

const stdio = { transport: 'stdio', command: '/Installed é/App', args: ['a b', '"test"', '\\'] }
const http = { transport: 'http', port: 5001, path: '/mcp/one', bearerTokenEnvVar: 'EXAMPLE_TOKEN' }
function fixture(t, client) {
  const home = mkdtempSync(join(realpathSync(tmpdir()), 'Clients é '))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const project = join(home, 'project')
  mkdirSync(project)
  const setup = { home, project, name: 'sample', client, connection: stdio }
  const file = clientFile(setup)
  const recovery = join(home, 'private')
  const change = (action, revision = inspectClient(setup).revision) => applyClient(setup, revision, action, recovery)
  return { setup, file, change, home, recovery }
}

for (const client of ['codex', 'claude-desktop', 'claude-code']) {
  test(client + ' creates, checks, updates only after consent and removes only an exact match', t => {
    const { setup, file, change, home } = fixture(t, client)
    const toml = client === 'codex'
    if (toml) assert.equal(clientFile({ ...setup, codexHome: home }), join(home, 'config.toml'))
    assert.equal(inspectClient(setup).state, 'missing')
    const created = change('configure')
    assert.equal(created.state, 'configured')
    assert.equal(statSync(file).mode & 0o777, 0o600)
    assert.deepEqual(change('configure'), inspectClient(setup))
    const original = toml ? '# private\nlarge = 9007199254740993\n[mcp_servers.peer]\ncommand = "/keep" # other\n'
      : '\ufeff{"large":9007199254740993, "mcpServers":{"peer":{"command":"/keep"}}}\n'
    writeFileSync(file, original)
    assert.throws(() => change('remove', created.revision), /changed/)
    const { backup, revision } = change('configure')
    assert.equal(readFileSync(backup, 'utf8'), original)
    assert.equal(statSync(backup).mode & 0o777, 0o600)
    const read = () => {
      const text = readFileSync(file, 'utf8')
      assert.match(text, /9007199254740993/)
      if (toml) assert.match(text, /# other/)
      else assert.ok(text.startsWith('\ufeff'))
      const entries = toml ? parse(text).mcp_servers : JSON.parse(text.slice(1)).mcpServers
      assert.equal(entries.peer.command, '/keep')
      return entries.sample
    }
    assert.deepEqual(read().args, stdio.args)
    setup.connection = http
    if (client === 'claude-desktop') {
      assert.throws(() => inspectClient(setup))
      setup.connection = { ...stdio, args: undefined }
    }
    assert.equal(inspectClient(setup).state, 'different')
    assert.throws(() => change('replace', revision), /changed/)
    for (const action of ['configure', 'remove']) assert.throws(() => change(action), /different/)
    assert.equal(change('replace').state, 'configured')
    if (toml) assert.equal(read().bearer_token_env_var, 'EXAMPLE_TOKEN')
    else if (client === 'claude-code') assert.equal(read().headers.Authorization, 'Bearer ${EXAMPLE_TOKEN}')
    else assert.equal(read().args, undefined)
    change('remove')
    assert.equal(read(), undefined)
    assert.equal(change('remove').state, 'missing')
  })
}

test('ambiguous input, unsafe paths, lock contention and invalid transports fail closed', t => {
  const { setup, file, home, change } = fixture(t, 'claude-code')
  for (const text of ['', '  ', '{"secret":12,"secret":1}', '{"mcpServers":[]}', '{"secret":', Buffer.from([255])]) {
    writeFileSync(file, text)
    assert.throws(() => inspectClient(setup), e => !e.message.includes('secret'))
    assert.deepEqual(readFileSync(file), Buffer.from(text))
  }
  writeFileSync(file, '{}')
  mkdirSync(file + '.artificium-lock')
  assert.throws(() => change('configure'))
  assert.equal(readFileSync(file, 'utf8'), '{}')
  chmodSync(file, 0o400)
  assert.throws(() => inspectClient(setup))
  chmodSync(file, 0o600)
  const other = join(home, 'other')
  linkSync(file, other)
  assert.throws(() => inspectClient(setup))
  unlinkSync(file)
  symlinkSync(other, file)
  assert.throws(() => inspectClient(setup))
  unlinkSync(file)
  symlinkSync(dirname(file), join(home, 'link'))
  assert.throws(() => inspectClient({ ...setup, project: join(home, 'link') }))
  for (const connection of [{ ...stdio, args: ['${VALUE}'] }, { ...stdio, command: 'relative' },
    { ...http, port: 0 }, { ...http, path: '/mcp?x' }, { ...http, bearerTokenEnvVar: 'a b' }])
    assert.throws(() => inspectClient({ ...setup, connection }))
  const codex = { ...setup, client: 'codex', codexHome: home }
  writeFileSync(clientFile(codex), 'secret=1\nsecret=2')
  assert.throws(() => inspectClient(codex), e => !e.message.includes('secret'))
})

test('two applications can share a file, and a failed backup leaves both entries intact', t => {
  const { setup, file, change, recovery } = fixture(t, 'codex')
  const peer = { ...setup, name: 'peer', connection: http }
  const before = inspectClient(peer)
  change('configure')
  assert.throws(() => applyClient(peer, before.revision, 'configure', recovery), /changed/)
  applyClient(peer, inspectClient(peer).revision, 'configure', recovery)
  const original = readFileSync(file)
  chmodSync(recovery, 0o755)
  assert.throws(() => change('remove'), /Could not apply/)
  assert.deepEqual(readFileSync(file), original)
  chmodSync(recovery, 0o700)
  change('remove')
  assert.equal(inspectClient(peer).state, 'configured')
  assert.equal(inspectClient(setup).state, 'missing')
})
