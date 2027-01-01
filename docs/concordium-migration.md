# Concordium migration brief

**Owner** — The Codex agent working in Concordium. Make the changes on a Concordium feature branch. Treat Artificium and Mysterium as read-only. The Artificium agent reviews the local feedback and Concordium diff, fixes shared defects in Artificium and supplies new candidates for retesting.

**Goal** — Keep Alpha 2 functionality and the current macOS interface while testing which shared APIs actually reduce maintenance. Leave the redesign for later. A useful result can be a verified adoption, a smaller integration or evidence that a helper should stay local.

## Start here

1. From Concordium, check `git status --short --branch`, read `AGENTS.md`, `docs/roadmap.md`, `docs/architecture.md`, `docs/desktop-checks.md` and the relevant release and test instructions. Preserve existing edits, particularly the roadmap. Start `feature/artificium-migration` from current `dev`, or resume that branch. Use a separate worktree if needed to isolate existing work.
2. Read the [API guide](api-guide.md), [developer guide](developer-guide.md), [adoption plan](roadmap.md#4-verify-two-independent-adoptions) and [draft coverage](testing.md#draft-coverage). Start with the public documentation as an independent adopter. Record where you needed to inspect implementation details.
3. Set up the [local feedback file](#local-feedback-only) before changing code. Record actual revisions and any drift from the reference points below. Concordium paths in this brief are relative to its repository root.

| Reference | Reviewed revision |
| --- | --- |
| Concordium `dev` | `32ed4dceeebdd9ef179d102ce476c2207b036e5f` · `0.8.0-alpha.2` |
| Artificium baseline | `9cfcf0c` was the first draft. The [current candidate](#1-establish-parity-and-trial-node-staging) requires a new source pin and verified archives. |

## Retest the current trial

Resume the in-progress migration. Preserve the working tree, including unrelated roadmap changes and any untracked tests. Capture the previous trial and lock in private scratch storage for comparison and rollback. Use the [shared retest checklist](#shared-retest-checklist) and record results in the existing local feedback document. The original first-pass sequence below is a reference for reruns.

**Priority for this retest.** Use the previous `c42666b` trial as the immediate comparison. Focus on the following changes before rerunning the applicable offline and installed checks.

- Retest an embedded primary guide without front matter. Use `description: ''`, omit `when`, preserve the body and verify the empty resource description on both transports and protocol generations. Remove the local fallback only after the fixture and shipping bundle match. Keep adapter selection, fingerprints, prose and authorization in Concordium.
- Trial the [cooperative supervisor](api-guide.md#cooperative-shutdown-and-external-stops) with a four-second deadline, the existing polling and stable startup codes, and explicit stderr handling. Supply a verified one-use acknowledgement for an authorized CLI stop bound to the current launch. A bare successful exit must remain unexpected. Exercise stop with a pending write, late completion, blocked restart, nonzero and signalled exits, stale acknowledgement and menu quit. Confirm the write completes once. Retain the existing supervisor if reliable acknowledgement or ownership cannot be established. Report the missing evidence.
- Keep automatic HTTP deferred. Verify copy and apply agree for existing CLI arguments and Unicode paths. A pre-existing zero-byte JSON file must be preserved and manual recovery explained.

**Regression checks**

- Test the [custom guide contract](api-guide.md#checkcatalog-and-registercatalog) against the existing SDK registration. Compare exact IDs, resource names, descriptions, `{ skill }` enum order, annotations, replies, lazy loading and fingerprints. Check adapter change and revocation over both stdio and HTTP generations. Preserve the local version if parity fails.
- Keep strict input schemas, including empty discovery objects, and test extensible outputs at each nested level with validating clients. Simulate a committed write with an invalid reply and ensure no replay. Keep generated prose, permissions and business rules local.
- Retain the existing stateless policy and GM bridge. Recheck upload saturation, cancellation, target binding, simultaneous calls, stdio stalls and recovery. Preserve deliberately unlimited ceilings with explicit `false` where applicable. Keep the separate server and configuration-writer lock during setup.
- Give known startup failures distinct stable child exit codes and verify redacted diagnostics before retrying the Swift supervisor. Preserve the existing menu and sidebar. Compare polling, stop during startup, duplicate launch, restart and owner death. Restore local supervision if the signals are insufficient. Run the companion, menu, module and installed checks below.

## Shared retest checklist

1. Verify the [archive table](#1-establish-parity-and-trial-node-staging), both installer records and the source revision from the handoff. Copy the packages to a **new ignored directory named for the revision**. Avoid stale same-version npm cache entries. Install from that directory, inspect lockfile integrity and compare installed contents with the archives after a clean install. Verify all four archives against `pin`, `serverPin`, `clientPin` and `desktopPin`. For the native trial install `artificium-desktop` as a development dependency and [compile the installed sources through SwiftPM](developer-guide.md#adopt-swiftpm-from-make). Verify the build works without a sibling export or fabricated Git history. Keep the staging and Swift dependencies build-only. The server and optional editor are runtime dependencies. Include both parser licenses. No shared dependency pin or release is required for local trials.
2. Exercise repeated cancellation, overload with a refused call and recovery on the same connection. Verify HTTP cancellation at upload capacity separately. Check a slow but recovering stdio reader and a stalled peer without additional input. Keep product-specific backend limits and uncertain-write safeguards intact.
3. Trial [automatic setup](api-guide.md#automatic-client-configuration) in the existing native UI with **synthetic profiles only**. Preserve copy and existing keys, executable, arguments and client scope. Offer Codex, Claude Desktop and an explicitly selected Claude Code project. Default to stdio. Only offer HTTP for Codex and Claude Code with opt-in, reachable authenticated loopback and independent token delivery. Exercise the variable reference with synthetic tokens. Report any credential-delivery gap and leave that choice unavailable in normal use until resolved.
4. Show the path, key, scope, transport and intended change. Test missing, configured, conflict, separately approved replacement, stale review, malformed input, backup failure and exact removal. Preserve other entries, comments and user edits. Exercise the installed command and verify safe removal after a transport change. Keep client settings and backups out of Git and logs. Never use real AI clients, accounts, live services, personal settings or production signing.
5. Verify development and installed copies independently. Rehearse rollback per component in scratch storage. Update existing feedback IDs with source revision, digests, commands, evidence, blockers and adopt, narrow or defer recommendations. Report where behavior is more consistent, what duplication remains and why. Leave feedback untracked. Do not commit, push, publish, change Artificium or touch the other product.

## Local feedback only

Maintain **`test-output/artificium-feedback.md`** in the original Concordium checkout so both agents can find it, even if code moves to a worktree. Keep it outside any scratch directory you delete. Reopen the existing file when resuming. Before creating it, and again before each handoff, run these commands in that checkout.

~~~sh
git check-ignore -v -- test-output/artificium-feedback.md
git ls-files -- test-output/artificium-feedback.md
~~~

Expect the repository's `/test-output/` ignore rule and **no tracked entry**. If either check fails, keep the notes outside the checkout and tell the maintainer where to find them. Never stage, commit, force-add, publish, upload or include the feedback in a PR, CI artifact, package or tracked roadmap. Keep it out of cleanup commands. Do not include secrets, personal paths, campaign data, copied logs or credentials. Use fictional reproductions. Keep routine product documentation separate.

Keep a short header with the branch, baseline and candidate commits, package hashes, platform, current phase and next action. Add a finding as soon as you encounter friction. Update the same entry on retest. Use this format for defects, missing features, confusing docs and successful simplifications.

~~~text
AF-C-001  <short title>  |  blocker / regression / friction / success
State      open / awaiting Artificium / retest / verified / deferred
Owner      Concordium / Artificium / maintainer
Context    phase, public symbol, consumer file and tested pin
Reproduce  smallest synthetic setup, command or call
Expected   baseline behavior or documented contract
Observed   actual result, impact and evidence
Decision   workaround, cost, requested change or reason to keep local
Retest     replacement pin, check and result, remaining risk
~~~

After each phase, summarize code removed versus added, dependency changes, build time, checks passed or skipped, rollback result and **adopt / narrow / defer** recommendation. Flag existing failures separately. At a blocker or checkpoint, give the maintainer the branch or worktree, commit or uncommitted diff status and open IDs. The maintainer can ask the Artificium agent to review the file and diff directly. No automatic cross-chat notification exists.

## 1. Establish parity and trial Node staging

Use Node 24, a logged-in Apple Silicon Mac with Xcode tools, Gitleaks, rclone and a free port 8765. Use disposable homes, profiles, campaign fixtures and simulated GM connections. Do not stop unrelated processes. Keep `CONCORDIUM_LIVE_RELEASE` unset. Real Foundry worlds, hosted services, personal AI client settings, live accounts and publication require separate authorization.

**Baseline.** Run the applicable commands below at the unmodified starting commit in an isolated Concordium checkout. Preserve the original DMG, matching module ZIP and checksums outside the build output before rebuilding. Record known connection and recovery failures. Compare like-for-like builds with the same version inputs. Leave version derivation to `scripts/release.mjs`.

~~~sh
npm ci
npm test
npm run test:companion
npm run test:menu
npm run package:macos
npm run test:installer
~~~

**Candidate.** The server archive below updates the Node requirement from the completed `aa44a34` trial. Its version is unchanged. Use a fresh directory and refresh the server lock integrity. For a disposable trial use the packed archives in `../Artificium/out/`. Record the source commit from both `.dmg.json` files and verify the package digests against the handoff and those records. Require matching revision and a clean source tree for the Swift trial. A matching version alone cannot identify a draft. Stop the affected trial on a mismatch.

| Archive | SHA-256 |
| --- | --- |
| `artificium-build-0.1.0.tgz` | `4071a9d2e9abe52664cc90751fbb21ebc05266d4a98983f610b7817bc4ed6530` |
| `artificium-server-0.1.0.tgz` | `5bb5d06766678c77f5341d5dab9a0329a299597811e61864cd89f6d1d3647ec5` |
| `artificium-desktop-0.1.0.tgz` | `bb14166be27fddcccad917bd9497d5613d7fe9265c5bda0460bf4293b979b2f4` |
| `artificium-clients-0.1.0.tgz` | `4eadf73cef85ec41643c86589aa39762c3b1d078484cc12829e75673c33fa49d` |

Copy the verified archives into an ignored revision-specific trial directory as described above. From Concordium install the build helper with `npm install --save-dev "$trial/artificium-build-0.1.0.tgz"` using that directory for `trial`. Inspect the lock diff and repeat `npm ci`. Keep local archive references and trial locks out of commits. Never depend on a sibling source tree at build or run time.

Replace only the extraction, copy and verification portion of `installRuntime` in `scripts/package-macos.mjs`. Keep Concordium's archive acquisition, cache, digest and version pins. Call [`stageNode`](api-guide.md#stagenode) with the absolute archive path, existing private scratch parent, Darwin arm64 target and destinations `MacOS/node` and `Resources/Node-LICENSE.txt`. Copy the two verified files into the already populated `Contents` tree. Replacing that tree would discard app resources.

Repeat the checks above. Test a wrong digest and cleanup. Compare installed Node, license bytes, CLI, native binding, document reader, notices, signatures, module identity and registration. Ensure the build helper stays out of the app. Verify mount, copy, eject, launch, owned child, local MCP, simulated pairing, retained settings and campaign files, replacement and shutdown through `tests/installer.js`.

Use `CONCORDIUM_PREVIOUS_DIR` with a verified earlier installer set for a genuine upgrade. Test Alpha 2 to a later candidate when one exists. Record same-version replacement separately. Never manufacture a version bump to pass this gate. Restore the original packager, manifest and lock together in an isolated copy and repeat the build and installed checks. Preserve the trial diff.

## 2. Prove one complete workflow

Keep each subsequent change independently reversible. First reproduce the following workflow against the baseline, then repeat after each integration. Before replacing any working path, identify the duplicated code it removes and the new obligations it adds. If a draft API cannot preserve a contract, leave that path intact and add a finding.

Start from the companion, connect a local MCP client through the installed command, pair the synthetic GM tab, inspect a fictional actor, restart the companion and verify the correct world, access and pairing. Check that disconnecting one client leaves another usable. Exercise offline preparation as well. Report missing simulation coverage honestly.

| Boundary | Trial and acceptance criteria |
| --- | --- |
| SDK and capabilities | Trial the verified `artificium-server` archive as a runtime dependency. Verify its exact SDK v2 and Zod peers against the lock. Preserve schemas, annotations, errors, tool names, resource URIs, adapter selection and lazy guide delivery. Test changed permissions and stale calls. Keep direct SDK access where the catalog cannot express a contract. |
| Supervision and setup | Evaluate [`ArtificiumDesktop`](api-guide.md#artificiumdesktop) using the verified build-only source archive, as in [the builder](../scripts/build.mjs). Preserve the sidebar, preferences, existing control protocol, registration arguments, safe edits and installed/development differences. Check duplicate owners, deliberate stop, reopen, failure, restart and quit. No shared UI product is available. |
| Transport and recovery | Preserve the stdio control handshake and target selection in `server/stdio.ts` and `server/local.ts`. Keep bridge pairing, permissions, storage, GM operations and write safeguards in Concordium. Track backend work separately from clients. Report a lost write reply as unknown and inspect before retrying. |

**HTTP compatibility checkpoint.** Use `host.httpHandler` on the existing loopback listener with `legacy: "stateless"` and `modern: true`. Preserve `/mcp`, named targets and GM upgrades. Keep HTTP opt-in. Preserve the original handler for rollback. Configure `maxBytes` at 23 MiB and disable established stdio expiry. Measure concurrent usage before accepting any finite ceiling. Keep the validated target in the per-stream factory closure and recheck live scope at dispatch.

Before switching, capture the baseline for both protocol generations. Use [Decision 12](adr/0012-transport-selection.md). Neither HTTP generation should require a session ID for this trial. Test pinned, explicitly automatic and default clients simultaneously on default and named routes. Verify loopback, host, origin, bearer, size limits, per-request target checks, isolation across named routes, [separate connection and request limits](adr/0010-admission.md), overlapping calls, expiry and reconnect. Keep the GM bridge functional with MCP HTTP disabled. Escalate any loss of supported behavior before accepting it. Never silently add a fallback or weaken validation.

Retain server and configuration-writer locking until [Decision 11](adr/0011-ownership.md) passes mixed-version contention and rollback checks. The current Swift directory lock cannot replace this coordination.

## 3. Hand off the trial

Keep working on independent checks when a framework gap blocks one path. Retest fixes against a newly verified pin. Rehearse rollback for each boundary, including the prior compiler commands and handler. Follow Concordium's privacy hooks and staged review policy for any authorized commits.

Continue local porting with verified archives. Before releasing a consumer, require approved immutable release pins, a reviewed lock, clean CI without sibling checkouts, matching notices and a verified installed build. Separate live GM/player, actual AI client, first-install and release checks from synthetic evidence. Leave unverified cases open. Report the smallest useful next change and any maintainer decisions. Do not tag, release or change either other project.
