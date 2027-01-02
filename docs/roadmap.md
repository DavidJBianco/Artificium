# Artificium roadmap

**First macOS candidate.** The [PRD](PRD.md) and linked decision records cover Decisions 1–18. Platform order and portability are settled. The Windows and Linux targets are provisional. The [inventory](inventory.md) covers two pinned consumer revisions. Following the [reference-first decision](adr/0008-reference-first-draft.md), both consumers completed [local migration trials](#4-verify-two-independent-adoptions). The next gate is [release qualification](testing.md#release-automation). Consumer changes and releases require separate authorization.

## Maintainer decisions

Decision 1 establishes what to prove first. Decisions 2 and 3 cover packaging and native qualification. Decisions 4 and 5 cover the SDK and connection model. Decision 6 establishes the Swift package strategy. Decision 7 covers future platforms. Decision 8 records the original wire policy. Decisions 9–16 govern the revised host, desktop ownership and adoption criteria.

| Decision | When | Question | Outcome or recommendation |
| --- | --- | --- | --- |
| 1 · Accepted | Pilot selection | Which extraction and test applications come first? | Trial Node runtime staging in Lucerna and Tabula before either real product. See [ADR 0001](adr/0001-runtime-staging.md). |
| 2A · Accepted | Package structure | How should we divide the framework? | Multiple focused packages introduced as needed, beginning with build tools. |
| 2B · Accepted | Version policy | How should packages be versioned? | Unified Semantic Versioning across Artificium packages. Each application upgrades independently. |
| 2C · Accepted | Distribution | How should consumers obtain JavaScript and TypeScript packages? | Use [local archives for trials and immutable GitHub Release assets for adoption](architecture.md#package-distribution). Defer npm registry publication until a demonstrated need arises. |
| 3A · Accepted | Initial target | Which Macs? | macOS 15 and later on Apple Silicon. Verify macOS 15 and 26 natively. |
| 3B · Accepted | CI coverage | Which jobs and when? | [GitHub-hosted CI](testing.md#ci-matrix) on all three operating systems, with native Mac builds on code PRs and installed tests on relevant changes and every candidate. |
| 3C · Accepted | Startup | How can CI verify readiness without credentials? | Normal synthetic startup for Lucerna and Tabula. Allow [strictly isolated consumer verification](adr/0003-installed-evidence.md) where needed. |
| 3D · Accepted | Signing | Who owns the signing policy? | Use ad hoc signatures and verify both reference apps. Each consumer controls production signing and notarization. |
| 4 · Accepted | SDK baseline | Which SDK majors will Artificium support? | [TypeScript MCP SDK v2 only](adr/0002-sdk.md), with optional MCP Apps v2 and no v1 compatibility layer. Keep protocol revision changes separate. |
| 5 · Extended | Client limits | What counts as one persistent client? | [Original model](adr/0004-stateful-http.md). Decision 10 retains one slot per stdio connection or stateful HTTP session. |
| 6A · Accepted | Swift distribution | How should apps obtain native code? | [Swift Package Manager](adr/0005-swiftpm.md) with source distribution. |
| 6B · Accepted | Swift versioning | Where does the package live? | One Swift package and unified SemVer tags. Use the [pinned source archive](adr/0015-swift-source-archive.md) until a stable SwiftPM release passes the [direct Git checks](#switch-swiftpm-to-direct-git-resolution). |
| 6C · Accepted | Swift products | Can apps use behavior with their own views? | Yes. `ArtificiumDesktop` stands alone. Add `ArtificiumUI` when shared SwiftUI controls justify it. |
| 6D · Accepted | Native adoption | When should the builds change? | Use SwiftPM in Lucerna and Tabula first. Change consumer builds only when shared behavior or maintenance benefits justify the change. |
| 7A · Accepted | Platform order | Which desktop port follows macOS? | [Windows, then Linux](adr/0006-platform-order.md), prioritizing the expected Windows audience. |
| 7B · Accepted | Target matrix | Which OS versions and CPUs guide planning? | Use Windows 11 x86-64 and Ubuntu 24.04 LTS x86-64 as provisional targets. Finalize each when its port begins. |
| 7C · Deferred | UI toolkit | Native or cross-platform? | Prefer native toolkits. Compare both approaches at the relevant milestone. Retain the native Mac interfaces. |
| 7D · Evaluate | Packaging and parity | Which installers, trust model and feature commitments? | Assess each port against the [installed application gate](testing.md#installed-application-gate) and [product dependencies](inventory.md#porting-risks). No feature exception is approved. |
| 7E · Accepted | Portability | When does cross-platform work start? | Design portable code and test it on all three hosts from the first extraction. Build native integrations as each milestone begins. |
| 8 · Superseded | Initial wire policy | What did the first draft serve? | [Both stdio generations and session HTTP](adr/0007-protocol-compatibility.md). Decision 9 replaces the HTTP restriction. |
| 9 · Accepted | Protocol compatibility | Can both generations run together? | [Yes, on one endpoint](adr/0009-mixed-mcp.md). Route through SDK v2 and retain working integrations when upgrading. |
| 10 · Accepted | Admission | What does each limit count? | [Separate persistent connections and concurrent requests](adr/0010-admission.md). Keep backend policy local. |
| 11 · Accepted | Ownership | What needs exclusive access? | [Separate application and server ownership](adr/0011-ownership.md). Prove interoperability before migration. |
| 12 · Accepted | Transport selection | Which combinations are valid? | [Independent stdio, legacy session policy and modern HTTP](adr/0012-transport-selection.md). Preserve each product’s existing HTTP semantics. |
| 13 · Accepted | Lock compatibility | Must both products use the same primitive? | [Allow different mechanisms](adr/0013-lock-compatibility.md) with shared acceptance tests. |
| 14 · Accepted | Maintenance | Must every component replace code in both apps? | [Consider consistency and maintenance together](adr/0014-maintenance.md). |
| 15 · Accepted | Admission | Can a consumer disable ceilings? | Set individual limits to `false` while retaining counters, deadlines and upload bounds. |
| 16 · Accepted | Guides | How can apps preserve custom tool contracts? | Share checked retrieval and allow application-defined schemas and responses. Keep the generated shorthand. |
| 17 · Deferred | Distribution | When should we publish? | Use local packages while porting. Require approved release assets before either application ships with Artificium. |
| 18 · Accepted | Client configuration | What should both apps share? | [Optional automatic configuration](api-guide.md#automatic-client-configuration) for Codex, Claude Desktop and Claude Code projects. Keep consent, transport policy and credential delivery in each app. |

## Delivery gates

### 0. Review evidence and scope

- [x] Record revisions, compare product flows, identify coverage gaps and outline rollback.
- [x] Select Lucerna and Tabula for the first staging trial.
- [x] Select focused packages and unified Semantic Versioning.
- [x] Select GitHub Release assets for JavaScript and TypeScript packages.
- [x] Decide the native target, CI coverage, startup isolation and signing responsibilities.
- [x] Select SDK v2 as the sole supported major.
- [x] Establish the first draft’s combined persistent limit for stdio and session HTTP.
- [x] Select SwiftPM source distribution, unified tags, independent behavior and UI products, and reference apps first.
- [x] Prioritize macOS, Windows and Linux in that order and design for all three from the outset.
- [x] Set the MCP protocol policy independently of the SDK version.
- [x] Refresh the [consumer baselines](inventory.md#evidence-and-limits) and confirm both packagers still stage the same Node archive.
- [x] Recheck for drift at implementation start. Scope framework work separately from consumer changes, tagging and publication.

### 1. Prove staging in both reference applications

- [x] Start with the [proposed layout](architecture.md#proposed-repository-layout), Node 24 and npm workspaces. Document locked setup, builds, offline tests and native checks with the first executable component.
- [x] Enable [CI incrementally](testing.md#ci-matrix). Prove hosted menu and window assertions on both Mac versions with minimal shells before expanding the desktop work.
- [x] Establish the [minimal Lucerna and Tabula applications](architecture.md#reference-applications). Each builds independently and owns its executable, settings and server. Use an independent SwiftPM manifest, a bundled Node relay and SDK v2 over stdio in each. Tie each feature to a framework requirement and test. Keep shared Swift library extraction for the desktop phase. Share synthetic fixtures and test drivers.
- [x] In Artificium alone, define two synthetic layouts, one archive contract and failure fixtures. Include unrelated symlinks like those in the real archive.
- [x] Run portable checks on macOS, Windows and Linux without Apple tools. Exercise unsupported runtime targets explicitly while only macOS staging is available.
- [x] Demonstrate the [staging checks](testing.md#runtime-staging) from a clean checkout and from the packed dependency on Node 22 and 24. Test a pin change without changing product code in the library.
- [x] Package each reference app with the staged runtime, apply ad hoc signatures and verify them. Pass the [reference application checks](testing.md#reference-application-checks) on macOS 15 and 26, then test both apps together. Replace one while the other serves MCP and reverse roles. Retain a [qualified baseline](testing.md#reference-installer-retention) for upgrades.
- [x] Compare total code, transitive dependencies, pin maintenance, packaging time and new failure paths with the short local scripts. Reject the extraction if it merely moves a few lines behind more glue.

**Exit** — Require the complete pilot CI matrix. Both layouts pass staging checks. Both installed apps demonstrate readiness, MCP, shutdown, replacement, coexistence and independent removal. Record missing prior-version evidence explicitly. No consumer builds or publication are needed for this proof.

**Maintenance decision for every extraction.** Compare ongoing implementation, dependencies, CI, release and upgrade costs with the duplication and verification effort removed. Record the evidence per adoption. Keep useful optional components independently selectable.

### Pilot cost and recommendation

**Keep the scope narrow.** Both local trials retained the build-only helper. Its value is one tested rule for archive selection, strict signature checks and a bounded version, CPU and OS probe. The framework owns the verifier so callers cannot accidentally skip it. The application still chooses the version, digest, cache, override policy, layout and final signature.

- At the [inspected revisions](inventory.md#evidence-and-limits), the matching blocks are five lines in Mysterium and six in Concordium. A call and placement of the verified files can cost about as much code. Mysterium gains a runtime probe and Concordium gains a second digest check on the actual snapshot extracted. Both gain the same rejection and cleanup tests.
- The pilot adds 117 lines of library JavaScript and one pinned build dependency, `tar`, with no further production dependencies in this lock. Neither ships inside the apps. New costs include reviewing archive reader updates, maintaining package pins and releases, provisioning npm metadata and holding a bounded expanded archive in memory. The reference apps and installer tests can exercise later work even if this helper is retired.
- On one Apple Silicon macOS 27.2.1 host with Node 24.24.0, three warm local archive trials took 1.11–1.17 seconds with system tar and 1.11–1.34 seconds with the helper. Both timed hashing, staging, signature verification and a runtime probe. Example builds including Swift and DMG creation took roughly 12–17 seconds each. These are local observations. Comparable long-term product maintenance costs remain unmeasured.
- Reassess the dependency and upgrade costs after the first shared fix. The first pair uses one framework pin and same-build replacement. Prior-version upgrade and unequal-pin coverage remain unavailable.

### 2. Prove the server boundary

- [x] Review the initial session-only restriction and adopt [mixed protocol support](adr/0009-mixed-mcp.md) for the next draft.
- [x] Extend Lucerna with an isolated worker and MCP Apps v2 viewer. Extend Tabula with a shared backend simulator, dynamic capabilities and guides. Exercise both over stdio and opt-in stateful HTTP. Run Tabula headlessly for the standalone proof. Verify the [v2 dependency and protocol contracts](testing.md#protocol-and-discovery) before exposing shared SDK types.
- [x] Fix invalidation during setup and expiry during calls. Separate stdio and HTTP timeouts. Preserve per-stream bindings and clean up superseded SDK instances.
- [x] Unify guarded HTTP routing in standalone and embedded modes. Cover both token formats, configurable input sizes, named routes and simultaneous protocol generations. Keep bridge upgrades independent.
- [x] Preserve inferred tool inputs. Separate name and URI checks from file readers. Keep specialized tools and viewer validation in applications.
- [x] Demonstrate static and changing availability, tool/resource parity, no speculative guide loading, viewer extension access and stale-call refusal.
- [ ] Prove [independent connection and request limits and cleanup](testing.md#concurrency-and-lifecycle) in both reference apps with one and many clients, overlapping calls, idle expiry and lost responses.
- [ ] Before introducing any cross-package dependency, prove the full graph installs from packed inputs without workspace links or unpublished registry names.

**Exit** — The example runs independently. Apply [Decision 14](adr/0014-maintenance.md) to each helper. Keep browser, pairing and mutation policy local.

### 3. Prove desktop behavior before sharing views

- [x] Build Lucerna and Tabula with the same pinned SwiftPM product and independent views. Compare integration costs in both local trials.
- [ ] Revisit net maintenance costs after the first shared upgrade, including release and verification work.
- [x] Exercise start, stop, failure and restart in the Swift harness. Verify reopen and owner death in installed fixtures. Preserve event-driven and polling designs in the product trials.
- [x] Exercise private startup data and ongoing commands in Lucerna and status polling in Tabula. Preserve child-specific errors, bounded teardown and readiness through split messages.
- [x] Exercise Lucerna’s application owner and Tabula’s separate server and writer lock. Test SQLite contention and owner death with an independent writer.
- [x] Check contention, endpoint handoff and rollback in local product trials. Keep the existing ownership primitives where a replacement would break compatibility.
- [x] Preserve copyable registrations and exercise the same automatic editor in both installed fixtures. Check conflicting edits, private backups and recovery.
- [ ] If justified, trial one optional `ArtificiumUI` status control in each existing layout. Evaluate accessibility and independent replacement. Treat pages, layouts and family styling as separate later decisions.

**Exit** — Both apps retain familiar startup, stopping and setup behavior, can run with their original views, and pass installed tests independently. If the maintenance case fails, retain the existing consumer builds and document the result.

**Draft assessment.** Both examples exercise the TypeScript host, shared catalog, Swift supervisor and registration generation. These could replace duplicate session maps, guards, profile locking, process shutdown and command encoding. Each product still owns backend operations, secret storage and UI. The extra SDK adapter, SwiftPM resolution, type checks and native fixture jobs are continuing costs. Both apps now exercise shared TOML and JSON editing with disposable profiles. Keep controls local until shared presentation earns its cost. See [current evidence and gaps](testing.md#draft-coverage).

### Follow-up from the local trials

- [x] Release stdio request and subscription capacity on cancellation. Exercise repeated and cross-client cancellation, HTTP input saturation and recovery.
- [x] Offer explicit opt-outs for the three concurrency ceilings. Keep the input budgets separate.
- [x] Generate copyable coding-client registrations for stdio and opt-in loopback HTTP. Test formatting with synthetic settings.
- [ ] Verify each target in real clients separately. Preserve existing registrations and show the affected scope before applying changes.
- [x] Test slow and stalled output independently of inbound size. Verify a recovering reader, bounded cleanup and unaffected peers.
- [x] Extend checked guide reads for custom lookup IDs, schemas, annotations and output. Prove lazy resource parity, refresh and revoked access in Tabula.
- [x] Verify extensible output schemas with a validating client and exercise validation after a simulated write.
- [x] Provide a Make-driven SwiftPM adoption fixture and test stop during startup, stale callbacks and owner death overlapping endpoint handoff.
- [x] Preserve empty custom resource descriptions and test the fallback case with both protocol generations.
- [x] Exercise a verified external stop, a stale acknowledgement and a cooperative deadline with pending work. Preserve the default shutdown policy.
- [x] Check Swift copy snippets against the TypeScript editor and package the same pinned Swift sources for both examples.
- [x] Retest the revised supervisor, guide parity and build-only Swift package in the consumers.

### 4. Verify two independent adoptions

Both applications tested the same four archives from `aa44a34` on Apple Silicon macOS 27.2.1. These were local, uncommitted trials against Concordium `32ed4dc` and Mysterium `83aefb9`. Each verified offline installation, installed startup, replacement and rollback independently. The [Concordium](concordium-migration.md) and [Mysterium](mysterium-migration.md) briefs remain the procedures for repeating those checks.

Both selected the staging helper, MCP host, client editor and build-only Swift source archive. Mysterium removed its manual Swift export and retained the default escalating supervisor, application lock identity and event stream. Concordium removed its fallback for empty guide descriptions and adopted cooperative supervision with a four-second delay notification. Its extra code verifies stop receipts and waits for pending writes. That work belongs with the application that can authorize a stop and determine when a write finishes. Both applications treat an unsolicited successful exit as a failure. Keep automatic HTTP setup deferred until each product can supply credentials independently.

| Trial | Replace and retain | Evidence before moving on |
| --- | --- | --- |
| Concordium | Replace the verified stage inside `scripts/package-macos.mjs`. Retain acquisition policy, CLI bundle, notices, native helpers, ZIP and manifest identity. | Lock the candidate, verify source and companion checks, install DMG with matching module, exercise previous-version upgrade, simulated GM and shutdown. Restore the original helper and lock and repeat. |
| Mysterium | Replace the matching block in `scripts/package-desktop.mjs`. Keep the archive override, embedded Go helper, release metadata, Playwright, viewers, generated output and Finder layout. | Verify offline tests and generated diff, welcome gate, controlled server launch, both transports, replacement and Chromium from the installed copy. Repeat with original script and lock. |

Continue local porting with verified archives and isolated trial locks. Keep machine-specific pins out of shared commits. Before releasing a consumer, pin the approved GitHub Release asset URL, review the lockfile and verify a clean install. Compare a pre-change build against the candidate with the same product inputs. Check semantic contents and signatures rather than requiring byte-identical separately built DMGs. Run the [coexistence check](testing.md#coexistence-and-removal) with unequal pins as soon as two framework versions exist. Record any unavailable comparison.

**Exit** — Each adopted component passes consumer checks, preserves supported integrations and can roll back without changing the other product. Record measured maintenance impact. Defer a failed extraction independently.

- [x] Verify offline SDK and viewer compatibility, staging, native builds and installed checks against each local baseline.
- [x] Test each product’s selected transport policy. Preserve Mysterium’s session isolation and 12 persistent slots. Check stateless legacy and modern HTTP against Concordium’s shared backend.
- [x] Confirm clean builds without sibling sources and rehearse rollback to each prior trial.
- [ ] After separate approval and publication, replace local archives with immutable pins. Qualify both products in clean CI on macOS 15 and 26 and test real version upgrades. Keep live verification and release approvals separate per application.

### Optional macOS presentation experiment

- [x] Compare both consumers and prototype [independent native views](family-ui.md). Offer the optional UI product through the same verified Swift archive.
- [x] Trial [shared panels](api-guide.md#shared-panels) for AI client setup, appearance, setting tips and About. Keep file changes and consent app-owned.
- [x] Obtain creative approval for the fifth trial, including automatic setup, About and the shared license sheet.
- [ ] Qualify both adoptions and confirm keyboard and assistive technology behavior on supported systems.

### 5. Deliver Windows, then Linux

At the start of each port, confirm or revise its provisional OS and CPU target, then select the native CI and desktop test environment. Compare toolkit options, evaluate installer and update trust, and review [porting risks](inventory.md#porting-risks) against the [platform boundaries](architecture.md#platform-boundaries). Record supported features and unresolved gaps for each consumer.

- [ ] **Windows follows macOS.** Verify child process cleanup, private IPC, file access controls, credential storage, path and locked-file behavior. Test the shell, bundled runtime, browser, native addon and document support. Qualify the installer, upgrade, repair where offered and removal.
- [ ] **Linux follows Windows.** Select distributions and desktop environments. Verify process ownership, private IPC, configuration locations, secret access and tray behavior. Check runtime and browser dependencies, native addon and document support. Qualify installation, upgrade and removal for each claimed combination.

**Exit for each port** — Pass the [native port checks](testing.md#native-port-checks) in Lucerna and Tabula, then qualify each consumer independently. Record any feature-gap decisions before claiming support.

## Switch SwiftPM to direct Git resolution

This change can proceed independently of the platform ports. Current releases can use the verified `artificium-desktop` archive.

- [ ] When an official stable Swift toolchain includes the [SwiftPM fix for SHA-256 Git repositories](https://github.com/swiftlang/swift-package-manager/pull/10900), verify that the toolchain is available to developers and native CI. Skip development snapshots.
- [ ] Run the [revision and tag checks](adr/0015-swift-source-archive.md#qualifying-direct-git-resolution) on both supported macOS targets. Build Lucerna and Tabula from clean checkouts, verify `Package.resolved`, and repeat the installed tests.
- [ ] Switch each adopting consumer independently to the exact Artificium release tag. Verify upgrades and rollback before retiring the archive from future releases. Keep previously published archives available for older pins.

## Release discipline throughout

Use work branches and reviewed PRs to `dev`. Reserve `dev` to `main` for releases. Follow the [release checks](testing.md#release-automation) for every version and document compatibility, upgrades, rollback and skipped checks. Treat a public version tag as publication of the Swift source. Explicitly authorize that step, GitHub Release publication, consumer pin changes and product releases separately. Revisit the maintenance comparison after the first real shared fix. If updating two consumers plus the package costs more than the duplicated fix, simplify or retire the helper.
