---
name: comforge-handover
description: Use when resuming an initiative, taking over someone's work, or asked what is done, pending or blocked for a ticket in a repository that uses Comforge.
---

# Resuming an initiative

1. `comforge context --initiative <TICKET> --agent` (MCP: `comforge_context` with `initiative`): stage, checkout head, whether validation is of that head, every blocker, the required literals and the next step, in one read.
2. `comforge status <TICKET> --agent` is smaller when the checkout does not matter.
3. History only when it is the question: `comforge_evidence` pages validations, publications and completions.
4. Verify: the recorded head against the checkout, and the evidence files the record names. A recommendation is not an authorization; every write is checked again by its own command.

Not for: a repository or ticket without local Comforge state (status answers not-found). Read its reports and git history instead.
