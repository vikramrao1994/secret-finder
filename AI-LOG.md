# AI-LOG — SECRET-FINDER-001

Record of the AI prompts, engineering decisions, Comforge usage and human verification for
[issue #1](https://github.com/vikramrao1994/secret-finder/issues/1). Entries are written as the
work happens. Nothing here is reconstructed after the fact; where something was not done or did
not work, it says so. No credentials, tokens or private details are recorded.

- **Agent:** Claude Code, model Claude Opus 5.5 (`claude-opus-5-5`), VS Code extension, auto mode.
- **Date:** 2026-12-02.
- **Toolchain observed:** Bun 1.4.1, Node 26.3.0, Git 2.50.1, macOS.

## 1. Prompt (verbatim, from the human operator)

```text
Read GitHub issue #1 (`SECRET-FINDER-001`) and treat it as the authoritative specification.

First, onboard this repository using the latest published Comforge packages and official
documentation at https://github.com/vikramrao1994/comforge. Install the relevant Claude Code
skills and actively use Comforge's specification-driven workflow, context routing, validation
and evidence capabilities wherever applicable.

Then implement the issue end-to-end. Keep the solution minimal, deterministic and explainable,
respecting the 30-minute challenge scope. Comforge must remain development infrastructure, not a
scanner runtime dependency.

Record actual AI prompts, engineering decisions, Comforge tool usage and validation results. Do
not fabricate evidence or expose credentials.

Run all tests, verify every acceptance criterion and open a PR referencing the issue. Stop at the
human review boundary. Do not merge.

If Comforge adoption encounters friction, document it rather than rebuilding its capabilities
locally.
```

That was the only human prompt. Everything below is the agent's own work in that session.

## 2. Onboarding (Phase A)

Sources read: the Comforge README, `docs/getting-started/quickstart-cli.md`,
`docs/integrations/claude-code.md`, `docs/reference/cli.md`, `docs/reference/configuration.md`
and recipes 1 (governed initiative), 11 (context routing) and 13 (evidence report), all from
`github.com/vikramrao1994/comforge` on `main`.

| Step | Command | Result |
|---|---|---|
| Latest versions | `npm view @comforge/cli version` (and `knowledge`, `mcp`) | cli 0.13.1, knowledge 0.1.0, mcp 0.9.3 |
| Install (dev only, exact) | `bun add --dev --exact @comforge/cli@0.13.1 @comforge/knowledge@0.1.0` | installed; `npx comforge --version` → `0.13.1` |
| Config | `npx comforge init` (dry run), then `--write` | detected owner, name, `main`, `bun run typecheck` and `bun run test` |
| Skills | `npx comforge agent install --client claude-code` (dry run), then `--write` | four skills in `.claude/skills/`: history, handover, task-routing, delivery. Reviewed by the agent before committing |
| Governed sections | hand-added `specification`, `completion`, `security`, `context` | `security.credentials = {"source": "gh"}` so no token is placed in env files or config; `authorization.mode = "operator"` |
| Routing | `context/routing.json` + `npx comforge context check` | on `main` it reports `src`, `test` missing (they arrive with the implementation) |
| Health | `npx comforge doctor --json` | `ok: true`; one warning: config not yet on `origin/main` |

### Decisions

- **D1 — Comforge is a dev dependency only.** It lives in `devDependencies`; `src/` never imports
  it. The scanner runs with `bun src/cli.ts` and no Comforge install.
- **D2 — Not installing `@comforge/mcp`.** The CLI already covers the lifecycle, routing and
  evidence; the docs say Claude Code's connection to a project MCP server needs interactive
  approval, which this non-interactive session cannot give. The CLI path is the documented
  alternative ("CLI instead of MCP").
- **D3 — Operator authorization with the `gh` credential source.** Owner-signed grants need a
  private key on the owner's machine; an agent holding it could authorize itself. For a
  single-owner challenge repo, operator mode is the documented choice, and the token stays in
  the `gh` keychain.
- **D4 — Onboarding commit goes directly to `main`.** The repository was empty, and Comforge
  only trusts `comforge.config.json` from the pushed base branch. The implementation itself goes
  through a branch and a pull request.
