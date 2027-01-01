# Mysterium migration brief

The Mysterium project agent owns authorized work on its feature branch. Read its agent guide, desktop documentation, Makefile and release instructions first. Leave Artificium and Concordium unchanged. Preserve Mysterium 2.0.0-alpha.1 build 2 at `83aefb9` as the comparison point. Record any later baseline drift.

## Local evidence

Follow the [local-only procedure](concordium-migration.md#local-feedback-only) using the existing Mysterium file and `AF-M-` IDs. If the checkout lacks a verified ignore rule, retain the existing external sibling location `../Mysterium-local/test-output/artificium-feedback.md`. Never copy feedback into the repository, package, PR, CI or release. Update original entries on retest. Distinguish design agreement from executable evidence.

Use Node 24, disposable homes and synthetic inputs. Run `make test` and review generated output after source changes. Use `make desktop-test` and `make desktop-dmg` for installed evidence. Leave live commands, real accounts, Keychain, production signing and publication outside these trials. Verify the actual installed menu owns the tested child. Report gaps if only the welcome screen, a separate Node process or a substitute shell ran.

## Independent trials

1. **Baseline and staging.** Record product revision, test results, build time and bundle contents. Use the [exact candidate and digest checks](concordium-migration.md#1-establish-parity-and-trial-node-staging). Trial `stageNode` in scratch storage. Preserve the explicit archive override, artwork, Go helper, Node license destination, browser and signed layout. Check copied package metadata for local references. Roll back the packager and lock together and repeat.
2. **SDK first.** Compare the existing v1 client and viewer behavior with an SDK-only v2 build before adding host helpers. Update MCP Apps and server peers together. Require the same tools, schemas, viewer assets, private metadata and errors. Exercise standalone stdio separately from installed desktop clients. Compare default, automatic and explicitly selected revisions. Check multiple calls, fallback byte reads and cleanup.
3. **Shared host.** Keep 12 persistent slots, no established stdio expiry and one-hour HTTP inactivity. Preserve the 1 MiB input limit. Set `legacy: 'stateful'`, `modern: false`, `localhost: true` and `capacityStatus: 503` when HTTP is enabled. Retain the current padded Keychain token. Verify modern HTTP rejection and compatibility of previously working clients. Measure queueing, memory, slow readers and cancellation before adopting a request limit.
4. **Private resources.** Attach reader state and PDF stores to the persistent scope. Dispose transient listeners on instance replacement. Block new work during account commit. Invalidate old clients and pending initialization, retire old workers and recheck account generation before dispatch and delivery. Test cancelled sign-in, replacement, sign-out and reconnect. Deny swapped handles and stale calls. Keep browser policy and login inside Mysterium.
5. **Desktop.** Trial private startup writes, ongoing event decoding, commands and EOF supervision independently. Keep the existing file lock and notification identity until installed and development copies interoperate both ways. Verify duplicate reopen before consent and while stopped, owner death with a draining child, and safe endpoint handoff. No SQLite dependency is required for this migration.

Use [Decision 14](adr/0014-maintenance.md) to record adopt, narrow or defer for each component. Preserve a repeatable rollback. No package pin, release or live verification is authorized by this brief.
