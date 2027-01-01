# ADR 0013 — Allow product-compatible ownership primitives

**Accepted · Decision 13** · Clarifies [Decision 11](0011-ownership.md).

A macOS application can claim a file before opening its UI and notify an existing owner. A Node server and its configuration writers can instead contend for one SQLite transaction. Forcing both applications onto either primitive risks losing mixed-version exclusion or blocking legitimate edits.

Keep the two behaviors independently selectable. Share contention, owner-death, safe recovery and rollback checks. Preserve existing paths, notification names, exclusion boundaries and cooperating writers. Applications choose their mechanism and can keep an existing one. A common implementation must prove interoperability before adoption.

The reference draft offers Swift file ownership and Node SQLite exclusion. Lucerna temporarily retains its earlier directory lock alongside the file owner for compatibility. Tabula's UI directory lock is independent of its server lock. An application lock alone cannot prove an old child has finished. Verify endpoint release separately and fail closed on ambiguous ownership. Never delete or replace a lock file as part of handoff.

Before adoption, race installed and development builds in both launch orders. Check reopened windows, stopped-server edits, a surviving child and rollback. Reference tests cannot establish compatibility with specific product installations.
