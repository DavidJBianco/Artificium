# Artificium developer guide

Use this guide when building a desktop companion or adopting one part of Artificium in an existing app. A **consumer** is an application that depends on Artificium. Its maintainer can delegate one small integration at a time to a coding agent.

**Availability.** This revision contains plans only. No package has been released. Use the [roadmap](roadmap.md#delivery-gates) for sequencing and the [PRD](PRD.md) for requirements. Check the exports, tests and documentation at the actual dependency pin before writing an import. If a required interface is missing, report the gap and preserve the working local path.

## Start a task

1. Identify the repository you may change. Read its agent guide and check the branch and working tree. In Artificium, follow [AGENTS.md](../AGENTS.md). Work on the framework and examples here. Consumer repositories remain read-only unless separately authorized.
2. Write down one observable outcome, the existing entry point, the behavior to preserve and a rollback. Inspect the current implementation and its tests. Use the [inventory](inventory.md) as a map and recheck any source that has changed.
3. Choose the smallest dependency that removes duplicated work. An application can adopt a packaging helper while keeping its current SDK, server, native shell and release process.
4. Verify the change through the public entry point with synthetic data. Include a failure case and cleanup. Report gaps separately from passing checks.

| Task | Start here | Keep in the application |
| --- | --- | --- |
| Stage a bundled Node runtime | [Staging decision](adr/0001-runtime-staging.md) | Version and digest pins, acquisition, cache, layout, final signing |
| Expose a tool or guide | [Capability walkthrough](architecture.md#trace-one-capability) | Schemas, descriptions, permissions, errors, guide content and mutations |
| Manage connections | [Client limits](adr/0004-stateful-http.md) | Resource isolation, queues, deadlines and recovery |
| Own a desktop server | [Startup and shutdown](architecture.md#desktop-ownership-and-readiness) | Consent, credential access, activation, UI and restart policy |
| Update client registrations | [Settings and private data](architecture.md#settings-identity-and-private-data) | Which clients to configure, user approval and conflict handling |

## Adopt one build step

Suppose an app already downloads Node, verifies it, copies it into a bundle and signs the app. Start by capturing the executable path, version, CPU, license bytes, client command and installed startup behavior. Keep the original build reproducible.

1. For a trial, install the packed helper as a development dependency in an isolated project. Check that the build works without a workspace link or sibling checkout. For adoption, use the exact approved GitHub Release asset URL and review the lockfile integrity. See [package distribution](architecture.md#package-distribution).
2. Keep the app's archive override and download logic. Supply a local archive, reviewed pin, explicit target and fresh output location. Copy only verified output into the candidate. Discard a failed candidate and keep the previous installation intact.
3. Preserve the app's own resources and license destination. Exclude the build helper from the shipped application. Compare the installed result with the baseline, including a deliberately incorrect archive digest.
4. Restore the previous build step, manifest and lockfile together to roll back. Rebuild and repeat the same installed checks. A second application should be able to stay on its existing pin throughout.

## Trace a request

The first reference apps illustrate two startup paths. Lucerna waits for synthetic consent before serving `list_documents`. Tabula starts automatically and serves `list_notes` without a connected workspace. Both tools read fictional data.

1. The native shell starts and owns the server. A local AI client launches the registered stdio relay. The relay forwards bytes to that app's running server. A stopped server stays stopped.
2. The official TypeScript MCP SDK v2 handles protocol messages. Keep stdout reserved for MCP. Send redacted diagnostics to stderr. Record which protocol revision each client used.
3. Validate arguments, check current scope and authorize each call. A cached tool listing grants no access. For a guide, advertise the summary and return the full Markdown only when requested. Verify a normal read works without fetching the guide.
4. On disconnect, release only that client's resources. If a write loses its reply after dispatch, report the outcome as unknown and inspect state before deciding how to recover. Never replay it automatically.

For later HTTP integration, follow the [protocol policy](adr/0007-protocol-compatibility.md). Stdio can serve both protocol generations where practical. Optional HTTP initially uses authenticated loopback sessions on MCP 2025-11-25. Each stdio connection or HTTP session occupies one slot. Two requests in a session share its slot. A session ID never replaces authentication.

## Verify and hand off

Run ordinary tests offline in disposable profiles with synthetic credentials. Keep personal client files, signing identities, accounts and live services outside the test. Follow the [isolation rules](testing.md#isolation-rules).

For a packaged change, install the exact artifact, remove the installation media and launch the installed executable. Correlate readiness with its owned child. Discover and call a tool through the installed registration, stop the shell and check for leaked processes. Verify replacement, coexistence and removal using the [installed application gate](testing.md#installed-application-gate). Record same-build replacement separately from a prior-version upgrade.

Use this handoff format for another developer or agent.

- **Scope** — Repository, revision, package pin and public entry point changed.
- **Behavior** — What the app can remove, what stays local and any compatibility change.
- **Evidence** — Commands, platform, artifact digest, successful and failed scenarios, skipped checks and remaining uncertainty.
- **Rollback** — Files and pins to restore, followed by the checks that prove recovery.
- **Next owner** — Identify any consumer work or release decision that still needs separate authorization.

Framework work can finish with a tested candidate and this handoff. Each application maintainer decides whether and when to adopt it.
