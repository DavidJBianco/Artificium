# Verification and release plan

[Observed coverage](inventory.md#what-current-verification-establishes) · [Architecture](architecture.md) · [Milestones](roadmap.md)

**Status — provisional macOS draft.** [Run the pilot](developer-guide.md#run-the-pilot) to reproduce the [workflow](../.github/workflows/pilot.yml). Current coverage includes portable archive tests and package installation, native SwiftPM builds, installed stdio and opt-in HTTP, recovery and same-build replacement. Later gates below apply as features land. Use the [native qualification policy](adr/0003-installed-evidence.md) for CI, startup and signing.

## Draft coverage

The provisional 0.1.0 label spans multiple development builds. Local porting can proceed with a verified candidate. Use the source revision and exact archive digests. The original session-only build and this mixed draft are different candidates. Scenarios after this section are qualification goals.

Compare SHA-256 values for all four archives printed by `npm run test:packed` across portable jobs for the same revision. CI exercises the server minimum of Node 22.13.0 on Linux in addition to current Node 22 and 24 on all three hosts. Git checks out package text and the root license with LF endings, including on Windows. The pack step rejects carriage returns in the text inputs, including generated JavaScript and declarations. Investigate any differing digest before handing off the archives.

The [archive guard](../tests/desktop-archive.test.mjs) checks nested Swift source and test additions. Review the explicit file list in [packed.mjs](../scripts/packed.mjs) when a tree changes. The packed check stages and packs the desktop dependency twice, compares the bytes, changes a gzip header byte in a disposable copy and requires npm to reject it with `EINTEGRITY` using an empty cache. Restoring the original must pass with the same lock. A warm cache can reuse a valid object without reading a changed tarball. Always hash each candidate file directly and compare installed Swift inputs with the reviewed sources.

- [Server tests](../tests/server.test.mjs) use SDK clients and local HTTP to exercise combined admission, parallel calls, route checks, bearer and origin rejection, unsupported revisions, cleanup, controlled expiry, a lost response and catalog errors. [Packed tests](../scripts/packed.mjs) create the apps from separate dependency locks and call headless Tabula over stdio. The viewer extension is present only in Lucerna. [Mixed tests](../tests/mixed.test.mjs) exercise both listener modes, both legacy policies, modern and automatic negotiation, request and stream admission, probe disposal, per-route notifications, input bounds and invalidation. [Lock tests](../tests/ownership.test.mjs) run a separate SQLite writer and kill it to check release.
- [Settings tests](../tests/clients.test.mjs) exercise all three target formats, coexistence, private backups, failure before replacement, malformed files, changed snapshots, lock contention, transport changes and exact removal in temporary POSIX profiles. Windows exercises package installation only. [Mixed tests](../tests/mixed.test.mjs) also block output above the input limit, resume or stall a reader, exceed its output budget and check peer isolation. They test lazy checked guide retrieval, schema refresh, revocation and client validation after simulated writes.
- [Swift tests](../tests/ArtificiumDesktopTests/DesktopTests.swift) exercise copyable Codex and Claude Code registrations, readiness, timeout, stop during startup, stale callbacks after restart, shutdown, private startup and follow-up I/O, split markers, file and directory ownership and registration formatting without a window. Both samples now build the same verified source archive through SwiftPM. [Cross-language tests](../tests/integration/registration.mjs) check Swift snippets against the packed editor with composed and decomposed paths, empty and omitted arguments, quotes, spaces, literal substitutions and HTTP references. Lucerna opts into [ArtificiumUI](api-guide.md#artificiumui) and Tabula retains its local label. [Native component tests](../tests/ArtificiumUITests/CompanionViewsTests.swift) render light and dark symbol silhouettes, adaptive rows, headers and long reviews. They check narrow and wide [panels](api-guide.md#shared-panels), including wrapping, optional license actions and rendering without triggering client review or copy. They exercise an adjacent native shortcut before and after view replacement. This does not establish VoiceOver behavior.
- [Installed tests](../tests/integration/installed.mjs) use normal app startup, drive native controls and exercise both stdio generations alongside simultaneous session and modern HTTP. They compare isolated readers and shared notes, change permissions, test an independent WebSocket, named workspace isolation, private viewer handles, account invalidation and file-backed and embedded guides, retrieve viewer HTML, verify sample registration conflicts, kill the child and owner independently, replace and remove both apps. A duplicate Lucerna launch must reopen the original window before consent and after stop without starting a server. For each installed app, an independently running copy of its bundled server must survive a competing start with its socket, HTTP settings and active client intact. After it exits, the UI must be able to start normally. The same-build tests also pause the child during startup for a duplicate launch and after owner death for an overlapping restart. Tabula checks a clean external exit against a simulated CLI acknowledgement and rejects reuse after restart. A Swift test keeps a child alive beyond the usual force-exit deadline to finish a pending write. Both shells use generated synthetic settings to launch the installed relay and verify HTTP references.
- Still unverified are actual AI desktop client behavior, viewer rendering in a real host, prior released versions, production credentials and signing, arbitrary settings writers and production releases of the migrated products. Both [consumer trials](roadmap.md#4-verify-two-independent-adoptions) passed locally with synthetic inputs. Consumer CI and live verification are separate. The editor cannot exclude external programs between the last comparison and rename. Full filesystem fault injection remains a qualification goal. The tests use offline installs and synthetic local services. CI does not enforce a system-wide egress block.

## CI matrix

Use standard GitHub-hosted runners. The initial native jobs target Apple Silicon on macOS 15 and 26. Confirm the actual OS and CPU in each job. Check that the hosted desktop session supports the required menu and window assertions before relying on it. If a runner cannot exercise a required assertion, report that gap and keep the qualification incomplete.

**Bring up CI incrementally.** Start portable checks with the first executable component. As soon as each minimal shell builds, enable its native build and integration jobs. Prove menu and window assertions on both hosted Mac versions before expanding the shells. Add installation checks with each installer and coexistence when both exist. Report unavailable checks explicitly. The full matrix below must pass before accepting the pilot and for every release candidate.

| Check | Code PR | Release candidate |
| --- | --- | --- |
| Portable tests on macOS, Windows and Linux | Every PR | Required |
| Lucerna and Tabula integration tests | Every PR | Required |
| Native SwiftPM builds of both apps on macOS 15 and 26 | Every PR | Required |
| Install, eject, launch, MCP and shutdown on both Mac versions | Relevant changes | Required |
| Replacement and upgrade from the previous version when available | Relevant changes | Required |
| Coexistence, independent upgrade and removal | Relevant changes | Required |

Relevant changes include packaging, Swift manifests and resolved dependencies, bundled dependencies, startup, supervision, client setup, shared state and installer tests. Run the full matrix when impact is unclear. Documentation-only PRs may skip executable checks. Qualify the same candidate installers on both Mac versions and record each result separately.

Run Lucerna and Tabula normally with synthetic providers. Verify ad hoc signatures after assembly and again after installation. Production Developer ID signing and notarization belong to the consumers. Keep developer identities and real credentials out of these jobs.

### First qualified reference pair

[Workflow 53051884489](https://github.com/DavidJBianco/Artificium/actions/runs/53051884489) passed all ten jobs. The macOS 15.8.3 build supplied Lucerna 1.0.0 and Tabula 1.0.0 to both native runners. Both used the same local 0.1.0 candidate. The DMGs, package and run evidence were retained locally and their digests rechecked. Later builds of these fixtures can have the same version, so identify them with the run, revision and digests. This run establishes same-build replacement only.

## Native port checks

[Decision 7](adr/0006-platform-order.md) sets the desktop order. Start portable CI on all three hosts with the first executable component. Exercise paths with spaces and Unicode, argument boundaries, unsupported targets, cancellation and cleanup. Keep Apple tooling outside these jobs.

When each port begins, confirm or revise its [provisional target](PRD.md#platform-scope) before selecting native runners. Apply the following checks to the confirmed target. Record the OS, CPU, desktop environment, installer and runner capabilities. Report any unavailable GUI checks explicitly.

| Native milestone | Additional evidence |
| --- | --- |
| Windows after macOS | Verify registration paths, per-user endpoint access, child cleanup after owner exit, credential refusal with a substitute provider, locked-file replacement, upgrade and repair if offered. |
| Linux after Windows | Verify the selected desktop session, tray or alternative activation path, private runtime directory, configuration overrides, unavailable secret provider, native library dependencies and package removal. |

Exercise [installed startup and MCP](#installed-application-gate), replacement, coexistence and removal in both reference apps first. For each separately authorized consumer trial, record the results for [product-specific dependencies](inventory.md#porting-risks) and compare supported workflows with macOS. Distinguish visual differences from missing functionality. Present any unresolved gaps for review. Keep personal credentials, production signing identities and live services out of CI.

## Reference application checks

Reserve product builds for separately scoped adoption and material compatibility checks. The framework jobs use only the reference apps.

1. Build each [reference app](architecture.md#reference-applications) in a clean directory against the packaged candidate. Supply only its declared inputs. Fail if an import relies on a workspace link, private framework source, the other example or either consumer checkout.
2. Stage Node and its license in each layout. Package and install each application independently. Apply the [installed application gate](#installed-application-gate) to each supported feature. For the first pilot require a native launch, an owned server, a revision-appropriate stdio opening, discovery, a successful tool call and shutdown. Add HTTP and other scenarios as those features land.
3. Exercise each app’s installed Node relay from an unrelated directory with no system Node on the search path. Verify the exact registration, stdout framing, timeout, disconnect in both directions and refusal when the server is stopped. Confirm the relay never starts a replacement server.
4. Run [coexistence and removal](#coexistence-and-removal) in both directions. Record app builds and framework pins separately. Verify a same-build replacement until a previous version is available. Do not claim prior-version coverage for that run.

| Application | First installed run | Additional scenarios as the framework grows |
| --- | --- | --- |
| Lucerna | Wait at the simulated credential prompt. Continue with a synthetic credential and call `list_documents` over the installed command. | Deny and retry consent. Confirm two clients retain different reading positions and viewer handles. Expire one context, retire the last idle worker and reopen it without losing MCP. Use a standalone listener, padded Base64 token, private startup pipe and ongoing commands. Check private continuation handles, duplicate launch, reopen, copyable registration and isolated registration edits. |
| Tabula | Auto-start with no peer and call `list_notes` on local synthetic notes. | Pair a simulated workspace, attach two clients and disconnect one. Change capabilities and reject stale calls. Drop a reply after a write and count exactly one mutation. Verify partial outcomes, guide parity, distinct sessions sharing one backend, embedded guides, status polling and isolated registration edits. Exercise a hexadecimal token, named routes, WebSocket upgrades and server lock contention. |

The harness can supply synthetic documents, a controlled clock, a workspace peer and failure injection. It observes the application through public entry points. A simulator cannot establish real sign-in, Chromium packaging, native addon loading or a compatible Foundry module. Keep those checks in the respective consumer suites. Use small fixtures for a slow HTTP sender, simultaneous clients, a child emitting split events and independent lock contenders. Run Tabula headlessly for server-only coverage. Add a third installed application only if a distinct deployment or lifecycle cannot be verified this way.

### Reference installer retention

After qualification, preserve the last known good pair of reference installers and the corresponding evidence record in controlled project storage across release cycles. Keep the exact bytes, checksums, source revision, app versions and framework pins. Keep these test fixtures out of public release assets. Rotate the previous baseline only after the replacement pair passes both upgrade directions. Short-lived CI artifacts alone cannot guarantee the next comparison.

For this pilot, retain a local copy under the ignored `.cache/baselines/<run-id>/` after the entire workflow passes. Use `gh run download <run-id> --name reference-installers --dir .cache/baselines/<run-id>` and save the run and job results beside the files. Match each DMG to its JSON record, the package to its checksum and both records to the same tested revision. A PR merge ref can differ from the feature branch tip. A local copy needs independent backup before retiring the machine or cleaning the cache.

Verify hashes before restoring a baseline. On the first run, use same-build replacement and label prior-version coverage unavailable. If a previously qualified baseline is missing, recover the original artifact or report a qualification gap. Never silently substitute a rebuild or claim an upgrade from a same-build replacement.

## Swift package checks

Start with independent SwiftPM builds of the reference shells on macOS 15 and 26. Once the shared package exists, add the following checks to those native jobs. Keep the portable jobs free of Swift and Apple tooling.

1. **Resolve the candidate.** For the [Swift source archive](adr/0015-swift-source-archive.md), compare the allowlisted files with the reviewed source after offline npm installation and a clean reinstall. Verify lock integrity and use isolated builds with automatic resolution disabled. Require the same `desktopPin` on both DMGs and no installed source package. When a stable toolchain includes SHA-256 support, run the [direct Git checks](adr/0015-swift-source-archive.md#qualifying-direct-git-resolution) before switching.
2. **Verify isolation.** Build and test `ArtificiumDesktop` without SwiftUI or `ArtificiumUI`. Run Lucerna and Tabula with their own views. Test start, stop, child exit and stale events. When the optional product exists, add a separate integration check that adopts a control, verifies keyboard use and accessibility, then replaces it with a local view.
3. **Rehearse adoption.** Build both apps in release configuration and exercise the installed application gate. When a prior Swift version is available, upgrade one pin while the other app remains running, then restore the prior requirement and resolution file. Verify startup, MCP and shutdown again.
4. **Verify each consumer separately.** After authorization, compare the [direct compiler configurations](inventory.md#native-build-and-distribution) with the SwiftPM trial. Exercise the same development, menu, companion and installed checks where applicable. Preserve product flags and test substitutes. Record removed code, new configuration, build time and rollback evidence.

## Evidence levels

| Level | Where and when | Evidence |
| --- | --- | --- |
| Portable source and package | Artificium code PRs, `dev` and candidates across macOS, Windows and Linux | Locked build without Apple tooling or siblings, deterministic fixtures, public imports from a packed copy, real local protocol exchanges once server helpers exist. Record host and Node version. |
| Platform simulation | Portable jobs | Path selection, invalid overrides, fake clocks, process events, credential outcomes and injected failures. Record the behavior simulated. |
| Native build | Both target Mac versions on code PRs and candidates | Real compiler, runtime probe, native dependencies, signatures, resources, notices and package structure. |
| Installed application | Native GUI-capable job for each supported installer, on relevant changes and every release candidate | Actual install, launch after media removal, owned server, MCP, shutdown, replacement, persistence and removal. Consumer jobs exercise their own apps. |
| Coexistence | Controlled native integration job with reviewed packaged inputs | Different versions, simultaneous operation, update and removal without interference. No sibling checkout required. |
| Manual qualification | Separately authorized, trusted local machines | Clean-machine prompts and authentic integrations where needed. Report privately and separately from automated coverage. |

A portable pass on a Windows runner supports a statement about that tested package. It cannot establish that a Windows companion installs. Treat unavailable runners, capabilities or artifacts as unverified. Required missing evidence blocks the corresponding claim.

## Isolation rules

1. Provision locked tools, dependencies and digest-pinned artifacts separately from test execution. Audit or acquisition may require network access. Run ordinary tests with external traffic denied, local transports allowed and unexpected outbound attempts treated as failures.
2. Use a fresh temporary home, settings root, preferences suite, profile, workspace, temp directory and private IPC location. Exercise spaces and Unicode. Redirect OS-specific settings paths and client overrides. Use an isolated OS account or disposable VM where path redirection alone is insufficient. Verify resolved locations are inside the sandbox before writing.
3. Launch test subjects with an explicit environment. Exclude ambient tokens, session paths, provider credentials, live-mode flags, inherited Node hooks and personal configuration. Do not pass CI control credentials to applications. Never read a real credential store. Use an in-memory substitute and ephemeral synthetic bearer values or pairing material. Fail on unexpected credential or login requests.
4. Use loopback and ephemeral ports where supported. Reserve fixed production ports on isolated runners when required. Fail clearly on collisions. Never discover, stop or reconfigure another running copy. Prefer events or bounded status polling to sleeps. Use controlled clocks for expiry.
5. Log phase, result, error class and non-sensitive timing. Check failure output for synthetic secret markers. Avoid dumping request payloads, parser text, personal paths, environment or secrets. Clean up owned processes, mounts, sockets and temporary files even on failure. Surface cleanup failures. Avoid deleting a directory that is still mounted.

## Runtime staging

[ADR 0001](adr/0001-runtime-staging.md) has two verification layers.

| Fixture or fault | Required outcome |
| --- | --- |
| Valid synthetic archive and two destination layouts | Include unrelated `bin/npm`, `bin/npx` and `bin/corepack` symlinks. Extract only the regular `bin/node` and `LICENSE` files. Assert that no other member or link target is materialized. Exercise `Node-LICENSE` and `Node-LICENSE.txt`. Explicit destination and working directory differ. No production download. |
| Wrong digest, corrupt cache, truncated archive with matching test pin, unexpected root | Reject before executing anything. Never silently retry an explicit offline input. Distinguish missing cache from access denial in product acquisition tests. |
| Missing, duplicate or aliased selection, selected link or linked ancestor, traversal or absolute path affecting selection, oversize input or destination escape | Fail without writing outside fresh staging. No partial candidate or modification of the previous bundle. |
| Failed copy, read-only destination, verifier exception, invalid signature, bad version/CPU/OS, hung probe | Stop, report the failed stage, release temporary resources. Assert the execution probe never runs after a failed signature check. |
| Concurrent builds and second run | Separate working directories, no stale reuse, repeat digest checks. Test cache promotion in the owning consumer. |
| Native arm64 Mac with a pre-provisioned official archive | Verify pinned input, strict staged signature, executable version, architecture and platform, license, app signature after assembly and functioning installed runtime. A mocked verifier cannot pass this job. |

Develop on Node 24. Install and exercise the packed build helper on Node 22 and 24 in clean synthetic projects outside the workspace because the consumer jobs differ. Keep host Node separate from the shipped Node pin. Inspect the actual package file list, exports, lock changes and transitive dependencies. Confirm the build-only tool is absent from both production payloads.

## Protocol and discovery

Use only official TypeScript MCP SDK v2 clients and servers in Artificium. Exercise [Decision 9](adr/0009-mixed-mcp.md) explicitly. Record the requested and observed revision per entry point. A fallback cannot establish coverage of the requested revision. Compare default negotiation and pinned revisions separately. Include older working revisions for each entry point. Treat a verified integration loss as a blocker pending explicit approval.

| Transport and revision | Evidence |
| --- | --- |
| Stdio, 2025-11-25 | Verify the initialization handshake, discovery, call and disconnect through the installed relay. |
| Stdio, 2026-07-28 | Use a client pinned to the modern revision. Verify discovery and per-request metadata without requiring initialization. Confirm the connection consumes one slot. Record any unsupported combinations. |
| Stateful HTTP, 2025-11-25 | Initialize and reuse a session across calls. Verify the combined stdio and HTTP limit and once-only cleanup. |
| Stateless older HTTP | Exercise legacy initialization without an issued session ID and a second call on the same route alongside modern traffic. Reject session claims. Check disposal after the exchange. |
| HTTP, 2026-07-28 | Test discovery and a direct request without initialization or a session ID. Verify capabilities per exchange and cleanup of subscription streams. |
| Mixed clients | In each installed app, hold stdio and session HTTP open while modern requests interleave on the same URL. Reverse the opening order. Compare tool results and authorization. Reject conflicting inputs, unsupported revisions and stale session IDs without a second dispatch. |
| Persistent-only policy | Deny modern HTTP before application dispatch. Confirm the same stdio and session clients remain usable. |

Add viewer and HTTP scenarios when those features land. Verify clean, locked installs and type checks with MCP Apps v2 in Lucerna and without the viewer dependency in Tabula. Exercise the packed helpers when available. Check declared peer compatibility without overrides.

Exercise public entry points in both Lucerna and Tabula using a real stdio subprocess and both generations of authenticated Streamable HTTP over loopback. For each changed path run positive, rejection and cleanup cases on all relevant transports.

| Scenario | Assertions |
| --- | --- |
| Connect, list, call, read and close | Record the negotiated protocol revision independently from package versions. Verify instructions, schemas, annotations, URIs, MIME types, result shapes and errors. Stdio has no diagnostics or control handshake leakage. Disconnect ends the client cleanly. |
| Invalid input or missing permission | Reject malformed and incompatible fields before backend access. Deny stale or unauthorized dispatch even when the tool was listed. Distinguish protocol errors from tool `isError` and application result status. |
| Guide selection | Compare short descriptions and loading criteria with the packaged catalog. Fetch the same bytes via advertised routes. Trace an ordinary request with zero guide reads. Reject duplicates, aliases colliding with core tools, broken links, missing or substituted assets and malformed metadata. |
| Context switch | List with two different scopes, change one, check refreshed discovery and cached requests, then reconnect. Compare clients with equivalent permissions. Preserve readable offline guides. Validate resource access as well as tools. |
| Extensions | Test basic and viewer-capable clients. Confirm private viewer data stays out of model-facing text and another client's handles. Verify packaged viewer URIs and synthetic PDF reconstruction in Mysterium. |
| HTTP perimeter | Off by default. Reject nonlocal Host, disallowed Origin, absent/wrong/rotated token, invalid path or target, unsupported method, malformed and oversized fixed or chunked inputs. Verify loopback binding and authentication on every exchange. No backend dispatch on rejection. |
| Session semantics | Initialize two sessions with distinct IDs. Reuse each across calls, including streams and large payloads. Reject missing IDs on session-bound calls, unknown IDs, wrong targets and expired, deleted or pre-restart IDs. Confirm a session ID alone cannot authorize any request. |
| Input and authentication | Run both listener modes. Check 401 with Bearer challenge, padded tokens, rotation, duplicate headers, loopback authority, version headers and capacity responses. Compare fixed and chunked HTTP and stdio at, below and above 1 MiB and a configured 23 MiB. Include a 14 MiB synthetic asset after encoding, split and coalesced frames, slow uploads and concurrent near-limit bodies. Measure peak buffering and verify unrelated clients survive rejection. |
| Embedded listener | Serve default and named paths with independent WebSocket upgrades. Disable MCP, then verify a fresh upgrade and an existing peer remain usable. Closing the handler must leave the caller's listener running. |
| Private continuation | Interleave two readers using the same bearer. Deny missing, swapped, expired and revoked bindings. Never infer ownership from the token or socket. If isolation cannot be proven, restrict the workflow to persistent clients. |

Use Tabula's standalone server to establish the guide contract without a desktop session. Exercise Lucerna's viewer with and without extension support. Cancel a request on each transport and verify the expected response, cleanup and continued use by another client.

**Consumer checks after separate authorization.** Compare each product's own pre- and post-change manifests, negotiated protocol and public responses. In Mysterium alone, capture the v1 baseline before upgrading the SDK and viewer together. Repeat standalone host checks over stdio only. Test the installed desktop over stdio and stateful HTTP. Exercise basic and viewer-capable clients, including rendering and private metadata isolation. Require parity before introducing shared MCP helpers. Initially reject modern HTTP in Mysterium. Verify working clients still complete the full workflow when automatic negotiation probes first.

In Concordium, baseline and retest both HTTP generations statelessly on the default and named paths. Interleave clients, change worlds and reject stale access. Verify alias refresh, the 23 MiB request boundary, simulated browser pairing and interrupted writes. Confirm multiple clients can use one paired tab. Keep the GM bridge functional when MCP HTTP is disabled. Test any future optional session configuration separately.

Scripted guide retrieval proves availability. A real assistant's choice to load a guide is a separate evaluation.

## Concurrency and lifecycle

- Exercise [Decision 10](adr/0010-admission.md) with a persistent limit of one and room for multiple requests. Admit an HTTP session. Overlap two requests within it, close a stream and reuse the session. Assert one persistent slot throughout. Refuse both a new HTTP initialization and a stdio connection. Delete the session, admit stdio, verify the reverse exclusion, then close stdio and retry HTTP. Repeat with idle expiry using a controlled clock.
- At full persistent capacity admit a stateless request in mixed mode. Exhaust the request limit across transports. Refuse excess work while preserving admitted connections, cancellation, status and stop. Release request capacity on success, error and disconnect. Verify outstanding backend work remains tracked separately.
- Split initialization across invalidation. Reject the old request before creating a session, then accept a fresh one. Keep overlapping calls alive through idle expiry. Let quiet established stdio survive HTTP expiry when configured and test a delayed first frame independently.
- Accept two validated streams and open them in reverse order. Verify each target at dispatch. Follow a modern discovery probe with legacy initialization on one stream. Count one connection and check observer cleanup for each discarded SDK instance.
- Race clients to a limit of one, then a larger limit, including mixed transports. Verify two sessions from one application occupy two slots. Verify one close notification when deletion, expiry and shutdown race. Pause initialization, close a client during setup and fail a factory. Assert no over-admission or leaked reservation. Check once-only hooks on duplicate close events and capacity reuse after disconnect, expiry and crashes.
- Use two synthetic backend models. In one, serialize work per client while different clients overlap. Retire idle resources and reopen on demand. In the other, share one resource across clients. Close one during work and confirm another can still use it. Assert connection, resource and operation counts independently at each step. Bind two clients to workspace X and a third to Y. Revoke Y and verify that its client cannot silently reach X. Keep X available to its authorized clients.
- Simulate failure before dispatch, response loss after a recorded write, an interrupted batch and a late reply after reconnect. Verify the dispatch counter never increments twice, confirmed steps remain visible and uncertainty survives cancellation. Reject stale scope on both transports.
- Exercise first launch, consent refusal, locked credentials, retry, quiet relaunch, menu-only launch, duplicate open, stop while UI remains, explicit restart and quit. Inject bad runtime paths, occupied ports, stale socket, wrong owner, handshake timeout, partial bind, child crash, pipe EOF, parent death and hung cleanup. Require bounded termination and no adopted foreign process. A delayed event from an older child must not mark a replacement ready.
- Feed a synthetic child private configuration before readiness. Split the marker across writes, send event bursts and an ongoing command, stop during startup, then restart. Verify bounded diagnostics, stale event rejection and no private data in logs or process arguments.
- For [Decision 11](adr/0011-ownership.md), race launches and reopen the original Lucerna window with its worker stopped. Keep duplicate ownership distinct from unsafe storage. Race Tabula's server against a configuration writer, permit editing after stop with the UI open and test owner death. Only the new owner may remove a stale socket. Preserve unrelated files. Exercise Swift and Node contenders in both orders for a proposed common primitive. Require old/new contention and rollback in each consumer before replacement.

## Client configuration

Use synthetic TOML and JSON documents containing both products' entries and a third unrelated server. Round-trip generated commands with empty arguments, quotes, backslashes, spaces and Unicode. Test drive and UNC paths, absolute overrides, invalid relative overrides and case behavior. Check real host semantics separately.

For any writer, exercise missing, matching and differing entries, idempotent configure, explicit replacement and removal. Preserve unrelated settings, TOML comments, exact numeric literals and byte-order marks. Refuse invalid encoding, duplicate keys, wrong shapes, unsafe links or ownership, read-only files and changed snapshots. Interrupt backup, temp write, sync, rename and verification. Assert the original or concurrent editor's version survives pre-commit failure. After an uncertain commit, verify file usability and report recovery without overwriting intervening edits. Check backup privacy and cleanup.

## Installed application gate

Use a clean native runner distinct from the packaging job where possible. Supply reviewed artifacts, expected hashes and an external test harness. The harness may have its own dependencies. The installed process must run without the checkout, development servers, system Node, npm or build tools.

1. **Check inputs.** Match commit, version, target and checksums to the retained candidate. Verify format, metadata, expected filenames, nested executables, signatures, resources, license and third-party attribution. Reject private files, session material, build paths, unexpected dependencies and unreviewed extras. On Mac verify the DMG, mount read-only, check app, volume icon and Applications link. Never write through that link.
2. **Install and remove the source.** Copy to a disposable Applications directory on Mac preserving symlinks, eject and verify the installed signature. For other platforms run the selected installer in an isolated target and make the installer and build tree unavailable. Resolve launch paths from installed metadata. Use a working directory outside the product.
3. **Observe first launch.** Start the shipped executable, verify expected window or tray state and ensure a duplicate instance cannot satisfy the check. Preserve consent gates. Check an unconfigured profile before configuring fixtures. No real credential lookup, browser sign-in or live connection.
4. **Prove readiness.** For consumers that require a verification mode, first test that a non-disposable profile or access to real credentials causes refusal under [ADR 0003](adr/0003-installed-evidence.md). Use synthetic negative fixtures only. Require a positive ready event or status matching this launch and its owned child within a deadline. Verify the bundled executable paths. Connect through the installed registration, use the appropriate protocol opening, list, perform a safe synthetic call or expected signed-out rejection, and disconnect. Where HTTP MCP is supported, confirm it is unavailable by default, then enable it with disposable credentials and test authorized and rejected calls. For enabled stateful transports, initialize an installed session, reuse it across calls, terminate it and verify that further use fails. Test each enabled per-request generation through a second successful call and confirm rejection of disabled modes. Never count a separately spawned server as evidence of shell ownership.
5. **Exercise shutdown and recovery.** Stop from the shell, confirm listeners close and the UI remains available. Reopen without restarting a deliberately stopped server. Restart, reconnect, quit, confirm owned descendants exit and probe that endpoints are released. Repeat an abnormal exit and subsequent launch.
6. **Replace.** Test same-build replacement with a stale-file marker outside signed execution checks. Separately install a verified prior release when available, seed synthetic external settings and registrations, stop it and replace the whole app with the candidate. Remove installation media again. Repeat launch and MCP, verify new version, preserved settings and absence of obsolete files. Record exactly which version pair ran. A first release without a predecessor gets replacement evidence only.
7. **Remove and inspect.** Exercise the documented uninstall route. Verify retained user data follows product policy and no running helpers remain. Run the coexistence scenario below. Report all skipped steps.

| Product-specific proof | Keep in the consumer |
| --- | --- |
| Mysterium | Verify onboarding stops before Keychain and exercise substitute secrets in a clean profile. Check quiet and locked states, relay, two clients, signed-out tool error, optional HTTP, offline Chromium, viewer assets, browser cancellation and bundle integrity after launch. Preserve Finder layout checks. |
| Concordium | Check installed registration pin, owner PID, both client files, fake workspace and upgrade marker, retained simulated pairing, bundled CLI, native addon and document reader. Use the matching module ZIP and manifest with a simulated tab. Verify product/build/module versions, guides and aliases after replacement. |

### Coexistence and removal

Start with Lucerna and Tabula, using different framework pins as soon as two versions exist. Repeat separately with approved packaged products in a consumer integration environment. Start both in one disposable user account with separate profiles and the same synthetic AI client files. Connect to each simultaneously. Assert distinct endpoints, keys, child ownership and scope. Reject cross-app credentials where applicable. Stop, upgrade, restart and remove A while B continues answering requests. Verify B's configuration, credentials and registrations remain usable and unchanged. Reverse roles. Preserve unrelated entries, including manually edited entries on removal.

## Release automation

[Decision 2C](architecture.md#package-distribution) selects GitHub Release assets for JavaScript and TypeScript. [Amended Decision 6B](adr/0015-swift-source-archive.md) adds the build-only Swift source archive to the same release. The automation below is proposed for Artificium's own dependencies. Consumer release procedures remain independent.

1. **Check source.** Read-only PR jobs use reviewed action pins, locked installs and fresh runners. Check privacy, dependency changes, license coverage, compilation, tests and generated diffs where applicable. Require a reviewed `dev` to `main` release PR with version, compatibility, upgrade and rollback notes. Keep publication privileges away from PR code.
2. **Prepare once.** Check every framework package in the release against the same SemVer version. Bind version, lock digest, candidate commit and tree, toolchain, workflow attempt, artifact ID, file inventory and hashes. Inspect nested contents. Use short-lived, access-appropriate candidate artifacts. Preserve only the [qualified reference baseline](#reference-installer-retention) for future installer comparisons. Reject unexpected files or absent notices.
3. **Qualify the retained bytes.** Install the packed archives in clean fixtures with install scripts disabled. Verify public imports and dependency resolution without sibling checkouts or workspace links. Before accepting a dependency between packages, install the entire packed graph in isolation and fail on unresolved sibling names or local paths. Build Lucerna and Tabula against those archives and, once available, run the [Swift package checks](#swift-package-checks) on the same source tree. Run the applicable native verification for runtime or desktop work. Where an installer is being qualified, run the gate above on the same bytes. Document tested targets, failures and skips. No consumer service credentials or signing identities in ordinary CI.
4. **Approve and promote.** Require maintainer review of results and exact artifact digest. Verify the merged release tree matches the approved source tree and record both commit IDs. A change of candidate head, changed tree, expired artifact or changed bytes requires fresh qualification. Never use a rebuild as a substitute. Treat public tagging as Swift publication once the package exists. Require explicit approval before pushing that tag. GitHub Release publication and consumer upgrades require separate authorization.
5. **Publish only when separately authorized.** Restrict write access to that operation. Check repository, ref, version, destination and existing tags or files. Verify the public tag resolves to the approved release commit. Include the approved Swift source archive in the release assets. Attach the verified `.tgz` files and checksums to the release draft without rebuilding. Verify release immutability is enabled before publishing. Download the staged draft and compare all eight assets (build, desktop, server and clients tarballs plus their SHA-256 sidecars) to the retained bytes. Omit the reference DMGs and review bundle. Halt on conflicting content. Resume only missing draft uploads. Verify anonymous downloads against approved hashes and test the versioned asset URLs with a fresh lockfile and `npm ci --ignore-scripts` in a disposable project. Build the SwiftPM product from the installed source dependency. Never move tags or overwrite published packages. Omit npm registry publication.
6. **Recover.** Freeze further promotion on mismatch. Leave consumers on their last working pins or revert the affected adoption and lock. Document recovery and issue a corrected newer version through the same gates. Test the automation with fake artifact stores, changed heads, wrong hashes, expired approvals, interrupted publication, a visible Swift tag with missing release assets and conflicting versions.

**Local release checks stay separate.** Mysterium's signed-in read-only candidate suite and clean-Mac Keychain and login checks require explicit scope. Concordium's licensed Foundry, GM/player, Setup URL and native update checks do too. Keep real client behavior, downloads with quarantine, first-open trust prompts and credential persistence distinct from CI simulations. Never infer permission for live work or product publication from a framework change.

**Evidence record.** For each run record repository, commit/tree, artifact digest, target OS and CPU, toolchain, prior version if used, test entry point, readiness observation, MCP routes, shutdown and cleanup result, skips, unresolved risk and approval state. Retain only sanitized evidence. A release summary must distinguish source checks, simulations, native builds, installed runs and separately authorized live checks.
