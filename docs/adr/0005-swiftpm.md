# ADR 0005 — Distribute shared macOS libraries through Swift Package Manager

**Accepted for planning · Decisions 6A–6D** · [Native build inventory](../inventory.md#native-build-and-distribution) · [Verification](../testing.md#swift-package-checks)

**Qualification update.** Direct Git resolution failed on the tested SHA-256 repository. See the [source archive proposal](0015-swift-source-archive.md) before attempting a consumer pin. The release route remains open.

## Context

Both consumers compile Swift directly. Both own child processes and react to exit, but Mysterium consumes events from its worker while Concordium polls status. A shared library can handle process ownership and cleanup without standardizing either application's protocol or presentation. Changing build, test and packaging paths adds maintenance cost before it removes any duplication.

## Decision

- **6A.** Distribute shared Swift code as source through Swift Package Manager (SwiftPM). Each application builds its selected products into its own companion. Keep app assembly, signing and installer creation in the application.
- **6B.** Use one Swift package in the Artificium repository, with a root `Package.swift` and the framework's unified SemVer release tags. Keep the GitHub Release archives for JavaScript and TypeScript. Each application controls its upgrade schedule.
- **6C.** Offer `ArtificiumDesktop` for native behavior independently of SwiftUI. Add `ArtificiumUI` as an optional library product when a shared view proves useful. The UI may depend on desktop behavior. Keep the reverse dependency out of the package. Neither is required by portable packages or future ports.
- **6D.** Introduce SwiftPM in Lucerna and Tabula first. Keep Node runtime staging as the first extraction. Before moving either consumer’s Swift build, prove the shared behavior in both reference apps, document which behavior it aligns and evaluate its cost under [Decision 14](0014-maintenance.md). Each consumer change needs separate authorization.

## Distribution and qualification

Follow [SwiftPM's source release model](https://docs.swift.org/main/documentation/packagemanagerdocs/releasingpublishingapackage/). Trial the candidate from an isolated local Git repository before publication. Once the source package exists, pushing a public release tag makes that version available to SwiftPM. Obtain explicit approval for that publication before pushing the tag, even if the GitHub Release remains a draft.

Review the application's dependency requirement and [top-level `Package.resolved`](https://docs.swift.org/main/documentation/packagemanagerdocs/resolvingpackageversions/) together. Verify the version and revision in a clean build. Record the first tag that includes each product. Earlier tags cannot supply a product introduced later.

## Alternatives and rollback

Copying source into direct compiler invocations would require custom fetching and source lists in both products. Shipping XCFrameworks would add binary builds and compatibility checks without a demonstrated need. SwiftPM adds manifest, toolchain and dependency resolution work. Compare those costs with the duplicated code removed.

For an upgrade regression, restore the application's previous manifest, resolution file and related wiring. For a failed first adoption, restore its original compiler commands and local implementation from version control. Repeat native and installed checks. Keep the other application on its own pin.
