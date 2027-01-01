# ADR 0012 — Select transports and legacy session behavior independently

**Accepted · Decision 12** · Refines [mixed MCP](0009-mixed-mcp.md) and [admission](0010-admission.md).

## Context

The protocol generation alone does not tell us whether an older HTTP client maintains a session. Concordium serves older and modern clients per request. Mysterium uses persistent state for navigation and viewer reads. Automatically enabling modern discovery could move a previously working client to a protocol without the state it needs.

## Decision

Enable stdio independently. HTTP requires explicit setup. When enabled, select one policy for older requests per listener and separately enable or disable modern per-request serving. Use SDK classification on each exchange. Never infer a missing session ID means the client wants a different policy. Keep authentication and route checks identical in standalone and embedded use.

| Initial migration or fixture | Stdio | Older HTTP when enabled | Modern HTTP when enabled |
| --- | --- | --- | --- |
| Mysterium | Both generations after SDK parity | Stateful | Disabled pending private state and account isolation evidence |
| Concordium | Both generations | Stateless | Enabled |
| Lucerna and Tabula | Both generations | Stateful | Enabled for compatible workflows |
| Automated host fixtures | Enabled and disabled | Stateful, stateless and disabled | Enabled and disabled |

For compatibility with existing draft callers, an HTTP configuration without policy flags retains session-only serving. HTTP-only hosts explicitly disable stdio. Turning off both HTTP generations means omitting the listener or handler. Do not count a stateless older exchange as a persistent connection.

## Consequences

Use one registration path. Application code sees the actual scope lifetime. A private handle alone cannot authenticate a returning caller. Enforce restrictions during discovery and execution. Keep private state within its allowed lifetime and invalidate pending work before an account switch. The application controls when to admit fresh work after the change.

Prove automatic negotiation and explicit revisions through a second call. Preserve existing URL, command and configuration formats. Restore the previous host and dependency lock together if compatibility fails.
