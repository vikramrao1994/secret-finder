# SECRET-FINDER-001 — SECRET-FINDER-001 secret-finder CLI

The tables between `comforge:observed` markers are generated from the recorded
observations of the candidate commit. Do not edit them: change the code, verify again and
regenerate. Everything else is the author's narrative and is not verified by any tool.

## Provenance

<!-- comforge:observed provenance 6d9863d30a21ae6006b23691f5723ec422f29f18a309f33493200e5a6431dead -->
| | |
|---|---|
| Repository | `vikramrao1994/secret-finder` |
| Ticket | `SECRET-FINDER-001` |
| Issue | #3 |
| Specification digest | `947898faafdfa8e4c639a7b1fa4f9be22ff4c9f59cabf671e58912e2833fd759` (verified) |
| Base commit | `8ff8ed5e0cc2cfbce029db51a7c676fe92d792e1` |
| Candidate commit | `843b481b5e726d21e8d3984102e2b9a084034b78` |
| Candidate tree | `5f7ac63f617c9c49de7e6a313780f3a1bf353494` |
| Validation | PASS at 2026-12-02T10:13:52.166Z |
<!-- /comforge:observed provenance -->

## Changed behavior

Adds `secret-finder`, a Bun/TypeScript CLI that scans the added lines of a unified Git diff (`--diff-file`, `--stdin`, `--commit`, `--working-tree`) for private key headers, recognizable vendor tokens, credential-bearing URLs and hardcoded secret assignments, and reports file, destination line, rule and reason without the value. Exit 0 clean, 1 findings, 2 error. Comforge is a dev dependency only, enforced by `comforge.architecture.json`.

**Provenance:** the code was written outside the governed lifecycle (ungoverned commit `2eb9e76`, PR #2) and cherry-picked unchanged onto this initiative. Governance here covers the specification (#3, derived from #1), the isolated checkout, verification of the exact commit and this report, not the authoring.

## Validation

<!-- comforge:observed gates 6d9863d30a21ae6006b23691f5723ec422f29f18a309f33493200e5a6431dead -->
| Gate | Status | Detail |
|---|---|---|
| `typecheck` | **PASS** |  |
| `test` | **PASS** |  |
<!-- /comforge:observed gates -->

## Not run, skipped, failed or unavailable

<!-- comforge:observed not-passed 6d9863d30a21ae6006b23691f5723ec422f29f18a309f33493200e5a6431dead -->
Every recorded gate passed. Gates that were never recorded are not listed anywhere: a gate absent from the table above was not observed.
<!-- /comforge:observed not-passed -->

## Changed files

<!-- comforge:observed changed 6d9863d30a21ae6006b23691f5723ec422f29f18a309f33493200e5a6431dead -->
10 file(s) changed, +896 −1.

| Path | Change | + | − |
|---|---|---|---|
| `AI-LOG.md` | modified | 248 | 0 |
| `README.md` | added | 146 | 0 |
| `bun.lock` | modified | 26 | 0 |
| `comforge.architecture.json` | added | 99 | 0 |
| `comforge.hygiene.json` | added | 15 | 0 |
| `package.json` | modified | 4 | 1 |
| `src/cli.ts` | added | 89 | 0 |
| `src/scan.ts` | added | 159 | 0 |
| `test/scan.test.ts` | added | 109 | 0 |
| `tsconfig.json` | modified | 1 | 0 |
<!-- /comforge:observed changed -->

## Limitations

- Governed gates are `typecheck` and `test` only. The `@comforge/validation` policies (`bun run policy`) passed when run manually in the checkout, but are not trusted gates, so they do not appear in the table above.
- The four input modes were smoke-tested manually in Session 1 (AI-LOG §5), not under this initiative.
- Detection is rule-based: no entropy analysis, unprefixed tokens are missed, and secrets that are not on added lines are never seen. Untracked files are skipped by `--working-tree`. Full list in README.md.
