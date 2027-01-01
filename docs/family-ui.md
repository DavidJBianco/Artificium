# Family UI experiment

This reversible macOS trial follows [PRD sections 3 and 4](PRD.md#3-extract-proven-common-behavior) and [Decision 6C](roadmap.md#maintainer-decisions). Creative approval and permanent dependency changes remain open.

## Inventory and decisions

The starting point is Artificium dev `0fa41cb`, Concordium dev `70a9cec` (same tree as `59a9b13`) and Mysterium dev `1943193`. The inventory excludes local edits. The desktop package already supervises processes and formats registrations. The settings package already handles reviewed file changes. Neither determines which workflows an app should offer.

| Question | Trial decision and reason |
| --- | --- |
| How much identity to share? | Keep the faceted die, warm highlights and distinct base silhouettes. The anvil and open book distinguish the tools at small sizes. Use a serif product name and a system face for tasks. Reserve a full banner for entry points. A compact header preserves useful working space. |
| One navigation shell? | Keep destinations and routing local. Frequent world and storage administration and a short account workflow need different amounts of space. Prefer Overview, AI Clients and Settings where applicable. Use 4, 8, 12, 16 and 24 point intervals. |
| One readiness state? | Rejected by both applications. Distinguish server, account or pairing, inspected settings, open sessions and work in progress. Zero connections can be normal. An HTTP response need not represent a client. Pair a distinct symbol with an explicit text value. |
| What crosses the configuration boundary? | The consumers proposed the same six review fields. Share selectable presentation only. Keep the actual command, scope selection, credentials, backup, revision check and separate confirmation with each app. A displayed review grants no authority. |
| How should recovery work? | Explain the condition and put a specific action beside it. Keep first-run guidance separate from ordinary idle states. Never automatically repeat a write with an unknown outcome. Use current counts or bounded, redacted activity. Keep individual events and notification policy local. |
| What should an installer share? | Use native Finder items in a 680 × 448 point window with a 680 × 416 background. Center 112 point icons at (166, 220) and (514, 220), with the application first. Include drag, eject and opening guidance. Keep artwork and assembly local for the trial. Reassess metadata tooling after both installers are exercised. |

## Review gates

- Test optional [SwiftUI presentation](api-guide.md#artificiumui) through its public product. Keep native behavior independent. Verify wrapping, appearance, contrast, accessibility and unchanged keyboard access to adjacent actions.
- Each application must verify its own menu, preferences and restart, first launch, ordinary operation, errors, recovery, About information and client review using disposable profiles. Check control effects and data preservation. Avoid personal accounts, settings and credentials.
- Inspect real mounted images, replace the bundle in isolation, eject and exercise the installed binary. Compare renders across applications. Distinguish native automation from manual assistive technology checks and live service qualification.
- Keep full evidence outside Git. The pre-existing Concordium coding client guide discrepancy needs independent parity verification. A successful UI build cannot close that issue.

## Negotiated choices

Both teams reviewed three renders before implementation. Select the navy and teal sidebar design for Concordium. Use a compact amethyst dashboard with separate AI Clients, Settings and activity views in Mysterium. The alternate sidebar would require several new destinations for a short workflow. Revisit it when those destinations exist. Keep a common product heading, warm highlights and grouped status rows in both designs.

Concordium requested a smaller header outside Overview. Mysterium needed wrapping and full review details. Both requested a read-only summary after comparing client setup directly. None of these needs requires a shared navigation controller, preference store, setup state machine or event log. Each app can replace any of the three views without changing server or data contracts.
