---
name: comforge-delivery
description: Use when delivering, recovering or cleaning up a governed Comforge ticket: publishing its pull request and completion record. Not for ordinary commits.
---

# Delivering a governed ticket

1. `comforge context --initiative <TICKET> --agent`: clear every blocker first (uncommitted changes, missing trailer, unvalidated head).
2. `comforge verify <TICKET> --agent` on the exact head.
3. `comforge deliver <TICKET> --title "<title>" --result result.json --agent` without `--execute` is the plan: read it. Execute only with the owner's authorization for this ticket.
4. An interrupted delivery: `comforge recover <TICKET>`, plan first. After the merge: `comforge cleanup <PR>`.

Never: merge, approve, deploy, or treat a plan or a recommendation as an authorization.
