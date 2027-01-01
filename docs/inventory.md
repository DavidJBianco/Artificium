# Architectural inventory

[Requirements](PRD.md) · [Proposed architecture](architecture.md) · [Roadmap](roadmap.md) · [Verification plan](testing.md)

**Finding.** The closest match is a build step. Both products ship the same Node executable and license from the same pinned archive. At runtime they share a process ownership problem, but a connection means something different in each. Start with staging, use the installed apps to measure compatibility, and leave the transport implementations in place while testing the next boundary.

## Evidence and limits

Read-only inspection of local `dev`, including each agent guide, build instructions, sources, tests, dependency locks and workflow definitions. The refreshed baseline uses committed sources and excludes local edits to Concordium’s roadmap. Paths in each product's discussion are relative to its own repository. No sibling is a build input.

| Repository | Commit inspected | Baseline |
| --- | --- | --- |
| Mysterium | `83aefb9960fbdfcd8cc8db5937d7f00e9305f8a4` | Includes the desktop companion from PR #34. `package.json` is 2.0.0-alpha.1, macOS build 2. See `DESKTOP.md`, `Makefile` and `LIVE_TESTING.md`. |
| Concordium | `32ed4dceeebdd9ef179d102ce476c2207b036e5f` | 0.8.0-alpha.2. See `docs/architecture.md`, `docs/desktop-checks.md`, `docs/releases.md` and `docs/roadmap.md`. The roadmap records Alpha 2 publication and outstanding installation checks. |

**Baseline refresh.** Since the PR #34 snapshot (`7cd91b5`), Mysterium retired the standalone authentication helper and added prerelease and bundle version handling. The runtime staging block and DMG script are unchanged. Both consumers still duplicate the operation selected for the pilot.

**Planning outcome.** The two products supply the evidence for [Decision 1](adr/0001-runtime-staging.md). Lucerna and Tabula are synthetic reference apps inside Artificium. They exercise the common staging step before either product trial.

This review covers committed source, test assertions and read-only inspection of two locally cached Node archives. No build, installer, live workflow, account, remote CI history or published asset was exercised. Artificium remains in planning. The [PRD](PRD.md) governs conflicts between desired behavior and these snapshots.

## From launch to shutdown

### Mysterium

1. **One menu per user.** `companion/macos/Mysterium.swift` runs an AppKit delegate, status item and hosted dashboard (`Dashboard.swift`). `Instance.swift` takes a file lock across builds. A second copy asks the owner to reopen via a distributed notification. Closing the window keeps the menu alive. Stopping the server leaves the app lock held. Dock visibility, HTTP port, idle timeout and onboarding state live in preferences.
2. **An intentional stop before startup.** First launch explains Keychain access. Later launches try a noninteractive read. Missing or inaccessible keys require user action. `Keychain.swift` separates the session key from the optional HTTP token. The shell starts bundled Node on `dist/desktop/main.js` with a restricted environment. A private stdin line supplies configuration and secrets. Child stdout carries events to Swift, separate from client stdio.
3. **Listening precedes verification.** `src/desktop/main.ts` prepares a private desktop directory, removes a stale socket under the app lock and starts `serveLocal`. It emits `ready` before reporting saved, missing or expired state. On a saved session the shell can trigger a background verification once per launch. This can contact the service even without a tool call. A clean test home is essential. HTTP changes restart the server. Successful sign-in or local sign-out disconnects clients.
4. **Two distinct entry points.** The installed no-argument `Contents/MacOS/mysterium` is a Go relay (`cmd/mysterium/main.go`). It dials the local socket with a deadline and exits when either stream ends. The embedded binary also accepts a private `--login` invocation from the companion. The development entry point in `src/index.ts` serves stdio only, using a shared host browser and an existing Playwright session configured separately from encrypted desktop state.
5. **Lazy browser work.** `src/desktop/transports.ts` defers SDK and tool imports. `src/desktop/worker-host.ts` forks a shared worker on demand. `worker.ts` maps client IDs to `DesktopBrowser` scopes in `browser.ts`. Contexts share a Chromium process and account but isolate page, cookies, cache and queue. Browser inactivity starts after work completes, defaults to ten minutes and can release the last worker while MCP remains available. Pending calls reject on worker loss. Late messages from a retired worker are ignored.
6. **Secrets and exit.** `LoginBrowser.swift`, `src/desktop/login.ts` and the Go helper handle visible sign-in using a temporary profile and private descriptor. Playwright verifies candidate state before `vault.ts` replaces the encrypted file. Closing the owner's control input or a termination signal closes listeners and retires the worker. The worker bounds shutdown after IPC loss. App lock lifetime and child exit are separate events worth racing in tests.

### Concordium

1. **Menu and sidebar.** `companion/macos/Concordium.swift` hosts SwiftUI windows and a `MenuBarExtra`. Its menu task calls `Model.launch` once. `Model.swift` reads settings and status, then auto-starts by default when eligible. Menu-only startup, appearance and auto-start are scoped by the registration pin. A pending pairing can open the window. Window and menu tasks poll status. Reopening does not override Stop.
2. **Provenance before launch.** Installed `companion/macos/CLI.swift` rejects read-only or translocated bundles, checks canonical paths, strips Node overrides and asks bundled Node to produce `client-config`. It validates the command and six arguments. Development uses a separate launcher. `server/environment.ts` binds installed identity to path and profile across replacement, development identity also to filesystem identity. It hashes server and guide content for build compatibility. A stable installed module identity serves a different purpose from the local registration pin.
3. **Owned server.** The shell retains the writer of a private pipe and starts `companion-server`. `server/cli.ts` checks parent PID and input type. `server/local.ts` takes a SQLite write lock in a private per-user run directory before reclaiming a socket. It changes working directory for a short relative socket path. Profiles separate data, yet only one server owns this rendezvous. The lock protects the server, unlike Mysterium's menu lock.
4. **Two listeners.** `server/index.ts` binds loopback (default 8765) for the GM WebSocket even when HTTP MCP is disabled, then the local socket. A status request reports owner, build, profile, activity and bridge state. `server/stdio.ts` completes a bounded control exchange before forwarding MCP bytes. The server checks environment, build, options and target. Clients cannot start a stopped server. A valid listener says nothing about a paired or connected world.
5. **Shared domain session.** `server/negotiation.ts`, `server/pairs.ts` and `server/foundry-bridge.ts` handle approval, peer compatibility, connection changes and pending work. `module/bridge.ts` initiates the connection from the GM tab. The module and `module/adapters.ts` perform native operations with game privileges. Local campaign files, guide access and explicit offline operations can work without that tab. A dropped reply after dispatch can mean an unknown write. The application retains confirmed steps and checks current state before recovery.
6. **Storage and exit.** `server/profile.ts` separates the private profile from workspace data. HTTP tokens, pair secrets and storage settings use private files (`server/storage-admin.ts`). This is a different persistence model from Keychain. `server/activity.ts` tracks connections and work separately. Stdin closure, explicit stop or signals close sockets and bound server exit. Swift waits for the owned process before restart. Legacy idle flags remain readable without giving clients control of server lifetime.

## Client and protocol contracts

Both use strict TypeScript, NodeNext, ESM, npm locks and Zod 4.6.7. The following are resolved versions from `package-lock.json`. Manifest ranges alone would hide the compatibility constraints.

| Boundary | Mysterium | Concordium |
| --- | --- | --- |
| SDK | `@modelcontextprotocol/sdk` 1.32.3 (declared ^1.30.0). `ext-apps` 1.7.5 peers on SDK ^1.29.0. | Split `@modelcontextprotocol/server` 2.4.0 and `node` 2.1.2 (both declared ^2.0.0). Node adapter peers on server ^2.4.0. Test client 2.4.0. |
| Stdio | One v1 server and SDK transport per relay socket. No administrative handshake. | v2 `serveStdio` and transport after a versioned control line. Scope follows each message via async local storage. |
| Streamable HTTP | Opt-in `127.0.0.1:47831/mcp` by default when enabled. Session IDs, independent server per initialization, one-hour inactivity expiry. | Opt-in `/mcp` or `/mcp/<target>` on the bridge listener. Stateless v2 `createMcpHandler` with `toNodeHandler`. Scope follows the target. |
| Admission and accounting | 12 combined local clients and HTTP sessions. Checks capacity again after deferred imports. Disconnect invalidates the old generation. 1 MiB input bounds. | Counts stdio connections, open HTTP responses, GM activity and operations. 23 MiB MCP bound for assets. The 12-socket check applies to WebSocket upgrades. No corresponding aggregate MCP limit found. |
| Request guards | Exact local Host and optional Origin checks, bearer comparison, method and size checks including chunked input. | SDK localhost Host and Origin validators, bearer check and target lookup. Browser upgrades have separate Host, Origin, path, negotiation and pairing rules. |
| Identity | Each server owns capabilities, viewer handles and an isolated browser scope. | Stdio adds a random client ID. Stateless HTTP scope lacks that ID. `FoundryBridge.context` binds discovery to session and scope. Two HTTP exchanges for the same target cannot be assumed to represent distinguishable users. |

**Consequence.** A request ID is useful for cleanup but cannot become a durable principal. Generating a new ID inside Concordium's authorization scope on every HTTP call would break discovery followed by execution. Applying Mysterium's size limit would reject supported media. See [ADR 0002](adr/0002-sdk.md).

**Planned change.** The table describes the inspected code. [Decision 9](adr/0009-mixed-mcp.md) preserves modern per-request HTTP alongside session-based HTTP. [Decision 10](adr/0010-admission.md) retains Mysterium’s combined persistent count and adds independent request admission. Concordium must retain route selection and keep its GM connection and operation tracking independent.

### Definitions, discovery and delivery

- **Mysterium** registers tools in `src/index.ts` with Zod inputs, annotations, output contracts from `src/tool-contracts.ts` and browser dispatch through `src/browser-operations.ts`. Preserve structured and text parity where promised, image content, errors and validation before browser access. `registerAppTool` and `registerAppResource` add capability checks, app-private metadata and `ui://mysterium/character-pdf-viewer.html` and `ui://mysterium/stat-block-viewer.html`. `scripts/build-viewers.mjs` builds single-file viewers from `apps/`. There is no corresponding Markdown catalog in this entry point. A catalog extraction should catch mismatched viewer assets without imposing a skill workflow.
- **Concordium** combines direct registrations with `shared/` schemas and generated system contracts. `scripts/adapter-sources.mjs` validates `skills/` directories, YAML and bodies, and fingerprints `systems/` sources. `scripts/build.mjs` generates paired server and module catalogs, checks IDs and aliases, copies build metadata and bundles adapter guides. `server/environment.ts` loads core Markdown from the resource root and joins embedded guides. Server instructions and `get_skill` expose summaries. Tool and `concordium://skills/concordium-<id>/SKILL.md` reads return the same body. Delivery is selective even though the server loads content eagerly.
- **Availability differs by operation.** Bundled guides remain readable offline. `describe_capabilities` reports the active adapter and eligible operations. Persistent clients observe alias changes. Live calls recheck `worldContext`, target and actual permissions. A guide about an inactive system can be readable without enabling its actions. Keep revision checks, target selection, reviewed edits, selective undo and uncertain outcomes in Concordium.

### AI client setup

Mysterium copies Codex/ChatGPT TOML and Claude Desktop JSON from Swift using the running bundle path. It offers separate HTTP URL and token actions, rotation and conditional clipboard clearing. It leaves file merging to the user.

Concordium's `companion/macos/AIApps.swift` offers copy, status, configure and remove. `server/cli.ts` emits bundled Node plus CLI path, `stdio`, profile and environment arguments. `server/client-settings.ts` resolves overrides and platform paths, rejects ambiguous JSON, patches TOML or JSON, reparses, checks file identity and ownership, backs up privately, rechecks and publishes via rename or exclusive creation, then reads back. The backup may contain other applications' secrets. A final check followed by rename still leaves a race with external editors. Swift also formats copyable text. Prefer shared formatting tests before adding a new process call or exposing a writer in Mysterium.

## Native build and distribution

**Swift build paths.** A read-only recheck for [Decision 6](adr/0005-swiftpm.md) at Mysterium `83aefb9` and Concordium `32ed4dc` confirmed direct compiler calls in both products. Mysterium’s `Makefile` builds the menu and a `MENU_CHECK` variant. Concordium’s `package.json` builds the development companion and separate `COMPANION_TEST` and `COMPANION_MENU_TEST` variants. Its `scripts/package-macos.mjs` builds the `INSTALLED` variant and a separate document reader.

**Migration cost.** A SwiftPM trial must preserve these different entry points, build flags and test substitutes. The common candidate is child ownership and exit cleanup in `Mysterium.swift` and `Model.swift`. Keep the worker event stream, CLI polling, existing screens and PDF helper local. Prove savings in both consumers before changing either build.

Both target Apple Silicon and macOS 15 with `swiftc`, icons, ad hoc app signatures, a writable HFS+ image converted to compressed UDZO, a volume icon, Applications shortcut and SHA-256 checksums. Neither process establishes Developer ID or notarization. Local DMG file metadata and the mounted volume's icon travel differently.

| Step | Mysterium | Concordium |
| --- | --- | --- |
| Build | `make build` compiles TypeScript and builds the Vite viewers. `dist/` is tracked. `make desktop` builds the embedded Go helper and Swift menu. `scripts/release-version.mjs` supplies bundle version and build metadata. | `npm run build` compiles TypeScript and generates catalogs and module output with esbuild. On Darwin even the ordinary build compiles a Swift document reader. `npm run package:macos` adds the installed build. |
| Runtime | `scripts/package-desktop.mjs` caches in `bin/`, honors `MYSTERIUM_NODE_ARCHIVE` and rehashes the chosen file. Outputs `Contents/MacOS/node` and `Contents/Resources/Node-LICENSE`. | `installRuntime` in `scripts/package-macos.mjs` caches in `dist/`, distinguishes a missing file from read errors, verifies the staged runtime's version and CPU. Same executable path, `Contents/Resources/Node-LICENSE.txt`. |
| Payload | Copies production dependency trees from the lock, filtered compiled output, `third_party/` and the Playwright 1.58.2 matching Chromium tree with `ditto` to preserve links and signatures. | Bundles CLI as ESM, checks remaining imports, separately signs `classic-level.node` and PDFKit reader, assembles dependency notices, shared skills and setup assets. Verifies app deeply. |
| Delivery | `scripts/desktop-dmg.sh` and locked `scripts/installer-layout.py` handle Finder background and positions, verify image and installed copy, emit DMG and checksum. | `scripts/build.mjs` and `scripts/package-macos.mjs` emit versioned DMG, installed module ZIP, matching manifest and checksum list. Development ZIP has a different identity. |

Both scripts use HTTPS curl, the identical SHA-256 pin for `node-v24.24.0-darwin-arm64.tar.gz`, selected tar members and strict Node signature verification. Neither needs to share a browser layout, dependency bundler, installer artwork or version policy. [ADR 0001](adr/0001-runtime-staging.md) defines the proposed cut.

**Archive contents.** Both cached copies matched the SHA-256 digest in the two packagers. Read-only inspection found 4,798 regular files, 1,088 directories and three symlinks in each. The selected `bin/node` and `LICENSE` are regular files. Ignore unrelated links at `bin/corepack`, `bin/npx` and `bin/npm` without following or extracting them. Rejecting every archive containing links would exclude the pinned input. Neither archive was extracted or executed.

## Porting risks

[Decision 7](adr/0006-platform-order.md) prioritizes Windows after macOS and then Linux. Reassess the risks below against each final target when its port begins. A read-only check at Mysterium `83aefb9` and Concordium `32ed4dc` found the following dependencies. This assessment uses committed sources and excludes local edits.

| Area | Evidence | What the port must establish |
| --- | --- | --- |
| Client startup | Mysterium’s `cmd/mysterium/main.go` dials a Unix socket. Concordium’s `server/local.ts` changes directory to bind a relative socket and uses a SQLite lock. | Verify a private endpoint, owner detection, stale endpoint recovery and child cleanup on Windows. Recheck directory ownership and socket behavior on Linux. |
| Client settings and secrets | Mysterium uses Keychain and bundle paths. Concordium’s `server/client-settings.ts` already selects Windows and Unix paths, while registration edits and private profile storage depend on filesystem semantics. | Test user isolation, denied access, conflicting edits and safe replacement on the actual OS. Keep storage decisions in each product. |
| Browser and sign-in | Mysterium’s `scripts/package-desktop.mjs` selects a Mac Chromium layout. The login flow depends on a visible browser and protected session state. | Verify packaged browser launch and synthetic sign-in screens. Reserve real authentication for separately authorized checks. |
| Native payload | Concordium’s `scripts/package-macos.mjs` selects a Darwin `classic-level.node` binding. `companion/document-reader.swift` imports PDFKit. | Load the correct binding in the installed runtime. Evaluate a replacement PDF reader with synthetic documents before promising equivalent coverage. |

The framework can share staging checks, lifecycle tests and installer scenarios. Browser assembly, login, database loading and PDF behavior stay with the consumers.

## What current verification establishes

| Layer | Mysterium evidence | Concordium evidence |
| --- | --- | --- |
| Source | `make test` runs lint, type checks, builds, offline MCP and synthetic Chromium tests. `make test-desktop-helper` checks Go formatting, tests and vet as part of `desktop-test` and `desktop-dmg`. `test/mcp-contract.test.mjs`, `test/mcp-integration.test.mjs` and `test/support/tool-manifest.mjs` protect exact discovery, errors and viewers. | `npm test` builds and runs `tests/*.mjs`. `tests/adapter-skills.mjs` and `tests/auto-start.mjs` cover guide validation, retrieval, profile isolation and stale endpoints. `tests/client-settings.mjs` covers malformed input, edits and simulated paths. |
| Concurrency | `test/desktop-browser.test.mjs` covers both transports, bad HTTP requests, independent pages, worker restarts, expiry and queue behavior. | `tests/stdio.mjs`, `tests/idle.mjs`, `tests/world-switching.mjs` and `tests/hosted-bridge.mjs` cover shared tab, in-flight work, disconnects, late replies and partial batches. |
| Native shell | `make desktop-test` uses `test/desktop/MenuCheck.swift` compiled with a substitute Keychain. Covers first, quiet, locked, duplicate, reopen and stopped states. | `npm run test:companion` uses `tests/CompanionCheck.swift` with isolated settings. `npm run test:menu` separately checks SwiftUI menu behavior with `tests/MenuCheck.swift` in a desktop session. |
| Installed app | `make desktop-dmg` verifies clean copy and same-build replacement with stale marker, then ejects before testing. `test/desktop/package.mjs` runs the shipped executable in `--check-startup` mode to a visible welcome **without a server**. Tests verify the full release label and numeric Apple versions. Separate probes launch bundled Node, Go relay, Chromium and HTTP. | `tests/installer.js` verifies checksums, ejects before each launch, limits PATH, invokes the installed app, matches companion PID and connects via its registration. It simulates the GM with the extracted ZIP and checks retained files, registration, pairing and guides. Prior DMG optional via `CONCORDIUM_PREVIOUS_DIR`. |
| Gap | The separate probes do not demonstrate MCP through the shipped menu's own child, or preservation from an earlier version. | The installer uses stdio and prepares settings before launch. Add untouched first run and installed HTTP. The roadmap still lists clean-Mac first launch, Setup by URL, stable updates and client recovery work. |

Neither suite here demonstrates cross-product replacement and removal, framework version skew or a Linux or Windows desktop installation. Counts of tests or an image checksum alone would miss those regressions.

## CI and release automation

**Mysterium.** `.github/workflows/ci.yml` runs Node 22 on Ubuntu 24.04 for offline tests and generated diffs, a separate production audit and a macOS 15 DMG job on PRs and integration pushes. The Mac job builds and tests the embedded helper. The former host Go matrix has been removed. `test/ci-isolation.test.mjs` checks workflow separation. `AGENTS.md` requires a separate local signed-in candidate suite and approval before release. `.github/workflows/release.yml` verifies a merged dev-to-main PR, validates version and macOS build changes against the first parent, checks lock agreement and tag target, then rebuilds and tests on main. It distinguishes prereleases from Latest and can overwrite existing release assets. This leaves a gap between the locally reviewed bytes and the published bytes.

**Concordium.** `.github/workflows/source.yml` and `.github/actions/source/action.yml` run macOS checks with Node 24, privacy scanning, locked install, local S3 fixture, module build, companion and source tests. `prepare.yml` handles version changes and checks the prepared commit. `qualify.yml` separates checks, packaging and fresh-runner installation of a seven-day artifact. `scripts/release/verify.mjs` verifies the previous download when available and separates hosted tests from licensed local qualification. `publish.yml` and `scripts/release/` gate publication on candidate evidence, resume without replacing published bytes and verify downloads. `tests/release-workflow.mjs` exercises these decisions. Application SemVer, derived build, four-part module version, bridge protocol and prerelease channels serve distinct needs.

**Recommendation.** Keep Mysterium's routine installer coverage and generated-output check where applicable. Prefer Concordium's separation of privileges, exact artifact qualification and immutable publication. Copy neither release workflow wholesale. Artificium uses its own [branch policy](../AGENTS.md) and [release gates](testing.md#release-automation).

## Consolidation decisions by maintenance value

| Priority | What Mysterium could retire | What Concordium could retire | Cost, retained ownership and proof |
| --- | --- | --- | --- |
| First trial | Inline runtime selection, verification and copy sequence | Most of `installRuntime` | Small duplication. A heavy dependency would erase the gain. Keep pins, cache policy, app assembly and installed checks local. Compare both output trees. |
| Next candidate | Generic client bookkeeping and parts of close handling | Response-based HTTP accounting and repeated teardown mechanics | Prove independent persistent and request limits while preserving browser queues and shared GM resources. |
| Conditional | Repeated metadata and viewer file checks | Repeated catalog checks and tool/resource projection | Only share validation that both call. Keep extension registration and system selection local. Use v2 in both reference apps. Compare Mysterium’s public behavior before and after its separate upgrade in its own repository. See [Decision 4](adr/0002-sdk.md). |
| Conditional | Hand-escaped snippets if a shared formatter fits Swift | Duplicate snippet rendering, later file-edit mechanics | A writer has one current customer. Test matching registrations and conflict refusal before moving it. |
| Next candidate | Application ownership and reopen | Server and configuration lock | [Decision 11](adr/0011-ownership.md) requires separate lifetimes and mixed-version exclusion. Evaluate a common primitive. |
| Conditional | Generic worker state and process plumbing | Generic child ownership and status transitions | Preserve first launch, authentication, pairing, settings, lock scope and views. Test each existing shell unchanged. |
| Defer | DMG mount and cleanup boilerplate | Equivalent boilerplate in package and installer jobs | Share a checklist first. Extract functions only after native failures show a stable common sequence. Keep product assertions and signing policy. |
| Keep local | Host compatibility, Go login, scraping, browser bundling, UI viewers and session protection | Browser module, permission and write checks, workspace, storage, PDFKit and adapter publication | No interchangeable behavior. A shared plugin system would add another contract to maintain. |

The [roadmap](roadmap.md) makes later extractions conditional on demonstrated consistency or maintenance benefits and keeps platform work separate from visual redesign.
