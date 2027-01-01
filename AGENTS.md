# Artificium agent guide

Artificium is a public, MIT-licensed framework for building independent desktop companions that expose tools, skills and resources to local AI clients through the Model Context Protocol (MCP). Mysterium and Concordium are the first consumers. Evaluate shared behavior by how consistently applications work for users and how easily developers can maintain them.

## Start each task

- Check `git status --short --branch` and inspect relevant changes before editing. Preserve unrelated work. Check the working tree again before handing off.
- Read the [product requirements and decisions](docs/PRD.md). Use the active roadmap when one exists. Distinguish accepted requirements from proposed sequencing and open decisions.
- Use the [API guide](docs/api-guide.md) for public exports and the [developer guide](docs/developer-guide.md) for integration, troubleshooting and handoff. Update signatures, examples and failure guidance alongside public changes. Check examples against the packed package.
- Read the relevant implementation, tests and build instructions before changing behavior. During planning, keep implementation, migrations and publication out of scope.
- Treat consumer checkouts as read-only references unless the user requests changes there. Read each repository’s own agent instructions. Use each consumer’s current `dev` revision for the inventory unless the task identifies another baseline. Record the commit inspected and distinguish local edits from committed behavior. Use `git show` or `git ls-tree` to inspect another revision without switching the consumer’s branch. Report missing evidence instead of guessing.
- Keep Artificium buildable and testable without sibling checkouts. Use repository-relative paths in documentation and synthetic examples in tests.

## Branches and releases

- `main` is the protected default and release branch. `dev` is the protected integration branch. Start new work from current `dev` on `feature/<name>`, `fix/<name>`, `docs/<name>` or `chore/<name>`. Continue existing work on its appropriate branch.
- Submit ordinary changes through pull requests to `dev`. Reserve `dev` to `main` for releases. Use merge commits or squash merges. Never push directly to either protected branch, force updates or bypass repository rules.
- Keep framework versions independent of consumer versions. Document public contract changes, upgrade steps and rollback. Preserve locked dependency graphs and review generated changes when applicable.
- Before release, verify the exact candidate and packaged artifacts, report skipped checks and obtain maintainer approval. Publishing packages, tagging releases and changing consumer dependencies are separate actions. Do not infer permission from a request to write code or documentation.

## Choose the right layer

- Compare both consumers before extracting common behavior. Identify what each can remove, what must remain local and how to test the difference. Prefer a small helper or explicit callback over a general policy engine.
- Keep framework code free of game, service and product knowledge. Consumers supply tools, guides, resources, authentication flows, business rules, permissions, data access and write safeguards. Never import consumer code or rely on its private state.
- Share lifecycle and client connection mechanics. Give each client an identity and cleanup path. Let the application decide how clients share resources, schedule work and handle uncertain outcomes. Never automatically replay a potentially mutating operation.
- Keep UI optional. Applications must be able to use server and lifecycle functionality with their own views. Shared components, pages, layouts and themes remain individually replaceable.

## Build for three operating systems

Deliver macOS first. Linux and Windows are planned targets for both consumers. Keep portable code usable without SwiftUI, AppKit, Apple tooling or a running desktop shell.

- Keep platform-specific behavior together at the boundary where it is needed. Examples include menu bar or tray integration, credential storage, process control, local IPC, client configuration paths, signing and installers.
- Use platform-aware path and process APIs. Pass arguments separately and handle spaces, Unicode and platform-specific path rules. Avoid baking Unix sockets, POSIX signals, shell commands or macOS bundle paths into public contracts.
- Implement the platform in scope. Document meaningful gaps and report unsupported operations clearly. Avoid speculative backends and silent security downgrades.
- For each installer, test the packaged application on its target OS. Install and replace it in a disposable location, launch the installed executable, verify readiness and exercise local MCP without account credentials. Keep real user settings, credential stores and live services out of CI.
- Distinguish portable tests, platform simulations, native builds and installed-app checks. Claim support only for targets actually verified.

## MCP and client contracts

- Use the official MCP SDK for protocol behavior. Keep helpers thin and preserve direct SDK access. Check consumer SDK compatibility before exposing SDK-specific types.
- Use application-owned definitions for validation, registration, discovery and packaging. Keep skill descriptions concise. Load complete guides on demand. Preserve existing names, schemas, resource URIs, error semantics and client configuration unless a migration is explicitly planned.
- Validate at the boundary and check authorization again when executing. Discovery metadata cannot grant access. Keep stdio stdout exclusively for MCP traffic. Send redacted diagnostics to stderr.
- Keep HTTP opt-in, loopback-only and authenticated. Preserve origin and host checks. Keep per-application settings, endpoints and credentials separate. Preserve unrelated client registrations and user edits.

## Verify changes and protect private data

- Use the documented repository commands when available. When introducing the first executable component, document reproducible build and test commands alongside it. Keep ordinary tests offline and deterministic.
- Add regression cases for fixes. Test the public entry point for changed behavior, including failure and cleanup. Use synthetic fixtures, temporary profiles and local transports. Exercise each supported transport when shared behavior changes.
- Keep personal configuration, accounts, live sessions, signing identities, tokens, captured content and consumer data out of tests, logs, Git and CI. Never run live consumer workflows without explicit authorization. Keep required third-party licenses and attribution with distributed material.
- For documentation-only work, check relative links, paths, terminology and consistency with repository policy. Before committing, review the staged file list and diff for unrelated or private material, including generated files.
- Keep standing instructions here, product intent in the PRD and operational details in their relevant guides. Report what changed, which checks ran, what remains unverified and the next material decision. Distinguish local edits from commits, published artifacts and installed builds.
