# ADR 0006 — Prioritize Windows after macOS, then Linux

**Accepted for planning · Decisions 7A, 7B and 7E** · [Remaining choices](../roadmap.md#maintainer-decisions) · [Platform boundaries](../architecture.md#platform-boundaries)

## Decision

Deliver native desktop support for both products on macOS first, then Windows, then Linux. Design portable packages for all three from the first extraction. Run portable CI on all three hosts as soon as those packages exist. Implement native integrations only for the milestone in scope.

**7B — Provisional targets.** Plan for Windows 11 x86-64 and Ubuntu 24.04 LTS x86-64. At the start of each port, confirm or revise its OS version, distribution where applicable and CPU architecture. These planning targets establish no minimum requirements or support guarantees.

## Rationale

The maintainer expects Windows to reach more potential users. Linux first could reuse more of the current Unix process and socket assumptions. Windows first gives earlier feedback on whether the shared code can accommodate different process ownership, private IPC, paths and file replacement rules. Keeping the native milestones separate limits the number of installers and desktop integrations under development at once.

## Deferred choices

- **7C.** Retain the native macOS shells. The maintainer prefers native toolkits. Compare native and cross-platform options at the desktop milestone using accessibility, integration, packaging, testability and total maintenance across both apps.
- **7D.** Evaluate installer format, signing, updates and feature parity for each port. Assess the [consumer dependencies](../inventory.md#porting-risks) before setting scope. Document differences and seek a decision on gaps. No exception is implied.

## Verification

Keep the [installed application requirements](0003-installed-evidence.md) for each supported target. Exercise Lucerna and Tabula first, then verify each consumer separately. Record supported OS, CPU, desktop environment where relevant and installer for each claim. A portable CI result alone establishes no native support.
