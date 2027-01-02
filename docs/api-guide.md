# Artificium API guide

**Provisional macOS API · 0.2.0-rc.1** · [Setup](developer-guide.md#run-the-pilot) · [Troubleshooting](developer-guide.md#troubleshooting) · [Four packages](../README.md#choose-packages)

Follow the [installation guide](developer-guide.md#install-the-packages) for the four archives. Identify development builds by revision and digest. Earlier 0.1.0 trials used different archives.

| Package | Named export | Use it to |
| --- | --- | --- |
| `artificium-build` | [`stageNode(options)`](#stagenode) | Prepare a verified Node executable and its license for a macOS bundle. |
| `artificium-server` | [`createHost(options)`](#createhost) | Serve stdio and optional mixed-generation HTTP with independent connection and request limits. |
| `artificium-server` | [`defineTool`, `checkCatalog` and `registerCatalog`](#checkcatalog-and-registercatalog) | Validate app-owned definitions, publish tools and guides, refresh availability. |
| `artificium-clients` | [`clientFile`, `inspectClient`, `applyClient`](#automatic-client-configuration) | Review and edit one registration at a time. |
| `artificium-desktop` (SwiftPM product `ArtificiumDesktop`) | [`ApplicationInstance`, `ProfileLock`, `ServerRegistration`, `ServerSupervisor`](#artificiumdesktop) | Own a macOS profile, generate client settings and supervise a server. |
| `artificium-desktop` (optional SwiftPM product `ArtificiumUI`) | [Header, status and review](#artificiumui), [client, settings and About views](#shared-panels) | Present identity, state and a selectable review on macOS. |

This is the public draft API at this revision. Import from the package root. The apps, test drivers and build scripts are examples and tooling. The synthetic MCP tools `list_documents` and `list_notes` belong to the apps. Both [local consumer trials](roadmap.md#4-verify-two-independent-adoptions) passed.

## stageNode

~~~js
import { stageNode } from 'artificium-build'

const { directory, nodePath, licensePath } = await stageNode(options)
~~~

**Signature** — `stageNode(options: StageOptions): Promise<StagedNode>`. The type names below describe plain JavaScript objects. The package ships ESM JavaScript. Use Node 22 or 24 on an Apple Silicon Mac for staging. The Node version running your build can differ from the version you bundle.

### StageOptions

Pass one object. All eight properties are required strings.

| Property | Meaning | Example |
| --- | --- | --- |
| `archive` | Absolute path to an existing official Node tar.gz file. The file name is arbitrary. | `resolve('.cache/node.tar.gz')` |
| `parent` | Absolute path to an existing, writable, caller-controlled scratch directory. | `scratch` in the example below |
| `version` | Target Node version with three numeric components and no leading `v`. | `'24.24.0'` |
| `platform` | Target OS. Only Darwin is supported. | `'darwin'` |
| `arch` | Target CPU. Only Apple Silicon is supported. | `'arm64'` |
| `sha256` | Independently reviewed digest of the compressed archive, 64 lowercase hexadecimal characters. | [Reference pin](../scripts/runtime.mjs) |
| `executable` | Destination relative to the fresh staging directory. | `'MacOS/node'` |
| `license` | Distinct destination relative to the same directory. | `'Resources/Node-LICENSE.txt'` |

Use forward slashes in destinations. Each component starts with an ASCII letter, digit, underscore or hyphen. Subsequent characters may also include dots and spaces, except at the end. Keep the paths distinct under case folding. Neither file can be an ancestor of the other. Absolute input paths can contain spaces and Unicode.

### StagedNode

The promise resolves after the strict native signature check and a probe of the staged executable's version, platform and architecture. Each result property is an absolute path string.

| Property | What it points to |
| --- | --- |
| `directory` | New private directory under `parent`, unique to this call. |
| `nodePath` | Runnable Node executable under `directory` at `executable`. |
| `licensePath` | Unmodified Node license bytes under `directory` at `license`. |

**Ownership.** The caller owns the result on success. Move `directory` into a fresh bundle as `Contents` before adding the rest of the app, or copy both files into the candidate and remove `directory`. Paths in the original result become stale after a move. Sign and verify the assembled app separately. See the [example builder](../scripts/build.mjs).

**Failures.** Await the call and handle rejection. Unsupported targets, invalid arguments, archive or filesystem errors, failed verification and timeouts all reject. The helper attempts to remove its own incomplete directory. Discard the enclosing failed candidate and surface cleanup failures. Error wording can change. See the [diagnostic table](developer-guide.md#troubleshooting).

**Execution cost.** The helper reads a bounded snapshot, hashes it and selects exactly one regular `bin/node` and `LICENSE` under `node-v<version>-darwin-arm64/`. It ignores unrelated links. The compressed and expanded limits are 96 and 320 MiB, with at most 20,000 entries. Node and its license are limited to 192 and 2 MiB respectively. Decompression and native checks block the calling thread. Each subprocess has a 10-second timeout. Use this in a build process. The helper performs no downloads or cache updates.

## Run a complete example

After [provisioning the archive and creating the package](developer-guide.md#run-the-pilot), run these commands from the Artificium root in a POSIX shell. They create an isolated project and use the local package without a workspace link. Keep the same shell for the final command.

~~~sh
archive="$PWD/.cache/node.tar.gz"
package="$PWD/out/artificium-build-0.2.0-rc.1.tgz"
example="$(mktemp -d)"
cd "$example"
printf '%s\n' '{"private":true}' > package.json
npm install --offline --ignore-scripts --no-audit --no-fund --save-dev "$package"
~~~

Save this as `stage-example.mjs` in that temporary project. If you provisioned a different archive location, set `archive` in the shell to its absolute path before running the command.

~~~js
import { stageNode } from 'artificium-build'
import { mkdtemp, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'

const scratch = await mkdtemp(join(tmpdir(), 'stage-example-'))
try {
  const result = await stageNode({
    archive: process.argv[2],
    parent: scratch,
    version: '24.24.0',
    platform: 'darwin',
    arch: 'arm64',
    sha256: 'a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14',
    executable: 'MacOS/node',
    license: 'Resources/Node-LICENSE'
  })
  for (const file of [result.nodePath, result.licensePath]) {
    if (!(await stat(file)).isFile()) throw Error('Expected a file')
    console.log(relative(result.directory, file))
  }
} finally {
  await rm(scratch, { recursive: true, force: true })
}
~~~

~~~sh
node stage-example.mjs "$archive"
~~~

Expect `MacOS/node` and `Resources/Node-LICENSE` on separate lines. The script removes its staging tree even on failure. The temporary npm project remains available for experimentation. Change only `license` to `'Resources/Node-LICENSE.txt'` to try Tabula's layout. To test a rejection, change one digest character in the example, run it again and expect `Archive digest mismatch` before any executable runs.

## createHost

Install the local `out/artificium-server-0.2.0-rc.1.tgz` from [the packed build](developer-guide.md#run-the-pilot) alongside the [exact SDK and Zod peers](../packages/server/package.json). The package ships JavaScript and TypeScript declarations. Import named functions directly. See [Tabula's dependency lock](../apps/tabula/package-lock.json) and [headless entry point](../apps/tabula/headless.mjs).

This complete example runs under Node 22.13.0 or later in the 22.x line, or Node 24, as an ESM file in the workspace after `npm run build`. Connect to it as a stdio subprocess. Only MCP messages belong on stdout.

~~~js
import { Duplex } from 'node:stream'
import { McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'
import { createHost, registerCatalog } from 'artificium-server'

const host = createHost({
  limit: 1,
  create(scope) {
    const server = new McpServer({ name: 'example', version: '1' })
    registerCatalog(server, {
      tools: [{
        name: 'echo',
        description: 'Return the supplied text.',
        inputSchema: z.strictObject({ text: z.string().max(256) }),
        run({ text }) {
          scope.signal.throwIfAborted()
          return { content: [{ type: 'text', text }] }
        }
      }]
    }, import.meta.dirname)
    return server
  }
})
host.accept(Duplex.from({ readable: process.stdin, writable: process.stdout }))
~~~

`createHost(options: HostOptions)` returns a host for one running application. Create a new one after shutdown. [Implementation](../packages/server/src/host.ts) · [Session tests](../tests/server.test.mjs)

| Option | Contract |
| --- | --- |
| `limit` | Required. Supply a positive integer up to 2,147,483,647 or `false` for no persistent ceiling. One shared slot per stdio connection and stateful session, including setup. Per-request HTTP uses none. |
| `stdio` | Defaults to enabled. Set false for an HTTP-only application. |
| `requestLimit`, `streamLimit` | Independent host-wide caps on active calls (default 64) and subscription or GET streams (16). Set either to `false` to disable that ceiling while retaining its counter. Refuse excess requests before dispatch. HTTP cancellation POSTs still require upload capacity. |
| `maxBytes` | 1 MiB by default, up to 64 MiB. Counts HTTP body bytes or one stdio line excluding LF. Over-limit HTTP returns 413. Over-limit stdio closes the stream. |
| `stdioOutputBytes`, `stdioWriteMs` | Per stdio connection, at most 64 MiB queued by default, including the active frame and newline. Each write has 30,000 ms to finish. Both are positive integers up to 2,147,483,647. Overflow or a stuck write closes only this connection, even with no further input and idle expiry disabled. |
| `pendingLimit`, `pendingBytes` | At most 32 simultaneous HTTP uploads and four times `maxBytes` of unparsed HTTP input by default. Overflow returns 503. Parsed objects, outgoing data and backend memory require separate budgeting. |
| `create(scope)` | Required synchronous factory returning a fresh SDK v2 `McpServer`. The application controls tools, policy and backend ownership. |
| `handshakeMs`, `idleMs` | Opening and upload deadline (10,000 ms) and default established idle interval (300,000 ms). Positive integer milliseconds up to 2,147,483,647. |
| `stdioIdleMs`, `httpIdleMs` | Override the idle interval per transport. Set `stdioIdleMs: false` for quiet relays. Active calls defer idle expiry. Stream lifetime is separate from ordinary calls. |
| `onOpen(scope)`, `onClose(scope)` | Optional synchronous lifecycle hooks. Open indicates admission, which can precede initialization. Release is once per reservation. Also clean up failed setup. |
| `onError(phase)` | Optional synchronous diagnostic hook receiving `setup`, `transport` or `cleanup`. Keep hooks short and nonthrowing. |

The host releases request capacity once it hands a reply to the bounded output queue. That does not confirm delivery. Size the output budget for concurrent serialized replies. The SDK still allocates a frame before the host can measure it. Limit large content at its source and provide ranged reads when appropriate. HTTP response buffering remains independent.

**Cancellation and retry.** A stdio cancellation releases the matching call or subscription on that connection even when the SDK sends no final response. A refused request receives a busy error on stdio or HTTP 429/503 with a three-second retry hint. The hint applies only to that refused request. Session deletion bypasses request admission. A cancellation POST can receive 503 before parsing. Even HTTP 202 does not confirm that the operation stopped. Keep tracking dispatched work until it settles, particularly writes. Never automatically replay an uncertain operation.

`ClientScope` has a unique `id`, `transport` of `stdio` or `http`, the HTTP `path` or an empty string for stdio, and an `AbortSignal` named `signal`. Release aborts the signal. Track backend work separately until the outcome is known. No call is replayed. The factory receives a `ServerScope` with `lifetime` of `connection` or `request` and an additional `instanceSignal`. Dispose observers on that signal. A discovery probe may be replaced while the connection remains live. Use `signal` for connection-owned resources. Request IDs and request-lifetime scopes cannot identify returning clients. Open and close hooks apply to persistent reservations only.

| Member | Result and side effects |
| --- | --- |
| `host.accept(stream, factory?)` | Takes ownership of a Node `Duplex` carrying stdio frames. Returns a boolean. Refused streams are destroyed. An optional factory closure captures a validated binding for this stream before negotiation. |
| `await host.listenHttp({ token, port, paths, authorize })` | Binds once to `127.0.0.1` and returns the base URL without a path. HTTP stays disabled until called. Binding or invalid settings can reject. |
| `host.httpHandler({ port, ...options })` | Attach once instead of calling `listenHttp`. Pass the actual bound port of a caller-owned IPv4 loopback server. The returned Node request listener handles MCP only. The caller owns upgrades, other routes and shutdown. |
| `host.count`, `host.activeRequests`, `host.activeStreams` | Read-only persistent reservations, ordinary active requests and long-lived streams. |
| `host.notifications(path)` | Returns the SDK notifier for an active per-request handler, or undefined. Use `host.notifications('/mcp')?.toolsChanged()` to inform that route’s subscribed clients. Reacquire after invalidation. |
| `host.invalidate()` | Reject pending HTTP initialization across the change and abort current scopes, for example after an account change. The host can accept fresh connections. |
| `await host.close()` | Stop admission, close listeners and wait up to three seconds for pending transport cleanup. Handle rejection in the application. |

`HttpOptions.token` is required. Generate a private, unpredictable bearer value such as `randomBytes(32).toString('hex')` from `node:crypto`. Use 32–256 ASCII characters. Hex, Base64, Base64url and `._~` are accepted, including up to two trailing padding characters. Keep it out of process arguments and logs. Optional `port` defaults to zero for automatic allocation. Optional `paths` defaults to `['/mcp']`. Supply literal paths starting with a slash, using letters, digits, slashes, hyphens and underscores. Optional synchronous `authorize(path)` must return a boolean and can run more than once per request. Recheck permission before executing privileged operations.

HTTP stays off until you call a listener method. Set `legacy` to `'stateful'` (default), `'stateless'` or `false`. Set `modern: true` to enable 2026-07-28 per-request HTTP. Existing callers retain the session-only default. Do not disable both in a listener. Authenticate every exchange. The exact numeric host and port are required. With `localhost: true` the same port on localhost is also accepted. A supplied Origin must match an allowed loopback authority. Use `capacityStatus: 503` to override the default 429 response for full admission pools.

~~~js
// Standalone mixed endpoint for a host created above. Keep token private.
const base = await host.listenHttp({ token, legacy: 'stateful', modern: true })
~~~

~~~js
// Alternative for an application-owned listener already bound to 127.0.0.1.
const route = host.httpHandler({
  port: listener.address().port, token, legacy: 'stateless', modern: true,
  paths: ['/mcp', '/mcp/east']
})
listener.on('request', route)
~~~

See [Tabula’s listener](../apps/tabula/listener.mjs) and [transport tests](../tests/mixed.test.mjs). For strict persistent-client exclusion, disable modern HTTP and require legacy sessions. Use `await host.close()` before detaching an embedded handler. The caller still owns the listener.

### Server ownership

`await claimServerLock(absoluteFile)` uses Node’s built-in SQLite in a trusted private directory. The server requires `^22.13.0 || >=23.4.0` for [SQLite without an experimental flag](https://nodejs.org/api/sqlite.html). CI covers the minimum and current 22.x and 24.x versions. Undefined indicates contention. Other failures throw. Retain the returned object through server exit or use `try/finally` around a protected writer and call `lock.close()`. Never replace the file. The app controls which writers cooperate and how it verifies stale endpoints.

## checkCatalog and registerCatalog

`checkCatalog(catalog: Catalog, root?: string): string[]` validates the manifest and returns sorted unique guide filenames for packaging. Supply an explicit absolute asset directory for file-backed guides. Omit it for tools and embedded guides. Validation checks names, references, URI syntax and presence of nonempty local files. Invalid definitions throw. It checks file metadata without reading the Markdown body.

Wrap a tool in `defineTool({ name, description, inputSchema, run })` to infer Zod output after defaults and transforms. See the [strict TypeScript example](../tests/types.mts).

`registerCatalog(server, catalog, root): () => void` validates and registers on an existing SDK server. Save the returned refresh function and call it when the application's permissions change. It toggles existing registrations. The helpers check availability again at dispatch. A privileged application handler must also check immediately before mutation.

| Catalog property | Expected value |
| --- | --- |
| `tools` | Required array of `Tool` objects. Supply `name`, `description`, a Zod object `inputSchema` and `run(input, context)` returning an SDK tool result or promise. Optional `outputSchema`, `annotations`, `available()` and `guides` containing guide names. |
| `guides` and `guideTool` | Optional `Guide` array. Each supplies `name`, `description`, optional loading criteria in `when`, resource `uri` and exactly one of a flat `.md` filename in `file` or a synchronous `read()` returning Markdown. The application validates embedded assets. Optional `available()` gates retrieval. When guides exist supply the tool's public name in `guideTool`. Clients pass `{ name }` to it or read the resource URI. |
| `reservedTools` and `reservedUris` | Optional string arrays for names and URIs registered directly with the SDK. Include extensions here for collision detection. |

See [Tabula](../apps/tabula/model.mjs) for permission changes and [Lucerna](../apps/lucerna/model.mjs) for direct viewer registration. The application owns the original SDK server and its instructions, optional prompts and extensions.

**Custom guide contracts.** Give a guide an optional unique `id` for lookup, leaving `name` as its resource name and the reference in `Tool.guides`. IDs default to names. Omit `when` for a verbatim resource description. With `guideContract` and no `when`, `description: ''` is preserved, including for embedded guides without front matter. Whitespace-only values, empty shorthand descriptions and empty tool descriptions still fail validation. The default tool accepts the ID in `{ name }`. For other contracts set both `guideTool` and `guideContract` as in [Tabula](../apps/tabula/model.mjs).

~~~ts
guideTool: 'get_skill',
guideContract: (ids, read) => defineTool({
  name: 'get_skill', description: 'Read a listed guide.',
  inputSchema: z.strictObject({ skill: z.enum(ids) }),
  annotations: { readOnlyHint: true },
  outputSchema: z.strictObject({ skill: z.string() }),
  run: ({ skill }) => ({
    content: [{ type: 'text', text: read(skill) }],
    structuredContent: { skill }
  })
})
~~~

Return a tool with the declared name. Keep its output contract stable. The factory receives the visible IDs in manifest order, possibly empty, and a synchronous reader that rechecks access. Only call it inside the handler. Call the returned refresh function for every live instance on relevant changes. A changed ID list rebuilds the input schema. With no visible IDs the custom tool is disabled. For prebuilt bundles the app still owns selection, packaging and fingerprints.

**Output validation.** With the pinned SDK, use `z.strictObject({})` for tools accepting no arguments. A validating client can reject extra fields in the JSON Schema generated from `z.object`. For deliberate extensions use `z.looseObject({ item: z.looseObject({ id: z.string() }) })` at every extensible level. Strict schemas can instead yield an SDK error result after execution. An error result need not contain valid success data. A schema failure after dispatch leaves a write uncertain. Reconcile it before retrying. See the [validating-client tests](../tests/mixed.test.mjs).

## Automatic client configuration

Install the separate runtime archive `artificium-clients-0.2.0-rc.1.tgz` only in apps that edit settings. Include both parser licenses. Use these synchronous operations in a short-lived helper or worker outside MCP request dispatch. The app owns consent, the trusted paths, command, allowed transports and recovery directory. Never expose a settings writer as an MCP tool.

~~~ts
import { inspectClient, applyClient, type Setup } from 'artificium-clients'

const setup: Setup = {
  client: 'codex', home, name: 'example',
  connection: { transport: 'stdio', command: installedNode, args: [relay] }
}
const review = inspectClient(setup)
// Show review.file, review.state, scope, name and proposed launch details.
if (review.state === 'missing' && await userApproved(review)) {
  const result = applyClient(setup, review.revision, 'configure', recoveryDirectory)
  // Retain result.backup privately when present.
}
~~~

`clientFile(target)` resolves the file without touching disk. Supply absolute trusted directories explicitly. The macOS targets are `{ client: 'codex', home, codexHome? }` for the selected Codex home or `home/.codex/config.toml`, `{ client: 'claude-desktop', home }` for `home/Library/Application Support/Claude/claude_desktop_config.json`, and `{ client: 'claude-code', project }` for an existing trusted project's `.mcp.json`. Pass the intended absolute `CODEX_HOME` override as `codexHome` when set. The package never infers it from the helper environment. Use letters, digits, hyphens and underscores for registration keys and avoid prototype names.

**Exact matching matters.** Use the same executable path spelling for copy and apply. Foundation and Node can return canonically equivalent Unicode with different bytes. Validate the reviewed path against the expected bundled executable, including file identity, before retaining the reviewed spelling. Never normalize unrelated user entries or remove a near match. Match Swift's omitted empty Codex arguments by omitting `args` and its explicit JSON arrays with `args: []`.

An absent JSON file can be created. A pre-existing zero-byte or whitespace-only JSON file fails inspection. Ask the user to inspect and privately back it up. If intentionally empty, initialize it manually with `{}` and check again. Preserve malformed files for recovery. Empty TOML is valid.

Stdio requires an absolute command and preserves omitted versus empty arguments. Claude Code rejects literal environment substitutions. Only offer HTTP for Codex and Claude Code with a reachable authenticated listener and independent token delivery. Use `{ transport: 'http', port: 8123, path: '/mcp', bearerTokenEnvVar: 'EXAMPLE_MCP_TOKEN' }`. The package constructs the loopback URL and writes only a variable reference. Never put a token in arguments, URLs or variable names.

`inspectClient(setup)` returns only `{ file, state, revision }`. Reuse that opaque revision with the same setup for one approved action. The result is a new review and, for changed existing files, a private `backup` path.

| State | Allowed action |
| --- | --- |
| `missing` | `configure` creates the entry. `remove` is a no-op. |
| `configured` | `remove` deletes this exact entry. `configure` is a no-op. |
| `different` | Preserve user edits by default. Only `replace` with separate explicit consent may change the entry. To remove a different entry, review it manually. |

Use a private application recovery directory outside the project and client settings. Backups contain the entire original file and may include other clients' secrets. Protect, retain and dispose of them like credentials. Writes require a trusted tree, a regular singly linked owned file if present, and UTF-8 settings up to 4 MiB. The editor checks the parsed result, stages a private file, rechecks the snapshot, publishes and verifies. A sibling `.artificium-lock` directory excludes cooperating writers. External programs can still race the final rename. After a failure inspect again, compare privately and reconcile individual entries. Never restore a whole backup over later edits. Clear a leftover lock only after confirming no writer is active. Use manual setup for linked, unsafe, unsupported or ambiguous files. Windows writes are disabled. Linux exercises POSIX mechanics only. See [the disposable helper](../apps/support/setup.mjs).

## ArtificiumDesktop

Import `ArtificiumDesktop` from the [Swift package](../Package.swift) on macOS. The examples consume the build-only `artificium-desktop` [source archive](developer-guide.md#adopt-swiftpm-from-make) through a SwiftPM path dependency. Keep the following objects alive for their intended ownership periods. See the [native shell](../apps/support/ExampleShell.swift) and [tests](../tests/ArtificiumDesktopTests/DesktopTests.swift).

~~~swift
import ArtificiumDesktop
import Foundation

let entry = try ServerRegistration(command: node.path, args: [relay.path])
let settings = try entry.json(named: "Example")
~~~

- `ServerRegistration(command:args:)` takes an absolute executable path and a separate array of arguments. It rejects relative commands and embedded NULs. Read `command` and `args` or call `json(named:)` with a nonempty key for a UTF-8 JSON object as `Data`. The caller chooses where to copy or save it. Use `clientJSON(named:)` for a complete `mcpServers` object or `toml(named:omitEmptyArgs:)` for a copyable section. Empty arguments are omitted from TOML by default.
- Use `try entry.claudeCodeProjectJSON(named: "example")` for a [Claude Code project file](https://code.claude.com/docs/en/mcp#project-scope). It includes an explicit stdio type and rejects environment substitutions in literal commands and arguments. Use letters, digits, hyphens or underscores for Claude Code server names.
- For opt-in local HTTP, construct `let http = try LoopbackRegistration(port: 8123, path: "/mcp", bearerTokenEnvVar: "EXAMPLE_MCP_TOKEN")`. Supply the actual listener port and an allowed route. The default path is `/mcp`. Use `try http.toml(named: "example")` for Codex or `try http.claudeCodeProjectJSON(named: "example")` for Claude Code. The URL always uses IPv4 loopback. The variable name must be a portable environment identifier. These methods only return snippets. They never read, export or store tokens, write settings or enable a listener.
- `try ProfileLock(directory: url)` creates or opens a private, owner-only directory under a trusted parent. It rejects symlinks, insecure modes and competing owners. Retain the lock throughout supervision. Deallocation closes the descriptor. Contention throws `ProfileLock.Failure.occupied`.
- `try ApplicationInstance(file:namespace:reopen:)` claims a stable private lock file on the main actor. Keep the owner alive. A competing launch requests reopening and returns nil. Other failures throw.
- `ServerSupervisor()` is main-actor isolated. Observe `state`, optional `pid` and assign `onChange` before starting. States are `stopped`, `starting`, `ready`, `stopping`, `failing` and `failed`. A failed launch transitions to `failed`.
- `start(executable:arguments:directory:environment:ready:startup:timeout:standardError:)` accepts executable and directory URLs, separate arguments and a restricted environment. Optional `startup` bytes go to private stdin before the starting callback. Supply a 1–4096 byte `ready` marker or report a verified status using `reportReady(generation:)`. Default deadline is 12 seconds. A second start while owned has no effect. Child stderr is inherited by default. Pass `standardError: .nullDevice` to discard it or an application-controlled file handle for redacted diagnostics. Keep child diagnostics separate from status messages and drain any pipe.
- `onOutput` receives the launch UUID and arbitrary stdout chunks after any marker. Decode framing in the application. `send(_:generation:)` returns false for stale generations, empty writes or more than 64 KiB queued. A true return indicates admission. Inspect `failure` for configuration, launch, readiness, timeout, pipe or exit information. [Example shell](../apps/support/ExampleShell.swift).
- `ServerSupervisor()` uses `.escalating`. Its `stop()` closes stdin after pending writes, requests termination after three seconds and forces exit after five if the same child still runs. Wait for a terminal state before restarting. The application owns consent, preference persistence, visible controls and restart policy.

### Cooperative shutdown and external stops

These two options work independently. Use the default supervisor for workers that require bounded termination. For an app that must let outstanding work finish, construct the supervisor on the main actor as follows.

~~~swift
let owner = ServerSupervisor(shutdown: .cooperative(deadline: 4))
owner.onShutdownDelay = { generation in
    showStillStopping(generation)
}
owner.confirmsExternalStop = { generation, pid in
    consumeVerifiedStopReceipt(generation, pid)
}
~~~

The application supplies both functions. Keep the supervisor alive and install callbacks before launch. Avoid strong reference cycles.

- **Cooperative shutdown** sends EOF without signals, including after a readiness, timeout or control failure. A positive finite deadline reports a still-running child once through `onShutdownDelay`. The state remains `stopping` or `failing`. Restart, new writes and duplicate stop requests remain blocked until exit. A nonzero exit or signal during a cooperative stop reports failure. A stuck child may require manual intervention. Keep the UI responsive and ownership intact.
- **External shutdown** consults `confirmsExternalStop` synchronously only when a ready child exits normally with code zero without a local stop. Return true for an independently verified, authorized stop of that exact launch. Otherwise the default is `failed` with `.exited(0)`. A startup exit, signal, nonzero code or prior failure cannot be cleared through this hook. The app owns the evidence, such as a one-use acknowledgement tied to the generation, process and verified app instance. An unverified PID, a stale file or the exit code alone is insufficient. Make evidence available before exit. The final stdout callback may arrive too late.
- **Recovery** requires checking the actual result of any operation in progress. Neither a clean exit nor a deadline proves a write was committed. Never automatically replay a write. To roll back, restore the prior supervisor wiring and its matching build dependency together.

## ArtificiumUI

An optional SwiftPM product in the same [build-only archive](developer-guide.md#opt-in-to-swiftui). It has no dependency on the server or desktop product. These SwiftUI views present supplied values. App callbacks and bindings own effects and persistent state. The trial uses English field labels. See the [family experiment](family-ui.md).

~~~swift
import SwiftUI
import ArtificiumUI

struct Review: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            CompanionHeader(title: "Library", subtitle: "Local documents",
                icon: Image(systemName: "book"), style: .compact)
            CompanionStatusRow(title: "Server", value: "Stopped", tone: .neutral)
            ClientReviewSummary(client: "Editor", scope: "Project", transport: "stdio",
                destination: "Draft/.mcp.json", change: "Add Library",
                risk: "This project may be shared.")
        }
        .padding()
    }
}
~~~

- `CompanionHeader(title: String, subtitle: String? = nil, icon: Image, style: CompanionHeaderStyle = .prominent)` uses a decorative image and a serif heading. Select `.compact` for a sidebar. The host supplies contrast, margins and background.
- `CompanionStatusRow(title: String, value: String, tone: StatusTone, detail: String? = nil)` combines the text for accessibility. Pick `.neutral`, `.working`, `.ready`, `.warning` or `.error` for a redundant static symbol. State the condition in words. The value stacks below its label when space runs out. Put recovery controls beside the row, outside its accessibility group.
- `ClientReviewSummary(client: String, scope: String, transport: String, destination: String, change: String, risk: String? = nil)` presents selectable, wrapping text. Omit risk when none applies. Show the reviewed registration and any required confirmations separately. Never pass credentials or raw settings. Only the app can authorize or execute [a reviewed change](#automatic-client-configuration).

### Shared panels

The panel views accept app-owned bindings, content and actions. Use them individually. Keep state changes on the main actor. A change in selection chooses the client to inspect. The app still owns every read, review and write. This example assumes both clients have a missing entry. The callback opens a review of the selected target.

~~~swift
import SwiftUI
import ArtificiumUI

struct Setup: View {
    @State private var client = "Editor"
    @State private var theme = "system"
    let copy: (String) -> Bool
    let review: (String) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            CompanionAppearanceRow(selection: $theme, system: "system", light: "light", dark: "dark")
            Divider()
            CompanionClientPanel(selection: $client, clients: ["Editor", "Reader"], label: { $0 },
                busy: false, hint: nil, warning: "Only connect trusted clients.",
                scope: "Current user · library · stdio", question: "List local documents.",
                file: client + "/settings.json", instructions: "Keep existing entries.",
                snippet: #"{"mcpServers":{"library":{"command":"/Example/Library"}}}"#, copy: copy) {
                    Button("Configure Automatically…") { review(client) }
                }
        }.padding()
    }
}
~~~

- `CompanionClientPanel(selection: Binding<Client>, clients: [Client], label: @escaping (Client) -> String, busy: Bool, hint: String?, warning: String, scope: String, question: String, file: String, instructions: String, snippet: String?, copy: @escaping (String) -> Bool, @ViewBuilder configuration: () -> Configuration)` takes distinct hashable client values, including the selection. The configuration view supplies status, refresh and review actions. Use [action titles that match the inspected state](family-ui.md#fourth-trial--automatic-setup-and-about). Disable these controls while busy. The picker disables itself. Refresh for the selected scope, discard late results for a different target and check the revision again on approval.
- Generate the file description and snippet for the displayed target. Pass only the proposed non-secret entry. Never display the contents of an existing config file. For an unsafe path, pass `nil` for the snippet and explain recovery in the configuration view. The callback receives the displayed question, file or snippet only on a copy action. Return false on failure. The user can still select the text. Put this panel inside a scrollable region so expanded manual instructions and long paths remain reachable.
- `CompanionSettingLabel(_ title: String, _ tip: String)` provides a visible name and a focusable explanation. Keep a meaningful accessible name on the actual control. `CompanionAppearanceRow(selection: Binding<Choice>, system: Choice, light: Choice, dark: Choice)` maps three distinct hashable values to System Default, Light and Dark. Apply and persist the choice in the app. Allow at least 290 points of content width for the buttons.
- `CompanionAboutPanel(version: String, build: String, copyright: String, showLicense: (() -> Void)?, @ViewBuilder header: () -> Header, @ViewBuilder details: () -> Details)` sizes to its content at 440 points wide. Supply the product header, concise details and a callback that presents the bundled MIT text. Omit the action for a different license and provide applicable notices separately. The caller owns the window and any sheet.
- `CompanionLicenseSheet(title: String, text: String?, unavailable: String, done: @escaping () -> Void)` shows a selectable, scrollable MIT notice in a 500 by 460 point sheet. Keep the product title and Done button outside the scroll area. Pass the bundled text unchanged. For a standard MIT License heading followed by a credit block, the sheet preserves the lines of both and joins hard wraps within each subsequent paragraph. Other headings retain their original formatting. Empty or unreadable content shows the supplied recovery message. Done and Escape call the same closure.

The app loads its own file and presents the sheet. A multi-license document or one with significant line breaks in the terms needs a different viewer.

~~~swift
import SwiftUI
import ArtificiumUI

struct LicenseExample: View {
    let notice: String?
    @State private var showing = false

    var body: some View {
        Button("View MIT License") { showing = true }
            .sheet(isPresented: $showing) {
                CompanionLicenseSheet(title: "Library License", text: notice,
                                      unavailable: "Couldn’t read the license. Reinstall Library.") {
                    showing = false
                }
            }
    }
}
~~~
