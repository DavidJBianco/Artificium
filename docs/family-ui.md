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

Both teams reviewed three renders. The first trial paired a navy and teal sidebar in Concordium with an amethyst dashboard in Mysterium. The first Mysterium sidebar sketch introduced separate Account and Help pages. The compact version kept setup short but distributed navigation across the heading, page and footer. The maintainer liked the colors and asked for closer layouts.

Concordium requested a smaller header outside Overview. Mysterium needed wrapping and full review details. Both requested a read-only summary after comparing client setup directly. None of these needs requires a shared navigation controller, preference store, setup state machine or event log. Each app can replace any of the three views without changing server or data contracts.

## Second trial · Common navigation (historical)

Use the same landmarks at normal window widths. Keep the dashboard in Mysterium as Overview. Its four existing destinations justify a sidebar without adding account or help pages. Retain the separate Keychain introduction. On narrow windows Mysterium can replace the sidebar with a page menu while keeping the selection and shortcuts.

| Landmark | Review criterion |
| --- | --- |
| Sidebar | Use a 204 point column with 12 point side insets. Put Overview and AI Clients first. Give the selected item a filled background, heavier text and the accessibility selection trait. Keep Command-1, Command-2 and Command-comma available outside modal workflows. |
| Overview | Place the prominent product header above the content pane. Align the page title and server action above the independent status rows. Give the next useful action a clear label. Keep the menu bar reminder at the foot of the expanded sidebar. |
| Other pages | Move the compact product mark to the sidebar foot. Keep a title, relevant live status and divider above the scrolling controls. Use 24 point horizontal margins at normal width. |
| AI Clients | Select the client first. Explain the access granted and show the applicable scope. Keep review, consent and safeguards local. Changing the selection alone must never write a file. |

Compare both appearances at the same scale and exercise the same tasks in both applications. Check the smaller window separately, including keyboard navigation, resizing with a selection and cancellation during review. Keep the sidebar as a convention while the teams evaluate the adaptive behavior. A future shared row could remove duplicated styling if both apps retain control over selection, shortcut routing and the onboarding gate. This experiment leaves the migration baseline and public API unchanged.

## Third trial · Matched panels

This revision supersedes the second trial’s order. Both apps start with Overview (Command-1), Settings (Command-2 or Command-comma) and AI Clients (Command-3). Concordium continues with Paired Worlds (Command-4), Storage (Command-5) and Help (Command-6). Pairing comes before storage administration. Mysterium ends with Help. Keep the current selection when switching between sidebar and compact navigation.

Mysterium removes the Recent Activity page and its in-memory history. Its Overview shows server, D&D Beyond session and AI client connections. The background reader’s lifetime is separate from sign-in. Keep the timeout in advanced settings. The sidebar already provides AI Clients, so a duplicate button is unnecessary.

Both consumers identified the same client controls, appearance control, setting explanations and About layout. These are optional [SwiftUI panels](api-guide.md#shared-panels) in the build-only archive. The shared presentation leaves differences in effects visible.

| Surface | Shared presentation | Consumer responsibility |
| --- | --- | --- |
| AI Clients | Match the selector, explanation, access warning, scope, test question and manual instructions. Keep the file and selectable settings snippet under Manual setup. | Supply the correct non-secret snippet, pasteboard and review controls. Inspect only the selected target, present status, check for changes and preserve backup and replacement policy. |
| Review | Use Review Settings… to open the review. Name an actual change only on its confirmation button. | Confirm the exact command, arguments, scope and consequences. Keep stronger checks for project paths, conflicting settings or destructive changes. |
| Settings | Put Appearance first. Use labeled switches and explanations, dividers and an Advanced disclosure with Allow local HTTP connections. | Retain the actual save and restart behavior. Concordium protects workspace changes. Mysterium owns its access token and sign-in constraints. |
| Help and About | Keep Help last with setup, troubleshooting and About. Use the brand header, version, build, product details, copyright and a View MIT License action. | Supply relevant help, compatibility or service information and the bundled license. Test the in-app license sheet with keyboard dismissal. |

Check expanded and collapsed manual setup, selection changes, copy failure, long paths and stale approval alongside native light and dark captures. Check the settings and Help destinations by action as well as shortcut. Use the matching package and consumer views together when reverting. No profile migration is required.
