# ADR 0010 — Separate persistent connections from concurrent requests

**Accepted · Decision 10** · Extends [ADR 0004](0004-stateful-http.md) for [mixed MCP](0009-mixed-mcp.md). [Lifecycle tests](../testing.md#concurrency-and-lifecycle)

## Context

A session can issue overlapping requests. Modern HTTP can issue successive requests without identifying a durable client. One counter cannot express both connection occupancy and concurrent load.

## Decision

| Quantity | Count and lifetime | Owner |
| --- | --- | --- |
| Persistent connections | Each stdio connection and initialized HTTP session occupies one shared slot, including while quiet. Reserve before asynchronous setup and release failed reservations. | Artificium enforces an app-selected limit, including one. |
| Concurrent requests | Each admitted MCP request across both transports occupies a separate request slot while active. A modern HTTP request uses only this pool. | Artificium enforces an independently configurable limit. |
| Backend resources and work | A resource may serve several clients, expire independently or outlive a connection. A dispatched operation may outlive its request. | Applications decide sharing, ordering, deadlines, cancellation, capacity and recovery. |

Report the counts separately. At persistent capacity, existing sessions can still call tools within the request limit. At request capacity, refuse excess work without evicting established clients. Cancellation and deletion bypass active request admission. HTTP cancellation still needs space for its POST body before parsing. Local status and stop controls remain independent. Bound pending input and long-lived streams explicitly. Never count a stream as a new persistent client.

**Decision 15.** An explicit `false` disables an individual persistent, request or stream ceiling. Continue tracking usage. Keep input bounds independent.

A strict single-connection policy requires restricting the endpoint to persistent transports. A request limit of one rejects overlapping requests without providing a queue or fairness guarantee. Neither limit identifies people or desktop applications.

## Consequences and rollback

Give persistent connections and requests separate cleanup paths. Release each reservation once. Invalidate pending setup and active scopes on generation changes. Distinguish handshake deadlines, established stdio lifetime and HTTP idle expiry. Protect active calls from idle expiry. A real disconnect can end a request while the application still tracks backend work.

Preserve existing product limits during trials. Measure new settings before adopting them. If the new accounting changes supported workflows, restore the previous host and configuration together. Avoid a shared scheduler until both products demonstrate the same requirement.
