# Mysterium migration brief

The Mysterium project agent owns authorized work on its feature branch. Read its agent guide, desktop documentation, Makefile and release instructions first. Leave Artificium and Concordium unchanged. Preserve Mysterium 2.0.0-alpha.1 build 2 at `83aefb9` as the comparison point. Record any later baseline drift.

## Retest the current trial

Resume the existing feature branch. Preserve all in-progress edits, generated output, untracked tests and private feedback. Isolate rollback checks in scratch storage. Follow the [shared retest checklist](concordium-migration.md#shared-retest-checklist) for all four archives, transport regressions and automatic setup. The initial sequence below remains a parity reference.

**Priority for this retest.** Compare against the preserved `c42666b` trial. Replace the hand-exported Swift sources and file manifest with the verified build-only `artificium-desktop` archive. Use the installed directory as a SwiftPM path dependency for both Make targets, including the Keychain-substitute menu harness. Check lock integrity, clean offline installation, new scratch caches and installed license coverage. Verify the source dependency stays out of the runtime bundle. Rehearse rollback in isolation.

Keep the existing default escalating supervisor unless there is a product requirement to change it. Verify unexpected clean exit still reports failure without an authorized acknowledgement. Retest the renamed bundle with composed and decomposed Unicode paths, quotes, spaces and empty arguments. Keep the reviewed spelling after verifying executable identity. Check that an existing zero-byte JSON file is preserved. Automatic HTTP remains deferred.

**Regression checks**

- Use the existing viewer and SDK trial as the starting point. Check the 12 persistent slots, 1 MiB input budget, 503 response, retry hint and established relay lifetime. Use a large synthetic PDF reply above the input budget. Compare slow, stalled and healthy readers. Check memory, cancellation, cleanup, viewer fallback, private handles and account replacement. Keep stateful legacy HTTP and modern HTTP rejection.
- Trial the settings editor in the dashboard with the actual installed stdio command. Keep manual copy and existing registration keys. Avoid exporting the Keychain credential. Leave automatic HTTP unavailable where the client cannot obtain the token independently.
- Trial `ApplicationInstance`, `ServerRegistration` and `ServerSupervisor` as independently reversible changes via [Make and SwiftPM](developer-guide.md#adopt-swiftpm-from-make). Verify old and new lock interoperability both ways, duplicate launch before consent, during startup and while stopped, split readiness and private commands, stale callbacks and overlapping owner death. Preserve the dashboard and browser lifecycle. Keep local pieces where parity fails.
- Run the established Make checks below serially. Verify the installed menu's own server, viewer and embedded helpers. Report adopted and deferred pieces separately, including any release-only gaps.

## Local evidence

Follow the [local-only procedure](concordium-migration.md#local-feedback-only) using the existing Mysterium file and `AF-M-` IDs. If the checkout lacks a verified ignore rule, retain the existing external sibling location `../Mysterium-local/test-output/artificium-feedback.md`. Never copy feedback into the repository, package, PR, CI or release. Update original entries on retest. Distinguish design agreement from executable evidence.

Use Node 24, disposable homes and synthetic inputs. Run `make test` and review generated output after source changes. Use `make desktop-test` and `make desktop-dmg` for installed evidence. Leave live commands, real accounts, Keychain, production signing and publication outside these trials. Verify the actual installed menu owns the tested child. Report gaps if only the welcome screen, a separate Node process or a substitute shell ran.

## Independent trials

1. **Baseline and staging.** Record product revision, test results, build time and bundle contents. Use the [exact candidate and digest checks](concordium-migration.md#1-establish-parity-and-trial-node-staging). Trial `stageNode` in scratch storage. Preserve the explicit archive override, artwork, Go helper, Node license destination, browser and signed layout. Check copied package metadata for local references. Roll back the packager and lock together and repeat.
2. **SDK first.** Compare the existing v1 client and viewer behavior with an SDK-only v2 build before adding host helpers. Update MCP Apps and server peers together. Require the same tools, schemas, viewer assets, private metadata and errors. Exercise standalone stdio separately from installed desktop clients. Compare default, automatic and explicitly selected revisions. Check multiple calls, fallback byte reads and cleanup.
3. **Shared host.** Keep 12 persistent slots, no established stdio expiry and one-hour HTTP inactivity. Preserve the 1 MiB input limit. Set `legacy: 'stateful'`, `modern: false`, `localhost: true` and `capacityStatus: 503` when HTTP is enabled. Retain the current padded Keychain token. Verify modern HTTP rejection and compatibility of previously working clients. Measure queueing, memory, slow readers and cancellation before adopting a request limit.
4. **Private resources.** Attach reader state and PDF stores to the persistent scope. Dispose transient listeners on instance replacement. Block new work during account commit. Invalidate old clients and pending initialization, retire old workers and recheck account generation before dispatch and delivery. Test cancelled sign-in, replacement, sign-out and reconnect. Deny swapped handles and stale calls. Keep browser policy and login inside Mysterium.
5. **Desktop.** Trial private startup writes, ongoing event decoding, commands and EOF supervision independently. Keep the existing file lock and notification identity until installed and development copies interoperate both ways. Verify duplicate reopen before consent and while stopped, owner death with a draining child, and safe endpoint handoff. No SQLite dependency is required for this migration.

Use [Decision 14](adr/0014-maintenance.md) to record adopt, narrow or defer for each component. Preserve a repeatable rollback. Use local trial pins only. No shared pin, release or live verification is authorized by this brief.
