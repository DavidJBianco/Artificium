# Artificium developer guide

[API guide](api-guide.md) · [Run the pilot](#run-the-pilot) · [Troubleshooting](#troubleshooting) · [Handoff](#verify-and-hand-off)

Use this guide when building a desktop companion or adopting one part of Artificium in an existing app. A **consumer** is an application that depends on Artificium. Its maintainer can delegate one small integration at a time to a coding agent.

**Availability.** The [four packages](../README.md#choose-packages) share a version and have provisional interfaces. The reference apps exercise all four. Both [local consumer trials](roadmap.md#4-verify-two-independent-adoptions) passed.

## Upgrade from 0.1.0

Version 0.2.0-rc.1 adds the optional [ArtificiumUI product](api-guide.md#artificiumui) to the desktop archive. Existing supervision, registration, client editing and MCP interfaces remain compatible. Update the package URLs and lock together, then link ArtificiumUI only in targets using the new views. Test a clean build and check that the installed app still owns every review and write. To revert, restore the previous views, target dependencies and 0.1.0 pins together.

## Install the packages

For a local trial, [run the pilot](#run-the-pilot) through `npm run test:packed` and use the verified archives in `out/`. For an approved release, choose the exact tag on [GitHub Releases](https://github.com/DavidJBianco/Artificium/releases). Use the download URLs of its four named package assets. GitHub’s automatic source snapshots lack the compiled JavaScript.

Set `source` to an absolute directory containing the verified archives or to the version-specific GitHub download directory ending in `/releases/download/<tag>`. Set `version` to the package version without a tag prefix. In the consuming project, select only the dependencies you need. This example adopts all four.

~~~sh
version=0.2.0-rc.1
npm install --ignore-scripts --save-dev \
  "${source:?Set source first}/artificium-build-$version.tgz" \
  "$source/artificium-desktop-$version.tgz"
npm install --ignore-scripts \
  "$source/artificium-server-$version.tgz" \
  "$source/artificium-clients-$version.tgz" \
  --save-exact @modelcontextprotocol/node@2.1.2 @modelcontextprotocol/server@2.4.0 zod@4.6.7
npm ci --ignore-scripts
~~~

Use Node 24 or Node 22.13.0 and later in the 22.x line. The [server manifest](../packages/server/package.json) specifies the engine range and exact SDK and Zod peers. Compile the [Swift source dependency](#adopt-swiftpm-from-make) during the build. Keep both development packages out of the runtime bundle and include required licenses. Compare each tarball’s SHA-256 with the approved handoff and its SHA-512 with the npm lock integrity value. Keep local trial paths out of Git. Commit approved version-specific URLs with the lockfile. Roll back the manifest, lock, native wiring and application changes together.

## Run the pilot

Work from the Artificium root on Node 24 with npm. The [portable tests](../tests/staging.test.mjs) also run on Node 22. No sibling projects are needed. Provision the locked dependencies and the registry metadata needed by the temporary installation once with network access.

~~~sh
npm ci --ignore-scripts --no-audit --no-fund
npm ci --prefix apps/lucerna --ignore-scripts --no-audit --no-fund
npm ci --prefix apps/tabula --ignore-scripts --no-audit --no-fund
npm run cache:inputs
~~~

Run the portable checks offline. Both commands compile the server and settings packages and their declarations. The test suite uses ephemeral loopback ports. The second command checks all four packed archives in `out/`, exercises clean dependency installation and calls Tabula headlessly. The [archive checks](testing.md#draft-coverage) use a separate empty cache for the Swift integrity test. For an unexpected registry cache miss, repeat provisioning with the same npm cache.

~~~sh
npm test
npm run test:packed
~~~

For the native checks use an Apple Silicon Mac, a logged-in desktop session and Xcode with SwiftPM. Provision the additional inputs once. To use an existing archive set `ARTIFICIUM_NODE_ARCHIVE` to its absolute path and skip the download. The [runtime pin](../scripts/runtime.mjs) applies to either source.

~~~sh
mkdir -p .cache
curl --fail --proto '=https' -o .cache/node.tar.gz https://nodejs.org/dist/v24.24.0/node-v24.24.0-darwin-arm64.tar.gz
~~~

Build and verify offline from the same revision. Allow space for temporary copies of the bundles and images. Use a clean commit for evidence that another developer can reproduce. After provisioning, `npm run verify:macos` runs `npm test`, `npm run test:packed` and the four commands below in order. A failing step stops the run.

~~~sh
swift test
npm run test:runtime
npm run build:apps
npm run test:apps
~~~

To build one installer use `npm run build:apps -- lucerna` or `npm run build:apps -- tabula`. The [builder](../scripts/build.mjs) puts the reference-only AppKit shell beside each app's entry point in a fresh SwiftPM project. The builder verifies the Swift source archive against the npm lock and the original source files, then builds a SwiftPM path dependency with automatic resolution disabled. It stages Node using the packed helper and installs the app’s own locked SDK dependencies plus the server and settings archives offline. It signs each app ad hoc and writes the DMG and build record to `out/`. Build both together before running the [installed test](../tests/integration/installed.mjs). A changed package checksum or Git revision requires a rebuild.

The installed test opens temporary windows and menu items. It mounts each image read-only, copies the bundle, ejects the image and launches the installed executable under a disposable home. The test drives actual controls over inherited pipes with `--drive-ui`. It writes only synthetic registrations and never requires a user account with an external service. The executable and relay arguments remain separate even when paths include spaces.

When trying a reference app manually, open its status menu and choose **Copy MCP registration**. The JSON contains one entry keyed by application name. Review the installed paths before adding the entry to a local client's server map. Launch the app first and allow the simulated account in Lucerna. To undo the trial remove just that entry, quit the app and remove the bundle. Its private profile under `~/.artificium-lucerna` or `~/.artificium-tabula` remains separate. The automated checks use disposable homes and leave the clipboard alone.

Use the [CI workflow](../.github/workflows/pilot.yml) to compare host results. The macOS 15 job supplies one pair of installers for both native test hosts. Portable success alone establishes no installer support.

## Adopt SwiftPM from Make

Use the [Lucerna manifest](../apps/lucerna/Package.swift), [Makefile](../apps/lucerna/Makefile) and [builder](../scripts/build.mjs) as one reproducible example. The target is arm64 macOS 15+, Swift tools 5.9 manifests. The local example was exercised with Apple Swift 6.4.4. Record `swift --version` and `xcodebuild -version` on each native runner.

1. Preserve the existing direct `swiftc` command as a rollback target. In a separate temporary SwiftPM executable target include the same entry point, source files, compiler flags and frameworks. Keep assets, helper builds, signing and bundle assembly in Make.
2. Verify `artificium-desktop-0.2.0-rc.1.tgz` against its approved checksum and both `desktopPin` values. In the consumer trial run `npm install --ignore-scripts --save-dev "$trial/artificium-desktop-0.2.0-rc.1.tgz"` with `trial` pointing to the ignored directory containing the verified archives. Review the lock integrity and perform a clean `npm ci` including development dependencies. Keep the source package out of runtime dependencies and the app bundle. Include the MIT notice.
3. From the npm project root, `export ARTIFICIUM_SOURCE="$PWD/node_modules/artificium-desktop"`. Use `.package(path: source)` and `.product(name: "ArtificiumDesktop", package: "artificium-desktop")` as in Lucerna. The package identity follows the directory name. Use fresh SwiftPM caches for a moved build. The [local path dependency](https://docs.swift.org/swiftpm/documentation/packagemanagerdocs/addingdependencies/) has no SwiftPM version constraint or remote lock entry. The npm lock and archive digest pin the source. Leave unrelated Swift pins intact.
4. Invoke `make -f apps/lucerna/Makefile PROJECT="$project" ISOLATION="$temp" build` from Artificium for the example. In a consumer, copy the build rule into its own Make workflow and pass the same isolated paths as resolution. Use `swift build` with the same options plus `--show-bin-path` to locate the executable. Confirm the npm lock is unchanged. Avoid linking SwiftPM internals into a separate compiler invocation.
5. Exercise menu startup, commands, duplicate launch, child failure and shutdown in both development and installed bundles. To revert, restore the old source imports, original compiler target and dependency files together. Repeat the installed checks without changing the profile.

Use the [source archive](adr/0015-swift-source-archive.md) with the stable Swift toolchain. For a release, pin the approved version-specific GitHub Release asset URL in `devDependencies` and commit the npm lock. Keep local archive paths confined to trials. Restore the prior lock and source directory together for rollback.

## Start a task

1. Identify the repository you may change. Read its agent guide and check the branch and working tree. In Artificium, follow [AGENTS.md](../AGENTS.md). Work on the framework and examples here. Consumer repositories remain read-only unless separately authorized.
2. Write down one observable outcome, the existing entry point, the behavior to preserve and a rollback. Inspect the current implementation and its tests. Use the [inventory](inventory.md) as a map and recheck any source that has changed.
3. Choose the smallest dependency that makes common behavior consistent or removes duplicated work. An application can adopt a packaging helper while keeping its current SDK, server, native shell and release process.
4. Verify the change through the public entry point with synthetic data. Include a failure case and cleanup. Report gaps separately from passing checks.

| Task | Start here | Keep in the application |
| --- | --- | --- |
| Stage a bundled Node runtime | [Staging decision](adr/0001-runtime-staging.md) | Version and digest pins, acquisition, cache, layout, final signing |
| Expose a tool or guide | [Capability walkthrough](architecture.md#trace-one-capability) | Schemas, descriptions, permissions, errors, guide content and mutations |
| Manage connections | [Current host](api-guide.md#createhost) | Resource isolation, queues, deadlines and recovery |
| Own a desktop server | [Startup and shutdown](architecture.md#desktop-ownership-and-readiness) | Consent, credential access, activation, UI and restart policy |
| Update client registrations | [Settings and private data](architecture.md#settings-identity-and-private-data) | Which clients to configure, user approval and conflict handling |

## Adopt one build step

Suppose an app already downloads Node, verifies it, copies it into a bundle and signs the app. Start by capturing the executable path, version, CPU, license bytes, client command and installed startup behavior. Keep the original build reproducible.

1. For a trial, install the packed helper as a development dependency in an isolated project. Check that the build works without a workspace link or sibling checkout. Keep using verified local archives during porting. Before releasing the application, use the exact approved GitHub Release asset URL and review the lockfile integrity. See [package distribution](architecture.md#package-distribution).
2. Keep the app's archive override and download logic. Supply a local archive, reviewed pin, explicit target and fresh output location. Copy only verified output into the candidate. Discard a failed candidate and keep the previous installation intact.
3. Preserve the app's own resources and license destination. Exclude the build helper from the shipped application. Compare the installed result with the baseline, including a deliberately incorrect archive digest.
4. Restore the previous build step, manifest and lockfile together to roll back. Rebuild and repeat the same installed checks. A second application should be able to stay on its existing pin throughout.

## Trace a request

The first reference apps illustrate two startup paths. Lucerna waits for synthetic consent before serving `list_documents`. Tabula starts automatically and serves `list_notes` without a connected workspace. Both tools read fictional data.

1. The native shell starts and owns the server. A local AI client launches the registered stdio relay. The relay forwards bytes to that app's running server. A stopped server stays stopped.
2. The official TypeScript MCP SDK v2 handles protocol messages. Keep stdout reserved for MCP. Send redacted diagnostics to stderr. Record which protocol revision each client used.
3. Validate arguments, check current scope and authorize each call. A cached tool listing grants no access. For a guide, advertise the summary and return the full Markdown only when requested. Verify a normal read works without fetching the guide.
4. On disconnect, release only that client's resources. If a write loses its reply after dispatch, report the outcome as unknown and inspect state before deciding how to recover. Never replay it automatically.

**Transport policy.** Use [transport selection](adr/0012-transport-selection.md) and [the host options](api-guide.md#createhost) to preserve existing behavior. Stdio and session HTTP each occupy persistent slots. Per-request HTTP has no persistent client identity. Calls compete for a separate request budget. Multiple requests can share a session. Check permissions for each call.

## Choose a client connection

**Choose the client first.** Offer stdio by default and authenticated loopback HTTP only when the application has enabled it and the client can reach it. Use one registration per server and target. Preview a transport change and preserve user edits. Offer [copyable Swift snippets](api-guide.md#artificiumdesktop) and, where the user approves a named target, [automatic setup](api-guide.md#automatic-client-configuration). Keep setup separate from launch and from the MCP tool surface.

| Target | Local setup |
| --- | --- |
| [Codex host](https://learn.chatgpt.com/docs/extend/mcp) | The ChatGPT desktop app, Codex CLI and IDE share a configuration for the same Codex host. Use the stdio command or Streamable HTTP URL and `bearer_token_env_var` in the selected `config.toml`. Avoid duplicate entries. |
| [Claude Code](https://code.claude.com/docs/en/mcp) | Generate a project `.mcp.json` fragment for stdio or HTTP. For private user setup prefer the client's own `claude mcp add` flow. Claude Code can also import Claude Desktop servers. Check existing entries first. |
| Claude Desktop | Keep local stdio setup separate. The Claude Code project fragment belongs to the coding client. |
| Account or web connectors | Use the provider's setup flow. A cloud service cannot reach the companion by using its own loopback address. |

HTTP templates reference a variable supplied independently to the client. Confirm the client can resolve that reference and connect to the running companion on the same machine. Keep credentials out of snippets, project files, command arguments and logs. Leave HTTP off when token delivery is unavailable. Do not export application secrets into the environment automatically. Review project scope before sharing files.

**Prefer the installed stdio registration for local clients.** [Claude Desktop extensions](https://support.claude.com/en/articles/11725091-when-to-use-desktop-and-web-connectors) support local processes. [ChatGPT remote custom MCP connections](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt) use a remote endpoint or a configured Secure MCP Tunnel. A desktop window does not establish local network access. The draft provides no tunnel, public listener or remote authorization service. Neither product was tested directly.

**To try HTTP locally**, stop the reference server, select **Enable local HTTP** and start it again. Each launch chooses a loopback port and generates a new synthetic bearer secret. The URL and token are in `http.json` inside the private app profile while enabled. Use only a trusted local client. Never commit, log or paste that file into chat. Normal shutdown removes it. After abnormal termination a leftover credential is stale and the next launch clears it. Both apps use **Sample settings only**. Select a target and transport, then **Check**, **Configure** or **Remove**. The controls only edit synthetic files in `Fixtures` under the app profile. A different registration remains untouched. The example does not provision an environment variable or configure a real client.

In a consumer, show the actual file and scope before confirmation. Treat Claude Code project settings as potentially source-controlled. Obtain explicit project selection and explain any installed paths that would be shared. Keep Codex user configuration separate from ChatGPT account connectors. Check for duplicate servers when the [Claude Code desktop interface](https://code.claude.com/docs/en/desktop) can also see Desktop integrations. Never turn HTTP on just to configure a client. If the listener port or installed path changes, recheck and offer a reviewed repair.

The [older HTTP protocol](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) permits serving clients with or without sessions. If issued an ID, retain it until explicit termination, expiry or restart. Send the bearer credential every time. [Modern HTTP](https://modelcontextprotocol.io/specification/2026-07-28/changelog) has no session IDs. Both examples support both generations on one path. Lucerna limits private page and preview operations to persistent clients. Tabula shares a listener with a synthetic WebSocket and keeps named workspaces independent. Verify actual client selection through multiple calls.

## Troubleshooting

Start at the first failing command in [Run the pilot](#run-the-pilot). For a packaging defect reproduce the smallest failing [API call](api-guide.md#run-a-complete-example) before rebuilding a disk image. Error messages below are diagnostic clues. Avoid branching on their exact wording.

| Symptom | What to check and how to recover |
| --- | --- |
| Cannot find `artificium-build` or a package subpath is unavailable | In the workspace run the root locked install. In a separate project install the packed archive locally. Use the named import from `artificium-build`. Check `npm ls artificium-build` in the failing project. |
| `ENOTCACHED` during `test:packed` or `build:apps` | Check `npm config get cache` in the setup and test shells. A locked install may leave individual archives or SDK peer metadata absent. npm 10 can also report this as an undefined peer version with ERESOLVE. Repeat `npm run cache:inputs` during provisioning. For a missing server package also repeat the locked install under the affected app directory. Keep test execution offline. |
| `EPERM` or `EACCES` from npm | Identify the denied path. If the cache is unwritable, use a private writable cache for both provisioning and testing. For example, in a POSIX shell at the repository root run `export npm_config_cache="$PWD/.cache/npm"` before provisioning. Avoid elevating npm or changing ownership of unrelated files. |
| `Node staging requires an Apple Silicon Mac` or `Unsupported Node target` | Run `node -p "[process.platform, process.arch]"`. Native staging requires `darwin` and `arm64` in the running Node process and in the options. On other hosts use the portable tests. On Apple Silicon check for a translated x64 Node installation. |
| `Invalid staging path` or a missing archive | Pass absolute input and scratch paths. Check the archive override and make sure the parent already exists. Pass relative, separate destinations under the new stage. See [path rules](api-guide.md#stageoptions). |
| `Archive digest mismatch`, missing member or unexpected archive path | Recheck the version, platform, CPU and archive format. On macOS compare `shasum -a 256 .cache/node.tar.gz` with the [reviewed pin](../scripts/runtime.mjs), using the override path if set. Reacquire a corrupt input separately. Never replace the trusted digest with a value from a rejected download. |
| Signature failure, probe timeout or `Unexpected Node build` | Run `npm run test:runtime` to isolate staging. Verify the host architecture and execution permissions on the scratch volume. Discard the failed candidate. Keep signature verification enabled and preserve the previous installation. |
| Installer record, checksum, resource or signature mismatch | Compare the Git revision and the package checksum with both `.dmg.json` records. Rebuild both apps together after any package or revision change. For retained installers restore the exact recorded inputs and revision. Editing a signed bundle invalidates its evidence. |
| A menu or window assertion fails, or a duplicate exits with status 2 | Confirm a logged-in Mac desktop session and a fresh private home. Status 2 indicates a duplicate. Status 3 indicates an ownership or storage error. Quit only a copy you own. Preserve another user's process and profile. A headless check cannot establish window behavior. |
| `Cannot reach the desktop server` or no tools appear | Start the installed app, allow simulated consent in Lucerna and wait for **ready**. Copy the current registration again if the app moved. Keep the bundled Node command and relay argument separate. A stopped app intentionally refuses connections. Inspect redacted stderr and keep stdout reserved for MCP. |
| HTTP 401 or 403 | Use the current launch's credentials, exact numeric loopback host and correct origin. Never disable the checks. |
| HTTP 400 or 404 | Check the path and protocol version. A session from a prior run, another route or an idle client can expire. Initialize a fresh session and inspect the state of any outstanding write before taking another action. |
| HTTP 429, capacity 503 or a new relay closes | Inspect `count`, `activeRequests` and `activeStreams` independently. Check idle sessions and pending upload bounds. A client that closes without DELETE can retain its slot until expiry. Do not automatically retry a write. |
| An empty Claude settings file fails inspection | Back up the file privately. Initialize an intentionally empty file with `{}` and inspect again. Avoid overwriting existing malformed content. |
| A clean exit reports failure | Check whether the launch reached readiness and a current stop receipt was available. See [external stops](api-guide.md#cooperative-shutdown-and-external-stops). |
| Disk image remains attached | Close any open files in the disposable mount and eject that image. Confirm detachment before removing the preserved scratch directory. The Applications link on the image points to the system Applications folder. Never install through it during a test. |

When reporting a failure, include the failing phase, host OS and CPU, build Node version, package pin, tested revision, error class and whether cleanup completed. Redact personal paths. Exclude environment dumps, account data, client files and raw MCP payloads.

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

## Opt in to SwiftUI

Use the [SwiftPM path dependency](#adopt-swiftpm-from-make) with a locally verified candidate containing [ArtificiumUI](api-guide.md#artificiumui). Add `.product(name: "ArtificiumUI", package: "artificium-desktop")` to each target importing it. Compare [Lucerna](../apps/lucerna/Package.swift) with [Tabula](../apps/tabula/Package.swift) and the [example shell](../apps/support/ExampleShell.swift). No resource bundle, remote resolution or additional server dependency is needed.

1. Check the actual archive digest. Older trial archives with the same version contain only the desktop product. For a missing product, check the installed manifest and the package directory name before rebuilding with a fresh isolated SwiftPM cache.
2. Supply plain display strings from the current model. Offer a flexible width and room for wrapped rows, with scrolling for long reviews. Keep actionable controls outside text selection. On an inspected target or revision change, clear the summary and disable apply until a new review succeeds. A saved setting does not establish a live connection.
3. When adopting [shared panels](api-guide.md#shared-panels), check that the archive includes `CompanionPanels.swift`. Before changing the app, capture the old view and keyboard mapping. Verify the new shortcuts from a clean profile, confirm that changing a client cannot write, and compare each expanded manual snippet and copied value with its expected registration. Check the [automatic setup action](family-ui.md#fourth-trial--automatic-setup-and-about) with missing, matching and conflicting entries. Change the file between inspection and approval and verify that the app neither switches actions nor overwrites the edit. Exercise cancellation, backup failure and a failed copy with a private pasteboard. Verify appearance after relaunch, narrow layouts and the installed About license. Roll back individual panels by restoring the local view and matching action bindings.
4. Run `swift test` in a logged-in Mac session and `npm run verify:macos` with the [provisioned inputs](#run-the-pilot). Inspect both appearances, narrow widths, keyboard and assistive technology behavior in the adopting app. For rollback, restore local views, remove the UI product from the affected targets and restore the prior build-only archive, lock and clean build together. No profile migration is involved.

### Check the license sheet

Use the [shared license sheet](api-guide.md#shared-panels) with the complete UTF-8 text read from the installed bundle. Keep file access and failure guidance in the app. If the symbol is missing, verify the archive contains `CompanionLicenseSheet` and rebuild with the matching digest. The published 0.1.0 archive predates the UI product.

Compare the distributed file byte for byte with the app’s LICENSE. Check one and two credit lines in light and dark modes. Compare the words and punctuation of every displayed paragraph with the file, scroll to the end, and exercise Done and Escape. A missing or blank file should show the recovery message. For unexpected breaks, check the heading and blank lines between paragraphs. Keep the source license intact. To roll back, restore the app’s previous sheet and matching package together.
