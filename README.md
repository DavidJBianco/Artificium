# Artificium

Artificium helps desktop applications expose tools, skills and resources to local AI clients through the Model Context Protocol (MCP). Each application owns its server, data, credentials, UI and release cycle.

## Choose packages

Artificium 0.2.0-rc.1 has four independently selectable packages under one version. Both Mysterium and Concordium completed [local migration trials](docs/roadmap.md#4-verify-two-independent-adoptions). The APIs remain provisional.

| Package | Install as | What it provides |
| --- | --- | --- |
| [`artificium-build`](docs/api-guide.md#stagenode) | Development dependency | Verify and stage a pinned Node runtime and license for an Apple Silicon Mac bundle. |
| [`artificium-desktop`](docs/api-guide.md#artificiumdesktop) | Development dependency | Compile `ArtificiumDesktop` with SwiftPM for server supervision, single-instance behavior and registration snippets. Optionally link [ArtificiumUI](docs/api-guide.md#artificiumui) for native presentation. |
| [`artificium-server`](docs/api-guide.md#createhost) | Runtime dependency | Serve MCP over stdio and optional authenticated loopback HTTP with SDK v2, admission limits and catalogs. |
| [`artificium-clients`](docs/api-guide.md#automatic-client-configuration) | Optional runtime dependency | Review and apply settings for Codex, Claude Desktop and Claude Code projects. |

## Get started

Use Node 24 for development. The server also supports Node 22 from 22.13.0. Native builds target macOS 15 or later on Apple Silicon. Windows and Linux desktop ports are planned.

- [Run Lucerna and Tabula](docs/developer-guide.md#run-the-pilot) to build and test the reference apps without accounts or sibling repositories.
- [Install the packages](docs/developer-guide.md#install-the-packages) from verified local archives during development. For a published version, use its [GitHub Release](https://github.com/DavidJBianco/Artificium/releases) assets and commit the consumer lockfile.
- [Explore the API](docs/api-guide.md), [troubleshoot an integration](docs/developer-guide.md#troubleshooting) or check the [roadmap](docs/roadmap.md).
