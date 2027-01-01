# ADR 0009 — Serve both MCP generations on one endpoint

**Accepted · Decision 9** · Replaces the HTTP restriction in [ADR 0007](0007-protocol-compatibility.md) and [ADR 0004](0004-stateful-http.md). [Admission](0010-admission.md) · [Verification](../testing.md#protocol-and-discovery)

## Context

Session-only HTTP would remove a capability of Concordium's existing endpoint. Per-request HTTP alone would lose the session boundary Mysterium uses for private state. Clients can arrive concurrently and the application cannot predict their revisions. SDK upgrades and client compatibility are separate decisions.

## Decision

Keep SDK v2 and direct SDK access. Support simultaneous stdio connections of both generations. When HTTP is enabled, serve both generations on the same authenticated loopback path unless the app explicitly requires a narrower policy. Use the [SDK's classification and routing](https://ts.sdk.modelcontextprotocol.io/v2/serving/legacy-clients) for each exchange. The first request must never select a mode for the whole listener.

- For session-based HTTP, exercise 2025-11-25 initialization, bind the issued session to its route and authenticate every follow-up. Preserve supported older clients through negotiation and compatibility tests. Check other working revisions against the baseline for that transport. [Decision 12](0012-transport-selection.md) also permits stateless older HTTP for applications that already serve those clients per request.
- For [2026-07-28 HTTP](https://modelcontextprotocol.io/specification/2026-07-28/changelog), use the SDK's per-request handler. Support discovery and direct requests without initialization. Never invent a persistent identity from an IP address, TCP socket, client description or shared credential.
- Reject malformed, disallowed or conflicting requests on the selected path. Never retry a failed dispatch through a second handler. Keep the same validation and permission requirements for both generations.

Use one application registration path. Expose the actual lifetime when state matters. Applications own continuation handles, their validity, access checks and retention. A shared bearer by itself cannot isolate two callers. For workflows that require a stable private binding, prove isolation or restrict access to persistent transports. A restriction that breaks a working integration requires explicit maintainer approval.

## Consequences and rollback

The framework owns routing and two SDK lifecycles. Each app avoids a parallel protocol implementation. Test pinned revisions, default negotiation and mixed traffic separately. A supported SDK revision alone proves no client workflow. Preserve existing commands, URLs and working clients across SDK upgrades. On lost compatibility, defer that adoption or restore the previous handler, dependency lock, configuration and tests together. Require fresh sessions after restart and reconcile uncertain writes without replay.
