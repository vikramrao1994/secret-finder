# secret-finder

A small, deterministic CLI that scans the **added lines** of a Git diff for accidentally committed
credentials and reports the file, line number and a short reason. It never prints the secret value.

Specification: [issue #1 — SECRET-FINDER-001](https://github.com/vikramrao1994/secret-finder/issues/1).

## Install and run

Requires [Bun](https://bun.sh) ≥ 1.4 and Git. No network services or credentials are needed.

```sh
git clone https://github.com/vikramrao1994/secret-finder.git && cd secret-finder
bun install          # dev tooling only (TypeScript, test types, Comforge); the scanner has no runtime dependencies
bun src/cli.ts --help
bun test             # three automated tests
bun run typecheck
bun run policy       # Comforge architecture + hygiene policies (dev tooling)
```

`bun src/cli.ts` works without `bun install`. `bun run scan -- <mode>` is the same command.

## Input modes

Exactly one mode per run:

```sh
bun src/cli.ts --diff-file changes.diff         # a unified diff saved in a file
git diff main... | bun src/cli.ts --stdin       # a unified diff on standard input
bun src/cli.ts --commit HEAD~1                  # the changes a commit introduced (any revision Git resolves)
bun src/cli.ts --working-tree                   # staged + unstaged changes to tracked files (git diff HEAD)
```

Example output (synthetic values):

```text
app.yaml:4  github-token  GitHub token
app.yaml:5  url-credentials  connection URL with embedded password

2 potential secret(s) found. Values are not shown.
```

Exit status: `0` no findings (including an empty diff), `1` findings, `2` invalid arguments, an
unreadable file or a Git failure. That makes it usable as a pre-commit or CI gate:
`bun src/cli.ts --working-tree || exit 1`.

## How detection works

1. **Diff parsing** ([src/scan.ts](src/scan.ts)). The parser reads `+++` headers for the
   destination path, then `@@ -a,b +c,d @@` headers for the starting line. It counts context and
   added lines to compute each added line's number in the new file. Removed lines are skipped,
   and lines in deleted files (`+++ /dev/null`) are never reported. It tracks the hunk's
   remaining line counts, so an added line whose content begins with `++` is not mistaken for a
   header.
2. **Rules**, applied to each added line:

   | Rule | What it matches |
   |---|---|
   | `private-key` | `-----BEGIN … PRIVATE KEY-----` headers (RSA, EC, OPENSSH, PGP, PKCS#8) |
   | `aws-access-key` | `AKIA`/`ASIA` + 16 characters |
   | `github-token` | `ghp_`, `gho_`, `ghu_`, `ghs_`, `ghr_`, `github_pat_` |
   | `slack-token` | `xoxa-`, `xoxb-`, `xoxp-`, `xoxr-`, `xoxs-` |
   | `stripe-key` | `sk_live_`, `rk_live_` |
   | `google-api-key` | `AIza` + 35 characters |
   | `anthropic-key` | `sk-ant-` |
   | `url-credentials` | `scheme://user:password@host` with a literal password |
   | `hardcoded-secret` | a name ending in `password`, `passwd`, `pwd`, `secret`, `api_key`, `token`, … assigned a literal with `=`, `:`, `:=` or `=>` |

3. **Filtering of non-secrets.** A value is ignored when it is shorter than 6 characters; starts
   with `$`, `%`, `<` or `{` (`$VAR`, `${VAR}`, `%s`, `<placeholder>`, `{{ template }}`);
   references `process.env`, `os.environ`, `getenv`, `ENV[` or `secrets.`; is a number, boolean
   or null; or is a well-known placeholder (`changeme`, `xxxx`, `****`, `your-…`, `redacted`). For
   `hardcoded-secret`, an unquoted value containing `(`, `)`, `.` or `[` is treated as code, not a
   literal. The generic `hardcoded-secret` rule only runs when no specific rule matched the line,
   so one token is not reported twice.

Findings carry only the path, line, rule id and a fixed reason (for `hardcoded-secret`, the
variable *name*). The matched value is never put into a finding, so it cannot reach the output.

## Known false positives

- Long literal non-secrets assigned to a sensitive-sounding name, such as
  `token: refresh-on-startup` or `secret_key_name = "billing-prod"`.
- A bare identifier on the right-hand side in code: `password = userInput` (no quotes, dots or
  parentheses, so it looks like a `.env` value).
- Documentation or test fixtures that contain realistic example keys, such as AWS's published
  `AKIA…EXAMPLE`. There is no allowlist or inline suppression.

## Known false negatives

- Tokens without a recognizable prefix that are not assigned to a sensitive name: generic hex or
  base64 blobs, JWTs, and many vendors' keys (OpenAI, Azure, GCP service-account JSON
  `private_key_id`, Twilio, …). There is no entropy analysis.
- Secrets split across lines, concatenated at runtime, base64-encoded, or embedded inside a
  multi-line private key body (only the `BEGIN` header line is detected).
- Assignment names outside the keyword list (`DB_PASS`, `credentials`, `passphrase`).
- Values with 5 or fewer characters, and values that start with `$`, `<` or `{` even when they
  are real secrets.

## Unsupported cases and limitations

- `--working-tree` runs `git diff HEAD`. It covers staged and unstaged changes to **tracked**
  files only. Untracked files are not scanned until `git add`. It needs at least one commit.
- Only added lines are scanned, never a file's full content or Git history. A secret that was
  already in the file is not reported again.
- Merge commits are scanned against their first parent (`--diff-merges=first-parent`). Combined
  diffs (`diff --cc`) given via `--diff-file`/`--stdin` are not parsed.
- Binary files, and paths Git quotes with octal escapes, are not supported. The CLI sets
  `core.quotePath=false` so non-ASCII paths are emitted verbatim.
- One reason per rule per line. Line numbers refer to the destination (new) file.
- Text output only, no JSON or SARIF, no configuration file, no suppression comments.

## Security notes

- Git is run with `Bun.spawnSync` and an argument array, never through a shell. `--commit`
  refuses values starting with `-`, and resolves the revision with
  `git rev-parse --verify --end-of-options <rev>^{commit}` before using the resulting SHA.
- The test suite builds its synthetic credentials from fragments at runtime, so this repository
  never contains a complete token-shaped string.

## How Comforge was used

[Comforge](https://github.com/vikramrao1994/comforge) is **development infrastructure only**. It
is a dev dependency, `src/` never imports it, and the scanner runs without it.

| Capability | Used for | Outcome |
|---|---|---|
| `comforge init --write` | generated [comforge.config.json](comforge.config.json) with the repository's validation commands | worked |
| `comforge agent install --client claude-code --write` | four Claude Code skills in [.claude/skills/](.claude/skills/) | worked |
| `comforge doctor` | runtime, Git, configuration and credential checks (the token is never shown) | `ok: true` |
| `comforge context --task …` / `context check` | task routing via [context/routing.json](context/routing.json): class `implementation`, area `scanner`, its validation commands | worked |
| `@comforge/validation`: `comforge architecture validate` | [comforge.architecture.json](comforge.architecture.json) enforces issue #1's constraints as policy: no `@comforge/*` import from `src/` (`comforge-is-dev-only`), only `src/cli.ts` may use `node:fs`/`node:child_process` (`scan-is-pure`), `scan.ts` imports nothing, no cycles | pass; each rule was also shown to fail on an injected violation |
| `@comforge/validation`: `comforge hygiene validate` | [comforge.hygiene.json](comforge.hygiene.json): file references in README and AI-LOG resolve; no large files | pass; shown to fail on a broken link |
| `comforge knowledge search` | prior-decision search before implementing | worked; empty (new repository) |
| `comforge start` / `verify` / `report` / `deliver` | the governed spec → checkout → validated commit → evidence → PR lifecycle | **blocked**: see below |

**Friction.** Issue #1 was written by hand, so it has no Comforge digest marker. With
`specification.required: true`, `comforge start SECRET-FINDER-001 --issue 1` refuses it
(`specification-invalid`), and `comforge spec publish --issue 1` refuses to adopt it in place
(`conflict`). The two options left were to publish a duplicate specification issue or to relax
`specification.required` on `main`. Both are governance decisions for the repository owner, so
neither was taken. As a result, `verify`, `report` evidence manifests and `deliver` were not
used. Validation ran directly with `bun test`, `bun run typecheck` and `bun run policy`. The details are in
[AI-LOG.md](AI-LOG.md).

The full AI prompt, decisions and verification record are in [AI-LOG.md](AI-LOG.md).
