# ADR 0003 — Qualify the installed artifact and its owned server

**Accepted for planning, Decisions 3A–3D** · [Existing checks](../inventory.md#what-current-verification-establishes) · [Native test procedure](../testing.md#installed-application-gate)

## Context

The PRD requires native installation, replacement, readiness and local MCP for each supported installer. Mysterium checks a shipped welcome path and exercises its server separately. Concordium checks ownership through installed status and can exercise an earlier release. Rebuilding after review can invalidate both sets of evidence.

## Decision

Target macOS 15 and later on Apple Silicon. Use GitHub-hosted runners and the [CI matrix](../testing.md#ci-matrix) to verify macOS 15 and 26. This covers the minimum and a newer release while avoiding a second CPU architecture in the pilot. Keep runtime selection explicit so future targets can supply their own artifacts. Enable jobs as their subjects appear. Check hosted GUI access early and require the full applicable matrix before pilot acceptance.

Launch Lucerna and Tabula through their normal entry points with synthetic dependencies. Use ad hoc signatures and verify the installed applications. No developer credentials are needed for the reference builds. Consumer projects own their production signing, notarization and distribution checks.

Use the same reviewed artifact bytes for installation, approval and any authorized publication. Run the installed executable after removing the source media. Require an observable shell state and a local MCP exchange correlated to the child it started. Verify same-build replacement from the first pilot. Retain [qualified reference installers](../testing.md#reference-installer-retention) for subsequent upgrade comparisons. Separate untouched onboarding from credential-free server readiness.

For a consent-gated consumer, preserve the stop before credential access. In a second run, allow an explicit disposable mode only if it enforces an isolated empty profile, ephemeral secrets, local-only operation and no route to production data or real credential stores. Use the normal supervisor, bundled server and registration. Do not accept arbitrary injected secrets, skip permissions on a real profile or change production auto-start. If isolation cannot be guaranteed, refuse the mode. Retain split tests as partial evidence and report the missing installed check.

Use Mysterium's routine DMG regression checks, stale-file sentinel and visible onboarding alongside Concordium's fresh-runner artifact transfer, owner correlation, previous-version persistence and immutable release checks. Keep product-specific test probes, approvals and channels with their owners. An Artificium library release tests its own packed dependency. It does not publish either installer.

## Alternatives and consequences

A menu harness alone misses missing files and launcher errors. A direct server process can accidentally pass while the installed shell is broken. A signed-in hosted runner introduces private state and nondeterminism. Full native qualification costs runner time and needs a GUI session for shell assertions. Budget for it before claiming support.

Block promotion for a wrong owner, unexpected prompt, missed deadline, cleanup failure, digest mismatch or missing mandatory evidence. Requalify changed candidates. Preserve the last working version and never replace published bytes.
