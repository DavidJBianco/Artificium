# ADR 0008 — Prove the macOS draft before product trials

**Accepted** · [Requirements](../PRD.md) · [Roadmap](../roadmap.md#delivery-gates)

## Decision

Use Lucerna and Tabula to exercise the build, MCP, native supervision and client setup APIs together before starting consumer trials. Keep these APIs provisional. Qualify them again in each actual product before treating compatibility or savings as established. Keep releases and the two consumer integrations separately authorized.

## Why

A packaging trial alone gives little information about the API surface most likely to drive an application migration. A working vertical slice through both reference applications can expose problems with session ownership, guide loading, native startup and setup while changes are still inexpensive. The tradeoff is that the examples can agree on a design that fails in a real browser session, viewer or paired workspace.

## Boundaries

Use [Decision 8](0007-protocol-compatibility.md) for protocol compatibility. Prioritize the local stdio command. At the [inspected revisions](../inventory.md#evidence-and-limits), Concordium's native test helper creates the SDK client with default negotiation and Mysterium's desktop tests use the earlier initialization-based client. Neither test establishes support for a client requiring modern HTTP. Concordium's per-request handler can serve such clients today. Its adoption trial must identify and test affected client versions, preserve the original handler for rollback and defer adoption if compatibility is unacceptable.

Keep product ownership of access policies, backend queues, account storage, document editing and visual layouts. Revisit optional shared controls after the behavior layer proves useful. Retain public interfaces only when both products can delete meaningful duplicated work. A failed trial can restore that product's previous implementation and lock independently.
