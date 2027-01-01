# ADR 0015 — Trial a pinned Swift source archive

**Proposed amendment to [Decision 6B](0005-swiftpm.md).** The local trial is available now. The release method awaits maintainer approval.

## Evidence

The Artificium repository and its remote use SHA-256 Git objects. On Apple Swift 6.4.4, an isolated bare copy of the repository at `c42666b` fetched successfully. SwiftPM rejected a full revision with an object hash error. With a temporary exact `0.1.0` tag in the disposable copy, SwiftPM rejected a tree entry while computing the version. The old reference builds initialized separate SHA-1 repositories. They verified Swift compilation and resolution against those fixtures but never established that a tag in the real repository would work.

To recheck a future toolchain, record `swift --version` and `git rev-parse --show-object-format`. Clone the reviewed commit into a disposable bare repository without hardlinks. Create a test tag only in that copy. Use two clean consumer directories with separate cache, security and configuration paths. Resolve one dependency by full revision and one by exact version. Require both to build the desktop product and verify their respective pins. Never tag the original checkout for this test.

## Recommendation

Keep one repository, one release version and the SwiftPM source library. Include `artificium-desktop-<version>.tgz` alongside the other verified GitHub Release assets. It contains the Swift manifest, source, tests, license and minimal npm metadata. It has no JavaScript runtime, install scripts or dependencies. The consumer installs it as a build-only development dependency. SwiftPM builds the product from that directory using a [local path dependency](https://docs.swift.org/swiftpm/documentation/packagemanagerdocs/addingdependencies/). The [Make example](../developer-guide.md#adopt-swiftpm-from-make) demonstrates the workflow.

A path dependency does not enforce a version. The npm lock, reviewed asset digest and clean install must identify its source. Compare the archive contents to the approved Git tree and require the same `desktopPin` in both installer records. Preserve the license in the installed app and exclude the source dependency. Roll back the dependency, lock, Swift manifest and associated wiring together.

## Alternatives and release gate

Direct Git resolution is more convenient for Swift-only consumers. Revisit it when the actual repository passes both probes on supported toolchains. A separate SHA-1 mirror would require maintaining another publication path and proving source equivalence. A precompiled framework would add binary compatibility checks. Neither is needed for the current Node-based consumers.

Before a release, decide whether to accept the archive workflow or qualify direct Git resolution. Verify the selected route on macOS 15 and 26 and in clean consumer builds without sibling paths. Publication, tagging and consumer release pins require separate approval.
