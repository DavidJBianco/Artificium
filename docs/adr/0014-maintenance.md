# ADR 0014 — Weigh consistency and maintenance cost per adoption

**Accepted · Decision 14** · [Requirements](../PRD.md#3-extract-proven-common-behavior)

An optional component can help one product or remove duplicate verification work without replacing the same lines in both applications. Evaluate the combined ongoing cost of Artificium and both consumers. Each adoption remains independent.

For each candidate, record the behavior and tests replaced, code retained, dependency and platform costs, build time, verification coverage, compatibility and rollback. Include the ongoing cost of documentation, releases and supporting multiple pins. Explain any benefit from a shared test suite even if implementations differ.

Consistent setup, status, failure handling and recovery across applications are benefits in their own right. Verify them with equivalent scenarios. Keep an extraction when consistency, assurance or maintenance savings justify its cost. Narrow or retire it when they do not. A possible second user alone does not justify a new abstraction. Continue to compare both applications before expanding a shared contract.
