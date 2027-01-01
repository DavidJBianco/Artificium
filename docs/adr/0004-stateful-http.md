# ADR 0004 — Count stdio connections and stateful HTTP sessions

**Partly superseded · Decision 5.** [Decision 10](0010-admission.md) retains persistent slot accounting. [Decision 9](0009-mixed-mcp.md) replaces the session-only requirement and migration plan below.

The following records the original decision for the first draft.

## Context

A client limit of one must allow an admitted client to make several requests while preventing a second connection or session. [Mysterium](../inventory.md#client-and-protocol-contracts) already counts stdio connections and HTTP sessions together. Concordium currently counts open HTTP responses for diagnostics. A response can end between two calls by the same client.

## Decision

Use stdio and optional authenticated, loopback-only **stateful Streamable HTTP** in Artificium, Lucerna and Tabula. [Decision 8](0007-protocol-compatibility.md) selects MCP 2025-11-25 for HTTP. The 2026-07-28 revision has no HTTP sessions. Both consumers will use this model on adoption. Maintain one client limit per application server across both transports. Applications choose the limit and idle policy.

- One stdio connection or initialized HTTP session occupies one slot. Parallel calls, streams and subsequent requests within a session reuse its slot. Two sessions from the same application occupy two slots.
- Reserve capacity before asynchronous setup. Release failed reservations. End an admitted lifetime exactly once on stdio disconnect, HTTP session termination or idle expiry, or server invalidation. Closing one HTTP response leaves the session intact.
- Use SDK v2 session handling. Authenticate each request and check its target and current permissions. Session identity alone grants no access.
- Track backend resources and operations independently. A client can leave while its work continues. Never replay an uncertain write on reconnect.

## Alternatives and costs

Counting active exchanges would reject overlapping requests from one client and admit alternating requests from different clients. Assigning separate credentials to identify applications would add enrollment and revocation work beyond the requested connection limit. Stateful HTTP adds session storage, expiry and cleanup. Abandoned sessions can occupy capacity until expiry. Clients must initialize and reuse the issued session ID. Artificium will have no stateless fallback.

## Adoption and rollback

Prove the same limit in Lucerna with isolated contexts and Tabula with a shared backend before consumer changes. Keep the [SDK decision](0002-sdk.md) separate from the change in HTTP behavior. Retain Mysterium's existing combined limit during its migration.

Before shared HTTP implementation, review the impact on clients requiring 2026-07-28 HTTP. In a separately authorized Concordium change, replace the stateless MCP handler and response-based client accounting with session routing and cleanup. Preserve the default and named target routes, request guards, body limit and separate GM WebSocket. Bind each session to its selected route and revalidate the current target on every call. Reject cross-target reuse and stale access. Keep pairing and pending operations independent of MCP session teardown.

Document the supported revisions, loss of modern HTTP support, initialization and reconnect requirements. Update consumer fixtures, status reporting and setup guidance together. Verify source and installed clients before adoption. If the trial fails, restore the previous consumer handler, accounting, tests and dependency lock together, restart and reconnect cleanly. Do not carry session IDs across restarts or maintain both HTTP models in the framework.
