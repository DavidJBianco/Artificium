# Artificium product requirements

**Status** — Requirements and accepted architecture decisions through Decision 18 (distribution remains deferred), including mixed MCP support, admission and ownership. Windows and Linux targets are provisional. Detailed milestones remain proposals unless explicitly accepted. This document describes intended behavior. It makes no claim of shipped platform support.

## Purpose

Artificium helps developers build desktop companion applications that expose tools, skills and resources to local AI clients through the Model Context Protocol (MCP). Mysterium and Concordium are the first consumers. Both already maintain similar macOS app shells, local servers, client setup flows and packaging scripts.

The goals are consistent behavior across applications and lower combined maintenance costs. Users should recognize the same client setup choices, status meanings, overload messages and recovery steps across companions. Each application retains its own workflows and presentation. A shared fix should be testable once at the framework boundary and adoptable independently by each application. Keep product-specific work local when extracting it would make either product harder to change.

## Who benefits

- **Application maintainers** can add a capability once and reuse the mechanics for validation, discovery, delivery and testing. They can upgrade one application while the other stays pinned.
- **Desktop users** can install, run, update and remove either app independently. Adoption should preserve their existing settings, sign-in flows, client registrations and familiar screens.
- **AI clients** can discover available operations, understand prerequisites and retrieve relevant guidance without loading the entire skill library.

## Accepted decisions and requirements

### 1. Keep applications independent

Ship Artificium as versioned dependencies incorporated into each product at build time. Each product owns its executable, server process, runtime resources, settings, credentials, endpoints, registrations and release cycle. Users install each app normally. There is no separately installed framework, common daemon or runtime dependency between apps.

**Acceptance** — Both apps can run simultaneously on different framework versions. Restarting or removing one leaves the other's server, credentials and client registrations intact.

### 2. Keep domain knowledge in the applications

Applications own their tools, resources, skill content, authentication workflows, permission decisions, specialized screens, integrations and mutation safeguards. The framework can provide common primitives such as credential storage and connection status. It must work without knowledge of D&D Beyond, Foundry VTT or any particular game system.

**Acceptance** — A standalone example built from the public packages can expose a typed tool, a Markdown skill and a resource without either consumer checkout, an external account or any game-specific dependencies.

### 3. Extract proven common behavior

Compare real workflows and tests before selecting an implementation. Favor narrowly scoped helpers with clear inputs and outputs. Keep both consumer release processes independent. Each adoption should identify the behavior it aligns, any code it replaces, the tests that stay in the app and a practical way to roll back.

**Acceptance** — [Decision 14](adr/0014-maintenance.md) weighs consistency and verification coverage alongside total maintenance cost, including shared verification, dependencies, upgrades, release and rollback. Components can be adopted independently. Narrow or retire a helper whose costs outweigh the benefit.

### 4. Separate behavior from visual design

The desktop layer should support startup, shutdown, server supervision, status reporting, preferences and AI client setup independently of presentation. Preserve Mysterium’s dashboard and Concordium’s sidebar during migration. Apps may adopt reusable components, pages, layouts and themes individually. A later family design system can share interaction patterns, spacing, typography and accessibility conventions while preserving individual icons, colors and identities.

**Acceptance** — Each app can use shared behavior with its existing views. Adopting a shared status component or connection panel does not require a new window layout or a coordinated redesign.

### 5. Build on the official MCP SDK

Use the [official TypeScript MCP SDK v2 only](adr/0002-sdk.md) for protocol handling. Artificium provides no v1 compatibility layer. Use MCP Apps v2 for optional viewers. Provide thin TypeScript helpers and allow direct SDK access for advanced capabilities. Follow [Decision 9](adr/0009-mixed-mcp.md). Serve both MCP generations concurrently over stdio and on one optional authenticated loopback HTTP endpoint. Support session-based 2025-11-25 and per-request 2026-07-28 HTTP through the SDK. [Decision 12](adr/0012-transport-selection.md) allows independent stdio, stateful or stateless older HTTP and modern per-request HTTP. Restrict protocols where state or identity requires it. Preserve working client integrations across SDK upgrades unless the maintainer approves a specific regression. Preserve host and origin validation, existing client commands, public tool names, schemas, results, errors and resource URIs during migration.

Under Decision 18, offer copyable settings and optional automatic configuration with explicit review per client. Default to stdio. Allow authenticated loopback HTTP for compatible coding clients when enabled by the product. Keep scopes separate and give users control over transport changes and removal. Preserve unrelated settings. Detect malformed configuration and conflicting edits before writing. Keep secrets out of diagnostics.

**Acceptance** — A local test client can connect, discover, invoke and disconnect for each supported transport and revision. Require initialization only for revisions that use it. Invalid inputs produce actionable errors. Unauthorized HTTP requests fail. Updating one registration preserves other entries and a failed update leaves the original file usable.

### 6. Define capabilities once and advertise them consistently

Use application-owned definitions to drive tool registration, validation, descriptions, annotations, resource metadata, packaging and discovery. Support static and context-dependent availability. The application decides what is available and enforces permissions when a request executes.

Expose short skill descriptions and loading criteria. Deliver full guides on demand through tools and MCP resources where supported. Under Decision 16, share availability checks and retrieval while allowing each application to specify its own lookup IDs, resource names, schemas and replies. Keep the generated guide shorthand. Accommodate existing operations such as `get_skill` and `describe_capabilities` without imposing their names on every product. Allow concise server instructions and optional prompts. Preserve application extensions such as interactive viewers. Clients vary in which mechanisms they use.

**Acceptance** — Detect duplicate identifiers, broken references and missing packaged guides. A synthetic client can discover a guide, retrieve the same content through the advertised routes, and complete an unrelated task without fetching it. After a context change, stale access is rejected. Discovery and retrieval agree for clients with equivalent capabilities and permissions.

### 7. Share connection mechanics and leave resource policy local

[Decision 10](adr/0010-admission.md) separates persistent connections and concurrent requests. Each stdio connection or initialized HTTP session occupies one persistent slot. Requests across all transports share an independent request limit. Decision 15 lets applications disable individual connection, request or stream ceilings explicitly. Keep accounting and input bounds active. Stateless HTTP has no durable client slot. Applications requiring strict persistent admission can restrict transports. Provide identity appropriate to each lifetime, hooks, status, independent timeouts and bounded cleanup. Applications own backend capacity, sharing, scheduling and recovery.

Mysterium uses isolated browser contexts under one account. Concordium supports multiple clients sharing one paired GM tab. These are consumer requirements for compatibility tests. Framework code must remain unaware of those domain objects.

**Acceptance** — Test each limit at one and above one, including overlapping session and stateless calls. At persistent capacity, refuse new connections and sessions. Allow existing sessions to issue overlapping calls within the request budget. Reclaim capacity after stdio disconnect, HTTP session termination or idle expiry. Verify cleanup after abnormal termination. Closing one client must not invalidate a shared resource still needed by another. A lost response must not cause an automatic retry of a write.

### 8. Test first with Lucerna and Tabula

Maintain two small, independently buildable reference applications in Artificium. Lucerna is a personal document library with isolated client contexts. Tabula is a collaborative workspace with a shared simulated backend. Each uses only public Artificium interfaces, synthetic data and local services. Share test infrastructure and keep each application's identity, executable, resources and state independent. Exercise both generations simultaneously in each app. Use focused fixtures for additional failure cases. Add an installable example only when a distinct end-to-end requirement justifies another build and installer.

Start with minimal native shells and use Node runtime staging as the first shared extraction. Map each [reference application](architecture.md#reference-applications) feature to a framework requirement and a verification scenario. Keep consumer-specific functionality and tests in the products. Verify them before requesting builds of either product. Mysterium and Concordium retain their own adoption and regression checks.

**Acceptance** — From Artificium alone, build and install both applications using a packaged framework candidate. Verify startup, local MCP, shutdown, replacement, coexistence and independent removal without real credentials. Repeat upgrades with different framework versions when available. Complete a [provisional macOS draft](adr/0008-reference-first-draft.md) in the reference apps before consumer trials. Qualify each proposed adoption independently before stabilizing its contract. See [ADR 0001](adr/0001-runtime-staging.md).

### 9. Release focused packages under one framework version

Divide Artificium into focused packages as shared responsibilities emerge. Start with build tooling. Applications select only the packages they need. Keep build dependencies out of installed applications and keep presentation optional.

Use one Semantic Versioning number for all Artificium packages in a release. Assess compatibility across their public contracts when choosing the release version. Each consumer controls when it upgrades and keeps its own product version.

**Acceptance** — Package metadata agrees with the framework release version. One product can adopt a new release while the other remains on its previous version. Neither needs a sibling checkout.

### 10. Distribute JavaScript and TypeScript packages through GitHub Releases

Use GitHub Releases for JavaScript and TypeScript dependencies. Use verified local archives throughout porting and retesting. Publishing Artificium can wait until both consumer migrations are satisfactory. A consumer release requires reproducible, approved pins. After release approval and separate publication authorization, attach the verified archives and checksums to an immutable release. Consumers pin version-specific asset URLs through npm and commit their lockfiles. Defer npm registry publication until a demonstrated need warrants reconsideration.

**Acceptance** — A clean consumer install can retrieve the approved package without an Artificium checkout, manual extraction or registry publication. The archive matches the tested bytes. An earlier pin remains usable for rollback. See [package distribution](architecture.md#package-distribution).

### 11. Share macOS behavior through Swift Package Manager

Use [Swift Package Manager (SwiftPM)](adr/0005-swiftpm.md) to distribute Swift source from the Artificium repository under the same Semantic Versioning tags as the rest of the framework. Provide `ArtificiumDesktop` for shared native behavior. Introduce `ArtificiumUI` separately when reusable SwiftUI views justify it. Portable packages must remain usable without either product.

**Qualification gap.** Direct Git resolution failed on the tested SwiftPM toolchain. The [source archive proposal](adr/0015-swift-source-archive.md) retains SwiftPM and unified versions. The reference apps use it for local trials pending a release decision.

Introduce SwiftPM in Lucerna and Tabula first. Keep each consumer's existing Swift build until the consistency or maintenance benefits justify the integration cost. Adopting Node build tools alone requires no Swift migration.

[Decision 11](adr/0011-ownership.md) separates single-instance management and reopening from server and configuration-writer exclusion. Preserve duplicate launch, stopped-server editing, crash recovery and mixed-version ownership. [Decision 13](adr/0013-lock-compatibility.md) permits compatible product-specific locking primitives.

**Acceptance** — Both reference apps build and run independently with the desktop product and their own views. Verify dependency resolution from a clean source tag, installed behavior and rollback. Each consumer adoption identifies the duplicated work removed and preserves the existing interface.

## Platform scope

**The initial target is macOS 15 and later on Apple Silicon (arm64).** Verify macOS 15 and 26 natively. Intel Macs are outside the initial scope. [Decision 7](adr/0006-platform-order.md) puts Windows next and Linux third for both products. Implement and verify each port separately. Design for all three operating systems from the first portable package.

**Provisional targets.** Plan for Windows 11 x86-64 and Ubuntu 24.04 LTS x86-64. Finalize each target when work on that port begins.

**Native qualification policy.** Use GitHub-hosted CI for portable tests on macOS, Windows and Linux. Enable checks incrementally as components appear. From the first build of each reference app, run its integration tests and native builds on both target macOS versions on every code PR and release candidate. Require the complete pilot matrix before accepting the pilot. Require installed application, upgrade, coexistence and removal checks for relevant changes and every release candidate. See the [CI matrix](testing.md#ci-matrix).

Lucerna and Tabula start normally with synthetic dependencies. Consumers can use a strictly isolated verification mode where real authentication would otherwise be required. Ad hoc sign and verify the reference applications. Each consumer owns production signing and notarization. See [ADR 0003](adr/0003-installed-evidence.md).

| Responsibility | Portable behavior | Platform-specific work |
| --- | --- | --- |
| MCP and discovery | Capability definitions, validation, skill catalogs, protocol tests | Local launch commands and platform-specific client locations |
| Desktop lifecycle | State, actions, status and error reporting | Menu bar or tray, window activation, startup and process supervision |
| Storage and transport | Credential and configuration boundaries, client lifecycle, access rules | Credential stores, file permissions, local IPC and path handling |
| Packaging | Pinned inputs, integrity checks, licenses and artifact expectations | Runtime selection, app layout, installers, signing and verification |

Keep Apple frameworks and command-line tools out of portable dependencies and build steps. Introduce platform boundaries where concrete requirements differ. Keep the existing native macOS interfaces. Native toolkits are preferred for future ports, with the choice between native and cross-platform UI deferred. Implement platform adapters as each port begins.

**Platform acceptance** — Each supported installer needs a native CI job. Check the artifact, install and upgrade in a disposable location, then launch the installed executable with the installer removed. Require a readiness signal and exercise the applicable MCP opening exchange, discovery, a safe call and shutdown with synthetic data. Use isolated settings and a test substitute for credentials. Keep real sign-in and credential persistence checks separate from CI. Also verify coexistence and removal on each platform. Verify both products before claiming support for both. Flag platform differences explicitly. A portable unit test alone cannot establish desktop support.

## Consumer implementations for the inventory

Use the `dev` branches of Mysterium and Concordium for the inventory. In a sibling checkout layout, they are `../Mysterium` and `../Concordium` relative to Artificium. Artificium builds independently of both checkouts. Record both commit IDs and verify the paths below against those revisions. For the Mysterium desktop implementation, use a revision containing [the macOS companion changes](https://github.com/DavidJBianco/mysterium/pull/34).

| Area | Mysterium | Concordium |
| --- | --- | --- |
| Desktop | `companion/macos/`, `DESKTOP.md` | `companion/macos/`, `docs/architecture.md` |
| Server and connections | `src/desktop/main.ts`, `src/desktop/transports.ts` | `server/index.ts`, `server/stdio.ts`, `server/local.ts` |
| Capabilities | `src/index.ts`, `src/tool-contracts.ts`, `apps/` | `server/index.ts`, `skills/`, `systems/` |
| Packaging | `scripts/package-desktop.mjs`, `scripts/desktop-dmg.sh`, `test/desktop/`, `Makefile` | `scripts/package-macos.mjs`, `scripts/build.mjs` |

At the inventoried revisions, Mysterium declares `@modelcontextprotocol/sdk` v1 and Concordium declares the split v2 server and Node packages. Mysterium must verify a separate SDK and viewer migration before adopting shared MCP helpers. Concordium must retain both generations on default and named HTTP routes alongside its independent bridge. SDK-independent packages remain available to both applications.

## Proposed delivery sequence

1. **Inventory both applications.** Compare implementations, tests, platform assumptions and maintenance costs. Recommend which behavior to extract, retain or defer. Document risks, dependencies and the first rollback plan.
2. **Prove staging in Lucerna and Tabula.** Exercise both layouts with synthetic inputs, then package and test each installed application. Separate archive integrity from macOS signing and product-specific layout. Keep browser bundling and game module assembly local.
3. **Prove the application SDK and desktop boundaries.** Exercise mixed protocols, independent limits, ownership and supervision in both reference apps. Run Tabula’s server independently for the standalone example. Prioritize shared UI by demonstrated benefit.
4. **Validate adoption.** If staging offers no net benefit, record why and evaluate the next independent extraction. For a viable candidate, trial a versioned dependency in one consumer branch, verify the package, then repeat independently in the other. Confirm rollback before stabilizing the APIs. Consumer changes require their own scope and review.
5. **Expand platform coverage.** Deliver Windows desktop integration and packaging after macOS, followed by Linux. Qualify each natively while continuing portable CI across all three systems.

## Open decisions

- Decide whether to adopt the [build-only Swift source archive](adr/0015-swift-source-archive.md) for release or require proven direct Git resolution before shipping.
- Verify interoperability and rollback for each proposed lock replacement. Measure each product’s request limits and confirm any restrictions on private workflows before adoption.
- At the start of each port, confirm or revise its provisional target and select the native CI environment.
- Evaluate UI toolkits, installer formats, signing, updates and feature parity at each milestone. Document any proposed gaps for review before claiming support.
