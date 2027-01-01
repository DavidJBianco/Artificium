# Artificium architecture for review

[Inventory](inventory.md) · [Plan and open decisions](roadmap.md) · [Testing](testing.md)

**Status — provisional macOS draft.** The [PRD](PRD.md) and [first pilot decision](adr/0001-runtime-staging.md) establish the requirements, reference applications, focused packages, unified versioning and distribution channel. [Decision 4](adr/0002-sdk.md) sets the SDK baseline and [Decision 6](adr/0005-swiftpm.md) sets the macOS package boundary. [Mixed MCP](adr/0009-mixed-mcp.md), [admission](adr/0010-admission.md) and [ownership](adr/0011-ownership.md) guide this draft. See [transport selection](adr/0012-transport-selection.md), [lock compatibility](adr/0013-lock-compatibility.md) and [maintenance criteria](adr/0014-maintenance.md). See the [API guide](api-guide.md) for the implemented build, SDK and Swift interfaces. Both [local consumer trials](roadmap.md#4-verify-two-independent-adoptions) passed using all four packages. The API remains provisional.

## What gets installed

Each product builds and ships its own copy of the dependencies it selects. The desktop app owns the local server. An AI client starts that product's registered stdio command or connects to its explicitly enabled HTTP endpoint. Stopping one app cannot require cooperation from the other. There is no shared daemon, installer prerequisite, global skill folder or inter-app version handshake.

~~~text
Build machine
  product lock + reviewed archive -> staging helper -> product assembly and signing
  application definitions        -> validation     -> product resources and registrations

One installed product
  native views -> app model -> supervisor -> owned server
                                   |             |
                        private control          +-- official SDK + app definitions
                                                 +-- client lifetimes -> app handlers
  AI client -> registered stdio command --------> local transport
            -> optional authenticated HTTP -----> local transport
~~~

Repeat the whole installed boundary for the second product. Keep app identity, version, profile, preference domain, endpoint ownership, credentials, helper names and client keys distinct. Client configuration documents can contain both entries. A product owns only its selected entry. A second build of the *same* app follows that app's existing single-owner rules.

## Proposed repository layout

Use Node 24 for development and npm workspaces for local builds. Start with a root `package.json` and `package-lock.json`. Add directories as their contents become necessary.

| Path | Purpose |
| --- | --- |
| `packages/build/` | Initial build-only package for runtime staging. Test its packed interface on Node 22 and 24. |
| `packages/clients/` | Optional Node settings editor with JSON and TOML dependencies. No dependency on the host or UI. |
| `packages/server/` | TypeScript host and catalog with SDK v2 peers. |
| `Sources/ArtificiumDesktop/` | SwiftPM behavior library with no AppKit or SwiftUI dependency. |
| `apps/lucerna/` and `apps/tabula/` | Independent reference apps. Each has its own SwiftPM manifest, startup choice, synthetic tool and installer. |
| `apps/support/` | AppKit shell source, private socket and stdio scripts copied into each isolated build. No shared service or installed library. |
| `tests/` | Synthetic staging fixtures and integration tests of installed apps. |
| `scripts/` and `.github/workflows/` | Reproducible local commands and CI entry points. |
| `docs/` | Requirements, inventory, decision records and verification plans. |

Keep the shipped runtime pin independent of the development Node version. Use workspace links only for development. Qualify each app outside the workspace with just its declared inputs and packed dependencies. The root `Package.swift` defines the library shipped in `artificium-desktop`. Avoid empty placeholder packages and extra build orchestration.

## Reference applications

Lucerna and Tabula are independent applications in the Artificium repository. Each builds against the packaged public API in isolation and produces a native installer. Give each its own app identifier, profile, endpoint, credentials, registration key and version pin. Neither app imports the other, framework internals or consumer code.

**Initial pilot.** Give each app a minimal native menu and window, an owned server using the official TypeScript MCP SDK v2, one synthetic read-only tool and a working stdio command. Lucerna waits for simulated consent and lists documents. Tabula starts automatically and lists local notes. Use different license destinations to exercise both packaging layouts. This is enough to test staging, startup, MCP and independent replacement before expanding the examples.

**Installed stdio path.** Each app registers its bundled Node executable and the path to its own small relay as separate command and argument values. The relay connects to that app’s private endpoint with a deadline and forwards MCP bytes to the already running server. If the server is stopped, return a clear error on stderr. Close the relay when either side disconnects. Keep the desktop shell responsible for launching and stopping the server. This choice applies to the reference apps only.

**Current draft.** Both apps opt into mixed loopback HTTP with sessions for older clients. Lucerna restricts private reading to persistent transports. Tabula embeds MCP beside a simulated workspace WebSocket and owns settings edits in a synthetic file. The [verification plan](testing.md#draft-coverage) distinguishes current checks from later qualification gates.

**Incremental coverage.** Every new example feature must exercise a named framework requirement and have a test. Add it when the corresponding work begins. Keep product-specific workflows in their respective consumers. The table describes target coverage. Exercise both protocol generations concurrently in each app. Prefer a client, child process or lock contender fixture unless a new installer exposes a distinct lifecycle that neither app can model.

| Concern | Lucerna — personal library | Tabula — collaborative workspace |
| --- | --- | --- |
| Desktop | Dashboard, first-launch explanation, simulated sign-in and credential store | Sidebar, auto-start, simulated pairing and connection status |
| Client resources | Lazy worker, isolated reading position and ordered work per client, independent idle timers | Multiple clients share one connection to a local workspace simulator |
| Supervision | Private startup data, ongoing events and commands, application ownership and reopen | Child-specific status polling, server and configuration writer exclusion |
| Transports | Stdio and a standalone loopback MCP listener with a padded Base64 bearer | Target-bound stdio and an app-owned loopback listener with a hexadecimal bearer, named routes and independent WebSocket upgrades |
| Cross-request state | Private continuation handles for the reader and viewer, invalidation on account change | Explicit workspace selection and authorization at dispatch, independent of client lifetime |
| Capabilities | Typed document listing, search and reading with structured results and an interactive MCP App viewer | Note listing, creation and updates, context-dependent discovery, embedded and file-backed Markdown skills and resources |
| Client setup | Copy registrations and exercise automatic setup with disposable profiles | Use the same editor in a separate profile with independent client keys |
| Failure cases | Locked substitute store, worker loss, expired scope and inaccessible viewer handles | Disconnection, context switch, partial completion and a committed write with a lost response |

Share synthetic data, simulators, local test clients and installer drivers. Keep them outside the framework dependency graph. A test driver can trigger a backend failure or observe a child exit. It must never supply the lifecycle, registration or connection behavior under test. As helpers become available, replace temporary app wiring through public interfaces. Keep the examples small enough to serve as developer examples.

## Dependency boundaries

| Responsibility | First useful form | Exclusions and dependencies |
| --- | --- | --- |
| Build tools | One small ESM build dependency usable from existing `.mjs` scripts. [ADR 0001](adr/0001-runtime-staging.md). | No SDK, UI, production import, download on install or bundled runtime in the package. |
| Server helpers | TypeScript functions for checking definitions, selecting metadata and accounting for client lifetimes. | No shell, native tooling or domain dependencies. Pass ordinary values and callbacks. An app can call the SDK directly in the same server. |
| SDK integration | Thin registration and transport helpers for [SDK v2 only](adr/0002-sdk.md). Apps retain direct SDK access. | Verify peer ranges and types before exposing them. No v1 adapter. Lucerna alone needs `@modelcontextprotocol/ext-apps` v2 among the reference apps. |
| macOS behavior | `ArtificiumDesktop` for proven common process supervision, lifecycle, status and configuration behavior. | Exercise it without SwiftUI. Keep event decoding, polling policy, sign-in and pairing with the apps. |
| Optional macOS views | Add `ArtificiumUI` only when there is a useful shared SwiftUI component. | Views may depend on `ArtificiumDesktop`. Desktop behavior and the server remain usable without shared views. |
| Verification | Synthetic packages, local clients and failure fixtures in Artificium. | Consumer-specific integration suites stay in their own repositories. |

**Accepted in 2A and 2B.** Keep the two development dependencies (`artificium-build` and `artificium-desktop`) separate from the runtime packages (`artificium-server` and `artificium-clients`). Assign every package in a framework release the same SemVer version. Consumers choose their subset and upgrade schedule independently. Portable checks require no Xcode. Both local trials used [SwiftPM](adr/0005-swiftpm.md) with the build-only source archive.

## Package distribution

[Installation](developer-guide.md#install-the-packages) uses four versioned tarballs with four SHA-256 sidecars. A published asset URL must keep identifying the same bytes so existing lockfiles and rollbacks keep working. Enable GitHub release immutability, verify the complete draft before publication and issue a new version for any later asset correction.

### JavaScript and TypeScript archives

**Accepted in 2C.** Distribute these packages as GitHub Release assets. Create one ready-to-use archive per JavaScript or TypeScript package with [npm pack](https://docs.npmjs.com/cli/v11/commands/npm-pack/). Test the actual archives locally with Lucerna and Tabula. Use the same verified bytes for local consumer development. Defer publication until the migrations are ready for release qualification. Include compiled output, required declarations, license and notices. Require no install scripts. After separate approval, attach the verified archives and checksums to one [immutable GitHub Release](https://docs.github.com/en/code-security/concepts/supply-chain-security/immutable-releases). Keep the generated repository source archives out of the dependency path.

Consumers use [npm's tarball URL support](https://docs.npmjs.com/cli/v11/commands/npm-install/) to pin the exact public release asset. Put build tools in `devDependencies`. Review the URL and [lockfile integrity](https://docs.npmjs.com/cli/v11/configuring-npm/package-lock-json/) together and verify a clean install. To upgrade, change the versioned URL and refresh the lock. To roll back, restore both files alongside any related integration changes.

This avoids maintaining a registry namespace for two primary consumers. It requires explicit URL updates and continued availability of historical assets. Defer npm registry publication until there is evidence of a need, such as recurring dependency resolution problems or demand from external developers. Keep initial packages independent. Before adding a dependency between Artificium packages, prove clean installation of the complete graph from packed inputs and verify the release URLs before adoption. A registry name and version alone cannot resolve an unpublished sibling.

### Swift source

[Decision 6](adr/0005-swiftpm.md) selects one source package with a root `Package.swift` in this repository. Expose separately selectable library products backed by separate targets. Under [amended Decision 6B](adr/0015-swift-source-archive.md), consumers pin the build-only `artificium-desktop` archive through npm and compile the selected SwiftPM product from the installed directory. The [roadmap](roadmap.md#switch-swiftpm-to-direct-git-resolution) covers migration to direct Git resolution with a stable toolchain.

Use SwiftPM in Lucerna and Tabula first. When shared behavior is ready, exercise the public product from a clean consumer fixture and verify the [Swift package checks](testing.md#swift-package-checks). Each application keeps its native entry point, resources, bundle assembly and signing. Mysterium can receive worker events and Concordium can poll the CLI while sharing child ownership and cleanup. SwiftPM adoption leaves the toolkit choice for Windows and Linux open.

## SDK boundary

Use v2 directly in the reference apps before extracting shared registration code. Keep SDK-specific types confined to registration and transport integration. Packaging, lifecycle and admission accounting, credential providers, client configuration and catalog checks take ordinary values and callbacks. Installing build tools must never pull in the SDK or viewer dependencies.

**[Protocol revisions](adr/0009-mixed-mcp.md).** Use SDK v2 for both generations. Classify each HTTP request through the SDK. For stdio count the connection once even when discovery followed by initialization constructs another server instance. Dispose each superseded instance and its observers independently of the connection. Preserve the validated app binding across the entire stream, including concurrent openings in reverse order.

Keep protocol revision changes independent of SDK upgrades. Concordium must preserve working clients on default and named routes. Mysterium can migrate its SDK and viewer together independently of Concordium. Require [consumer compatibility evidence](adr/0002-sdk.md#evidence-before-adoption) before using shared MCP helpers.

## Trace one capability

1. **Define once in the application.** A tool definition supplies a stable public name, description, input validator, optional output schema, annotations, handler and any related resources. A resource supplies its public URI, MIME type, description and source or reader. A skill supplies an ID, summary, loading criteria and Markdown source. The app chooses which tool, resource, prompt or instruction refers to it. Use the app's actual schema object for registration and validation. Do not maintain a second schema language.
2. **Check before packaging.** Validate unique names and aliases within each public namespace, unique resource URIs, complete references, content types, nonempty guides and safe paths under an explicit resource root. Produce a deterministic list of shipped files or embedded content. Check it against the assembled payload. Preserve application-defined URI spelling and content bytes. Dynamic resources may supply readers without corresponding files.
3. **Register through the SDK.** Give the app access to its original server and handlers. Project the checked definitions into registrations and brief discovery text. Apps may register interactive viewers, optional prompts or advanced SDK features directly. Keep those names in collision checks. Do not add mandatory tools or inject instructions into existing clients.
4. **Discover in context.** The app supplies current scope, client capabilities and availability. Use the same selection for lists, descriptions and applicable retrieval routes. Re-evaluate on context changes, refresh persistent registrations where supported and handle cached clients. Separate readability of a guide from eligibility to execute the procedure. Send full bodies only on explicit reads. Equivalent routes read the same source.
5. **Execute in context.** Validate input before expensive work. Check current permissions, target and session again at dispatch and at the privileged boundary. Reject stale calls even if previously advertised. Preserve text, structured results, images, private metadata, tool errors, protocol errors and cancellation semantics. A client annotation cannot confer authority.

**Standalone proof.** Run Tabula's server without the desktop shell using only public packages, its official SDK and synthetic notes. A typed `list_notes` call needs no guide. A request about reviewing edits can retrieve the same Markdown via tool and resource. Switch the simulated workspace to read-only and reject a cached update. This satisfies the standalone example requirement without maintaining a third application.

## Connections and operations

**[Admission](adr/0010-admission.md).** Use one persistent limit for stdio connections and stateful HTTP sessions. A second session uses a second slot. Independently bound concurrent requests across all transports. At persistent capacity, existing clients may overlap calls and stateless requests may proceed within the request budget. Require persistent transports when admission must exclude any second connection. Keep control operations available at capacity.

**HTTP lifetime.** Use one guarded handler for the built-in listener and for mounting on an application-owned loopback listener. Route session-based requests to a session-capable SDK transport bound to the original path. Require a fresh session after restart. Route modern requests and explicitly stateless legacy requests to the per-request SDK handler. Use one legacy policy per listener. Never route a stale session or malformed request through another handler as recovery. Authenticate every exchange. Share tool definitions and expose whether a scope lasts for a request or a connection. Application-defined handles can carry state between requests only where the application can enforce the required access and isolation.

**Lifecycle.** The transport calls a narrow admission function with a limit, transport kind and current generation. Reserve before async setup, return an opaque ID and a once-only release action, and notify the app on open and close. If setup fails, release the reservation. Invalidate old generations on stop or account change. Prevent a delayed initialization from attaching to a new generation. Separate handshake deadlines, optional established stdio expiry, HTTP idle expiry and bounded cleanup. Protect overlapping active requests from idle expiry. Reject excess clients without acquiring a backend resource. Reserve control capacity for status and stop.

**Independent counts.** Report persistent slots and active requests separately. Applications track backend resources and outstanding operations independently. Closing a client releases its transport slot. It need not end its outstanding work. Track work until completion or a bounded shutdown decision. Applications own backend concurrency limits, deadlines, queues, resource sharing and cancellation after dispatch. Never replay operations on reconnect. Keep a lost write response uncertain and let the app provide inspection or reconciliation.

| Consumer | On attachment | On disconnect or change |
| --- | --- | --- |
| Mysterium | Isolate browser and viewer state. Allocate the browser lazily. Require a proven private binding for access across requests. | Retire idle workers independently. Invalidate active clients, handles and pending initialization on account change. |
| Concordium | Retain stdio identity. Preserve per-request HTTP for both generations. Bind named routes and resolve the default target at dispatch. Recheck current GM or offline access before acting. | Remove observers independently. Other clients retain their tab. Track pending operations separately. Reject stale context on reconnect or switch. |

**Transport perimeter.** SDK code owns protocol negotiation, framing and delivery. Keep stdio stdout clean. Use separate private control channels, bounded input and redacted stderr. Bind optional HTTP MCP explicitly to loopback. Validate Host, any supplied Origin, bearer credential, path, method, limits and applicable session on every request before dispatch. Keep route-specific guards, error status and body limits. A separate application bridge may share a listener but must have its own upgrade and authentication checks. Disabling MCP HTTP must leave that bridge's intended behavior intact. Accept bounded opaque bearer values including padded Base64 and hex. Return a Bearer challenge on authentication failure. Use a validated input bound with a 1 MiB default for both transports. Bound aggregate buffering during setup. Keep upgrades and listener shutdown with the embedding app.

## Desktop ownership and readiness

[Decision 11](adr/0011-ownership.md) separates application ownership from exclusive server and configuration access. Keep the existing owner alive across duplicate launches. A stopped server frees its lock for cooperating writers even when the application remains open. Verify contention with older installations before changing lock formats.

Keep the state model small. Treat the following as observable transitions for compatible implementations. Existing pipe messages and CLI status responses can supply the evidence.

| State or event | Supervisor responsibility | Application decision |
| --- | --- | --- |
| Launch or reopen | Identify the owned child and provide generic path and lifecycle checks. | Select and validate the installed helper and profile. Load preferences, reconcile status and decide activation, startup and consent. |
| Waiting for user | Remain responsive without starting protected work. | Explain credential access, handle dismissal and allow retry. |
| Start requested | Serialize starts, retain a child handle and exclusive owner channel, provide private writes and continuously drain bounded output, set a startup deadline. | Select executable, arguments, restricted environment and private startup data. |
| Ready | Match the current child and generation to an event or scoped status after required listeners bind. Keep the simple marker as an option. Publish server state independently of UI and backend state. | Display signed-out, checking, unpaired, offline or connected status. |
| Stop or quit | Prevent new work, close owner channel, await bounded teardown, report failure and clean up only owned endpoints. Stop keeps the menu usable. | Decide whether a settings change requires a restart and whether user action is needed. |
| Timeout, crash or owner loss | Ignore stale events, close partial listeners, release locks safely, return a redacted actionable reason. Escalate termination only for a verified owned process. | Decide when to retry startup. Never resubmit a client call. |

A visible window, a successful spawn and a bound port are different observations. Confirm readiness with a local MCP exchange in installed tests. Keep required startup work independent of account login or a live service. Never seed a saved consumer session for CI. See [ADR 0003](adr/0003-installed-evidence.md).

Keep Mysterium's dashboard and Concordium's sidebar. Bind native views to the state and actions above. Accept an app-supplied view for any status control or client setup section. A reusable page may compose controls without selecting the app's navigation, layout or theme. Independently test keyboard operation, accessible labels and appearance in each shell. Share visual conventions only after both apps can use the behavior alone.

## Settings, identity and private data

- Keep app paths and identities stable across replacement. Resolve resources from the actual installed location. Use an executable path and an argument array. Do not interpolate a shell command or rely on the working directory. Reject mismatched installations and surface a moved-app repair path.
- Present consistent target names, transport choices and recovery steps in each app. Artificium encodes registrations. The product supplies the installed command, route, identity and permitted transports, owns consent and chooses copy or apply. A shared Codex host needs only one entry. Keep Claude Desktop and Claude Code project configuration distinct. HTTP output references a variable name only. See [client setup](developer-guide.md).
- Generate a registration from the app's key, executable and arguments. Preserve empty/omitted arguments and each client's TOML or JSON structure. Copy-only setup remains viable. Keep secrets outside snippets and diagnostics. Use platform-specific client path resolution and explicit overrides.
- For an opted-in writer, inspect before editing. Show missing, matching or different state. Bind the requested change to the reviewed version. Reject malformed, ambiguous, linked, insecure or changed files. Patch just the selected entry, preserve unrelated fields and formatting, then parse and compare. Stage privately beside the destination, preserve a private recovery copy and check for concurrent change immediately before replacement. Use exclusive creation for a missing file. Verify the result. Serialize cooperating writers. If the platform cannot satisfy the required protection, offer manual setup. A post-write mismatch requires inspection, never blind backup restoration.
- Keep credential access separate from storage format and login. The app supplies its namespace and controls interaction. Distinguish missing, locked, denied and unavailable. Preserve existing stores and sign-out semantics. No migration of Concordium's private files to Keychain or Mysterium's encrypted state to another store is implied. Never fall back to weaker storage. Keep secrets off process arguments, environment, logs and MCP control data.

## Platform boundaries

The initial target is macOS 15 and later on Apple Silicon. [Decision 3](adr/0003-installed-evidence.md) calls for native verification on macOS 15 and 26. Reference applications use their normal startup paths with synthetic dependencies. Real consumers may provide a strictly isolated verification mode where needed. A consumer retains responsibility for production signing and notarization. [Decision 7](adr/0006-platform-order.md) schedules Windows next and Linux third. Use Windows 11 x86-64 and Ubuntu 24.04 LTS x86-64 as provisional targets until each port begins. Keep version and CPU assumptions out of shared interfaces.

**From the first extraction.** Keep process ownership, executable paths, arguments and cleanup explicit. Let the target implementation choose how to launch a process and protect a local endpoint. For example, ask the platform to stop an owned child without requiring the caller to supply a POSIX signal. Pass the intended OS and CPU into staging independently of the build host. Reject unsupported targets before modifying an installation.

**At each desktop milestone.** Evaluate a native toolkit first, alongside a cross-platform alternative. Compare access to system menus, activation, accessibility, installer integration, CI and the cost of maintaining both apps. A shared UI must leave server behavior usable independently. Keep the current Mac shells intact.

| Need | macOS first | Windows questions | Linux questions |
| --- | --- | --- | --- |
| Activation and ownership | AppKit/SwiftUI, status item or MenuBarExtra, separate app and server locks | Tray, per-user instance handling, child tree cleanup | Desktop session, tray availability, activation and child lifetime |
| IPC and storage | Private directories, Unix sockets, owner pipes, Keychain where used | Per-user named pipe access, file ACLs, credential store and handle inheritance | Runtime directory ownership, secret service availability, permission checks |
| Paths and editing | Application Support, app-specific config roots, bundle-relative resources | Known folders, drive and UNC paths, case handling, locked-file replacement | XDG overrides, case sensitivity, package relocation |
| Runtime and features | arm64 Node archive, Chromium bundle, signed native addon and PDFKit helper | Executable and archive layout, browser and addon builds, PDF reader | Architecture and libc, browser dependencies, native addon, PDF reader |
| Distribution | Ad hoc signatures for reference apps, DMG, post-eject launch | Select installer scope, signing, repair and uninstall model | Select packaging, update and trust model with target distributions |

Use platform path APIs and private endpoint handles in the relevant implementations. Avoid global directory changes in reusable code. Keep Unix signals, descriptor numbers, UID checks, POSIX mode bits, bundle paths and Apple commands out of public contracts. Expose unsupported capabilities explicitly. Simulated paths cannot validate ACLs, process lifetimes, native bindings or installers.

## Risks that should stop adoption

| Failure | Earliest useful evidence | Response |
| --- | --- | --- |
| A cached client reaches the wrong backend after a context change | A suspended call crosses a simulated switch or reconnect | Block dispatch, preserve uncertain results and keep authorization local. |
| Disconnecting one client revokes another's resource or leaks work | Two clients share a resource during an aborted request | Separate transport cleanup from operation completion. Retain product scheduling. |
| A successful smoke test reached an old server or host runtime | Owner, installed path or generation differs from the launched process | Fail qualification even if MCP returned successfully. |
| Packaging changes remove a viewer, guide, native binding or notice | Compare the packed inventory and exercise installed retrieval and native loading | Restore product assembly and reject the candidate. |
| Platform behavior silently weakens privacy or overwrites a registration | Native ownership, credential denial and concurrent-edit tests | Disable the affected operation and require an explicit recovery path. |
| Common code adds more upgrade work than it eliminates | Second adoption requires branching on product identity or a coordinated release | Compare ongoing testing, release and upgrade costs. Reduce scope or record a rejection and evaluate the next independent candidate. |

## Migration constraints

Start with a build-only change that leaves runtime identity and on-disk formats intact. A later adoption must document the old behavior, consistency benefits, any deletions, unchanged public fixtures, new dependency and rollback. Reverting a package pin cannot undo a user-data migration. Any future format change needs its own compatibility window and restore rehearsal before adoption. See [roadmap decisions](roadmap.md#maintainer-decisions) before treating proposals as settled.
