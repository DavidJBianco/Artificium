# ADR 0015 — Distribute Swift as a pinned source archive

**Accepted amendment to [Decision 6B](0005-swiftpm.md).** Use the build-only source archive for local development and releases until an official stable Swift toolchain passes the direct Git checks.

## Evidence

The Artificium repository and its remote use SHA-256 Git objects. On Apple Swift 6.4.4, an isolated bare copy of the repository at `c42666b` fetched successfully. SwiftPM rejected a full revision with an object hash error. With a temporary exact `0.1.0` tag in the disposable copy, SwiftPM rejected a tree entry while computing the version. The old reference builds initialized separate SHA-1 repositories. They verified Swift compilation and resolution against those fixtures but never established that a tag in the real repository would work.

## Decision

Keep one repository, one release version and the SwiftPM source library. Include `artificium-desktop-<version>.tgz` alongside the other verified GitHub Release assets. It contains the Swift manifest, source, tests, license and minimal npm metadata. It has no JavaScript runtime, install scripts or dependencies. The consumer installs it as a build-only development dependency. SwiftPM builds the product from that directory using a [local path dependency](https://docs.swift.org/swiftpm/documentation/packagemanagerdocs/addingdependencies/). The [Make example](../developer-guide.md#adopt-swiftpm-from-make) demonstrates the workflow.

A path dependency does not enforce a version. The npm lock, reviewed asset digest and clean install must identify its source. Compare the archive contents to the approved Git tree and require the same `desktopPin` in both installer records. Preserve the license in the installed app and exclude the source dependency. Roll back the dependency, lock, Swift manifest and associated wiring together.

Verify the archive on macOS 15 and 26 and in clean consumer builds without sibling paths. Publication, tagging and consumer release pins require separate approval.

## Qualifying direct Git resolution

Start the [roadmap transition](../roadmap.md#switch-swiftpm-to-direct-git-resolution) once an official stable Swift toolchain includes the [upstream fix](https://github.com/swiftlang/swift-package-manager/pull/10900). Keep development snapshots out of the build and qualification process.

1. Record `swift --version`, `swift package --version` and `git rev-parse --show-object-format`. Use an isolated bare copy of the reviewed commit preserving SHA-256. Create a test tag only in the disposable copy.
2. Resolve the full revision and the exact version in separate clean projects with isolated SwiftPM caches. Verify that both select the intended commit, build the desktop product and repeat the build from their locks.
3. Verify the reference apps on supported native CI hosts. For each consuming app, test the published release tag in a clean build before removing its npm source dependency. Restore the archive, npm lock and Swift manifest together if the switch fails.

## Alternatives

Direct Git resolution is more convenient for Swift-only consumers. Revisit it when the actual repository passes both probes on supported toolchains. A separate SHA-1 mirror would require maintaining another publication path and proving source equivalence. A precompiled framework would add binary compatibility checks. Neither is needed for the current Node-based consumers.
