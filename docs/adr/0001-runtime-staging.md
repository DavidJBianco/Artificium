# ADR 0001 — Trial Node runtime staging in Lucerna and Tabula

**Accepted for planning, Decision 1** · [Evidence](../inventory.md#native-build-and-distribution) · [Roadmap](../roadmap.md#maintainer-decisions)

## Context

Both packagers stage the same official Node 24.24.0 Darwin arm64 tarball. The copied license name differs. The current implementations mix cache handling, integrity verification, extraction and native checks. A shared runtime download service would couple otherwise independent builds.

## Decision

Begin with two independent reference apps in Artificium. Lucerna provides a synthetic document library. Tabula provides a simulated shared workspace. Build minimal shells, trial Node staging through the public package and verify both installed apps together before trying either real product. Add the [remaining behaviors](../architecture.md#reference-applications) incrementally.

This decision selects the first extraction and test strategy. [Decision 2](../roadmap.md#maintainer-decisions) establishes focused packages, unified versioning and GitHub Releases distribution. [Decision 3](0003-installed-evidence.md) defines native qualification. Concordium is the suggested first product trial because its staging function is isolated and its installer tests can check ownership and upgrades. Either product can go first after the reference checks.

## Proposed staging design

Trial a small build-only function on a local archive. Accept a product-pinned version, OS, CPU and digest, an explicit fresh staging root, executable and license destinations under it, and a target verifier. Derive the expected members for the one supported layout. Reject unsupported combinations. Pins remain reviewable product inputs, so changing the default Node version in a helper cannot change both releases.

1. Let each product resolve its own cache or explicit override and acquire missing inputs before staging. Preserve Mysterium's offline override. Propagate permission errors as in Concordium. A bad explicit input fails without network fallback. Check a download before promoting it to cache.
2. Hash the exact private archive copy used for extraction, even for a cache hit. Reuse the digest check for acquisition. Select only the exact versioned root’s `bin/node` and `LICENSE`. Require each exactly once as a regular file. Reject unsafe paths, aliases, duplicates and links that could supply or redirect either selection. Ignore unrelated members, including the official archive’s `bin/npm`, `bin/npx` and `bin/corepack` symlinks. Never extract or follow them. Bound the archive scan and extraction and confine both output paths to the fresh private root.
3. Stage both files privately. Keep the executable runnable and license bytes intact. Use a reviewed archive reader or narrowly scoped native utility with separate arguments behind the build boundary. Prove member checks before choosing it. Avoid a general archive API.
4. On a native Mac verify the copied Node signature strictly before running it. Add Concordium's version and CPU probe plus an OS check using the exact staged executable with a clean environment. Native verification is required for this target. A test double is only for fixture tests.
5. Return verified staged paths or fail and clean owned temporary output. The caller discards the whole candidate on failure, signs the assembled app and controls final replacement. No in-place mutation of a working installation.

## Alternatives and cost

- **One configurable app** costs less to build but can hide assumptions about startup, shared resources and application identity. Two small apps expose those differences and allow side-by-side upgrade tests.
- **Start with real product builds** would give immediate integration evidence but make the framework's test cycle depend on two external projects. Share fixtures and test drivers to contain the extra work of maintaining two examples.
- **Leave both scripts alone** if packaging and upgrading the dependency costs more than sharing the pin checks, verification and failure tests. This is a credible outcome for a small block of code.
- **Extract the entire DMG build** would pull in Chromium, Finder metadata, esbuild, module and signing decisions before there is a stable shared layout.
- **Start with MCP or Swift** offers larger potential savings but requires protocol or lifecycle compatibility work before the first safe adoption.

## Acceptance and rollback

Pass the [offline and native matrix](../testing.md#runtime-staging) for both license paths and the [reference application checks](../testing.md#reference-application-checks). Before adoption, a failed trial can be discarded entirely within Artificium.

For each subsequent product trial, verify a clean dependency install, preserved notices, correct executable, unchanged registration and a working installed app. Record removed code, new dependencies, verification time and one simulated pin update. Stop if the helper becomes a dispatcher for product names or needs broad exceptions.

Restore the original packager block and manifest/lock together on that consumer branch, rebuild with its prior pin and repeat installed checks. Neither app's profile, the other consumer nor an already distributed artifact changes. Require a benefit for both consumers after accounting for ongoing tests, releases and upgrades. If the pilot falls short, record the evidence, retire the helper and evaluate the next independent candidate. Reuse the reference apps and installed checks.
