# Artificium API guide

**Provisional macOS draft 0.1.0** · [Setup](developer-guide.md#run-the-pilot) · [Troubleshooting](developer-guide.md#troubleshooting) · [Package manifest](../packages/build/package.json)

| Package | Named export | Use it to |
| --- | --- | --- |
| `artificium-build` | [`stageNode(options)`](#stagenode) | Prepare a verified Node executable and its license for a macOS bundle. |
| `artificium-server` | [`createHost(options)`](#createhost) | Accept stdio and optional authenticated stateful HTTP with one client limit. |
| `artificium-server` | [`checkCatalog` and `registerCatalog`](#checkcatalog-and-registercatalog) | Validate app-owned definitions, publish tools and guides, refresh availability. |
| `ArtificiumDesktop` | [`ProfileLock`, `ServerRegistration`, `ServerSupervisor`](#artificiumdesktop) | Own a macOS profile, generate client settings and supervise a server. |

This is the public draft API at this revision. Import from the package root. The apps, test drivers and build scripts are examples and tooling. The synthetic MCP tools `list_documents` and `list_notes` belong to the apps. Interfaces can change after [real-app trials](roadmap.md#delivery-gates).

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
package="$PWD/out/artificium-build-0.1.0.tgz"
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

Install the local `out/artificium-server-0.1.0.tgz` from [the packed build](developer-guide.md#run-the-pilot) alongside the [exact SDK and Zod peers](../packages/server/package.json). The package ships JavaScript and TypeScript declarations. Import named functions directly. See [Tabula's dependency lock](../apps/tabula/package-lock.json) and [headless entry point](../apps/tabula/headless.mjs).

This complete example runs under Node 22 or 24 as an ESM file in the workspace after `npm run build`. Connect to it as a stdio subprocess. Only MCP messages belong on stdout.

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
| `limit` | Required positive safe integer. Every stdio connection and each initialized HTTP session occupies one slot. Setup reserves a slot immediately. |
| `create(scope)` | Required synchronous factory returning a fresh SDK v2 `McpServer`. The application controls tools, policy and backend ownership. |
| `handshakeMs`, `idleMs` | Optional positive integer milliseconds up to 2,147,483,647. Defaults are 10,000 and 300,000. Choose an idle window appropriate for your client. An idle stdio relay can disconnect too. |
| `onOpen(scope)`, `onClose(scope)` | Optional synchronous lifecycle hooks. Open indicates admission, which can precede initialization. Release is once per reservation. Also clean up failed setup. |
| `onError(phase)` | Optional synchronous diagnostic hook receiving `setup`, `transport` or `cleanup`. Keep hooks short and nonthrowing. |

`ClientScope` has a unique `id`, `transport` of `stdio` or `http`, the HTTP `path` or an empty string for stdio, and an `AbortSignal` named `signal`. Release aborts the signal. Track backend work separately until the outcome is known. No call is replayed.

| Member | Result and side effects |
| --- | --- |
| `host.accept(stream)` | Takes ownership of a Node `Duplex` carrying stdio frames. Returns a boolean. Refused streams are destroyed. A successful return precedes negotiation. |
| `await host.listenHttp({ token, port, paths, authorize })` | Binds once to `127.0.0.1` and returns the base URL without a path. HTTP stays disabled until called. Binding or invalid settings can reject. |
| `host.count` | Read-only number of reservations across both transports, independent of operation count. |
| `host.invalidate()` | Abort current scopes, for example after an account change. The host can accept fresh connections. |
| `await host.close()` | Stop admission, close listeners and wait up to three seconds for pending transport cleanup. Handle rejection in the application. |

`HttpOptions.token` is required. Generate a private, unpredictable bearer value such as `randomBytes(32).toString('hex')` from `node:crypto`. Use 32–256 letters, digits or `._~-`. Keep it out of process arguments and logs. Optional `port` defaults to zero for automatic allocation. Optional `paths` defaults to `['/mcp']`. Supply literal paths starting with a slash, using letters, digits, slashes, hyphens and underscores. Optional synchronous `authorize(path)` must return a boolean and can run more than once per request. Recheck permission before executing privileged operations.

The listener enforces the exact loopback host and port, same-origin when supplied, a 1 MiB body limit, authentication on every request and route-bound 2025-11-25 sessions. See [client guidance](developer-guide.md#choose-a-client-connection) and [the app wiring](../apps/support/server.mjs).

## checkCatalog and registerCatalog

`checkCatalog(catalog: Catalog, root: string): string[]` validates the manifest and returns sorted unique guide filenames for packaging. Supply an explicit absolute asset directory. Validation checks names, references, URI syntax and presence of nonempty local files. Invalid definitions throw. It checks file metadata without reading the Markdown body.

`registerCatalog(server, catalog, root): () => void` validates and registers on an existing SDK server. Save the returned refresh function and call it when the application's permissions change. It toggles existing registrations. The helpers check availability again at dispatch. A privileged application handler must also check immediately before mutation.

| Catalog property | Expected value |
| --- | --- |
| `tools` | Required array of `Tool` objects. Supply `name`, `description`, a Zod object `inputSchema` and `run(input, context)` returning an SDK tool result or promise. Optional `outputSchema`, `annotations`, `available()` and `guides` containing guide names. |
| `guides` and `guideTool` | Optional `Guide` array. Each supplies `name`, `description`, loading criteria in `when`, resource `uri` and a simple `.md` filename in `file`. Optional `available()` gates retrieval. When guides exist supply the tool's public name in `guideTool`. Clients pass `{ name }` to it or read the resource URI. |
| `reservedTools` and `reservedUris` | Optional string arrays for names and URIs registered directly with the SDK. Include extensions here for collision detection. |

See [Tabula](../apps/tabula/model.mjs) for permission changes and [Lucerna](../apps/lucerna/model.mjs) for direct viewer registration. The application owns the original SDK server and its instructions, optional prompts and extensions.

## ArtificiumDesktop

Import `ArtificiumDesktop` from the [Swift package](../Package.swift) on macOS. The examples resolve a temporary local tag as part of `npm run build:apps`. There is no public release tag. Keep the following objects alive for their intended ownership periods. See the [native shell](../apps/support/ExampleShell.swift) and [tests](../tests/ArtificiumDesktopTests/DesktopTests.swift).

~~~swift
import ArtificiumDesktop
import Foundation

let entry = try ServerRegistration(command: node.path, args: [relay.path])
let settings = try entry.json(named: "Example")
~~~

- `ServerRegistration(command:args:)` takes an absolute executable path and a separate array of arguments. It rejects relative commands and embedded NULs. Read `command` and `args` or call `json(named:)` with a nonempty key for a UTF-8 JSON object as `Data`. The caller chooses where to copy or save it.
- `try ProfileLock(directory: url)` creates or opens a private, owner-only directory under a trusted parent. It rejects symlinks, insecure modes and competing owners. Retain the lock throughout supervision. Deallocation closes the descriptor.
- `ServerSupervisor()` is main-actor isolated. Observe `state`, optional `pid` and assign `onChange` before starting. States are `stopped`, `starting`, `ready`, `stopping`, `failing` and `failed`. A failed launch transitions to `failed`.
- `start(executable:arguments:directory:environment:ready:timeout:)` takes two file URLs for executable and working directory, argument strings, an explicit environment dictionary, a 1–4096 byte `Data` readiness marker and an optional deadline in seconds (default 12). The child must emit the exact marker first, reserve stdout for this startup signal and exit on stdin EOF. Starting while owned has no effect.
- `stop()` requests exit through stdin EOF, sends termination after three seconds and escalates after five if the same child still runs. Wait for a terminal state before restarting. The application owns consent, preference persistence, visible controls and restart policy.
