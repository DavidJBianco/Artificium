# ADR 0007 — Select MCP protocol revisions by transport

**Superseded · Decision 8.** [Decision 9](0009-mixed-mcp.md) replaces the initial wire policy below. [Decision 10](0010-admission.md) defines admission.

The following records the original decision for the first draft.

## Context

The [2026-07-28 MCP revision](https://modelcontextprotocol.io/specification/2026-07-28/changelog) removed the initialization handshake and HTTP session IDs. The [TypeScript SDK v2](https://ts.sdk.modelcontextprotocol.io/v2/protocol-versions.html) supports both protocol generations. Selecting the SDK major alone leaves the wire behavior unspecified.

## Decision

Use the official TypeScript SDK v2 exclusively. Keep direct SDK access. No SDK v1 adapter or protocol translation is planned.

| Transport | Initial policy | What occupies a client slot |
| --- | --- | --- |
| Stdio | Support both 2025-11-25 and 2026-07-28 where practical. Test and report each supported revision per entry point. | One live stdio connection, regardless of the opening exchange. |
| Optional Streamable HTTP | Use the 2025-11-25 revision with sessions, loopback binding and authentication on every request. | One initialized HTTP session until termination, idle expiry or invalidation. |

Use a single limit across both transports. Keep the first reference pilot stdio-only. For stdio, exercise the older initialization handshake and modern per-request protocol separately. A modern client may use discovery without an initialization handshake. Never require that handshake as evidence of a successful modern connection.

For HTTP, use the [SDK's session-capable transport](https://ts.sdk.modelcontextprotocol.io/v2/serving/sessions-state-scaling) with a generated session ID and one transport per session. Route subsequent requests by ID after checking credentials and scope. Reject unsupported protocol requests before tool dispatch. Do not silently serve stateless HTTP, infer session identity from credentials or count requests as clients.

## Tradeoffs and revisit point

This preserves Decision 5 and excludes modern-only HTTP clients from the initial endpoint. Concordium's current per-request handler can serve modern HTTP. Its migration would narrow compatibility. Before implementing shared HTTP, review the clients that need it and record that impact. Retain this baseline unless a separate decision changes how to enforce connection limits with modern HTTP. No automatic fallback or parallel HTTP implementation is authorized.

## Adoption and rollback

Prove the supported combinations in Lucerna and Tabula before separately authorized consumer work. Compare Mysterium's standalone host over stdio only and its installed desktop server over both transports. Capture Concordium's current HTTP behavior before switching handlers. Record incompatible clients and verify migration guidance. If the change is unacceptable, defer that consumer's HTTP adoption or restore its previous handler, tests, registration and lockfile together. Keep the other consumer independent.
