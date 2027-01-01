# ADR 0011 — Separate application and server ownership

**Accepted · Decision 11** · [Desktop lifecycle](../architecture.md#desktop-ownership-and-readiness) · [Verification](../testing.md#concurrency-and-lifecycle)

## Context

Mysterium's desktop process owns a file lock across installed and development launches, even when its worker is stopped. A duplicate signals the original window. Concordium's server claims one local endpoint across profiles, checkouts and ports. Its CLI claims that same lock briefly for protected configuration changes while the server is stopped. A desktop-lifetime lock alone would prevent those edits or leave the CLI uncoordinated.

## Decision

Offer two independently usable mechanisms. The names below describe responsibilities. Public signatures and the underlying primitive remain open.

- **Application instance** — Acquire before creating a second UI or worker. Support a reopen request even during startup. Retain ownership while the server is stopped. The app chooses what to display.
- **Server lock** — Exclude competing servers and cooperating configuration writers for the chosen endpoint. Only its owner may clean a verified stale socket. Support short-lived writer ownership while the desktop remains open. The app chooses the endpoint, writers and permitted changes.

Distinguish contention from unsafe storage and other failures. Release on orderly exit and process death. Keep scopes private to each product. Each product adopts the mechanisms it needs.

## Alternatives and adoption

[Decision 13](0013-lock-compatibility.md) permits distinct native primitives and common verification. Compare dependencies, crash recovery, OS support and mixed-version contention. Two implementations with the same filename may use incompatible locking primitives. Never assume they exclude each other. Keep platform-specific details behind the implementation.

Use Lucerna to prove application ownership and Tabula to prove server and writer exclusion. Retain existing consumer locks until old and new versions contend correctly in both launch orders and rollback is verified. If a shared primitive cannot preserve both behaviors, keep the working implementations and share the observable contract and tests. The draft directory lock alone proves neither migration.
