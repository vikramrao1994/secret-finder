// Pure, deterministic scanning: unified diff text in, findings out. No I/O here.

export interface AddedLine {
  file: string;
  line: number; // line number in the destination (new) file
  text: string;
}

export interface Finding {
  file: string;
  line: number;
  rule: string;
  reason: string; // never contains the matched value
}

/**
 * Extract added lines with their destination file and line number from a unified Git diff.
 * Hunk line counts from the `@@` header are tracked so that content lines that happen to start
 * with `+++` or `---` are never mistaken for file headers.
 */
export function parseAddedLines(diff: string): AddedLine[] {
  const out: AddedLine[] = [];
  let file: string | null = null;
  let newLine = 0;
  let oldLeft = 0;
  let newLeft = 0;

  for (const raw of diff.split("\n")) {
    const line = raw.endsWith("\r") ? raw.slice(0, -1) : raw;

    if (oldLeft > 0 || newLeft > 0) {
      const tag = line[0];
      if (tag === "+") {
        if (file !== null) out.push({ file, line: newLine, text: line.slice(1) });
        newLine++;
        newLeft--;
        continue;
      }
      if (tag === "-") {
        oldLeft--;
        continue;
      }
      if (tag === " " || line === "") {
        newLine++;
        oldLeft--;
        newLeft--;
        continue;
      }
      if (tag === "\\") continue; // "\ No newline at end of file"
      oldLeft = newLeft = 0; // malformed hunk: fall through to header handling
    }

    if (line.startsWith("diff --git ")) {
      file = null;
    } else if (line.startsWith("+++ ")) {
      file = parsePath(line.slice(4));
    } else if (line.startsWith("@@")) {
      const m = /^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
      if (m) {
        oldLeft = m[1] === undefined ? 1 : Number(m[1]);
        newLine = Number(m[2]);
        newLeft = m[3] === undefined ? 1 : Number(m[3]);
      }
    }
  }
  return out;
}

function parsePath(spec: string): string | null {
  let p = spec.split("\t")[0]!;
  if (p.startsWith('"') && p.endsWith('"')) p = p.slice(1, -1);
  if (p === "/dev/null") return null;
  return p.startsWith("b/") ? p.slice(2) : p;
}

// --- Detection rules ---------------------------------------------------------------------------

interface PatternRule {
  id: string;
  reason: string;
  pattern: RegExp;
}

// Specific, recognizable token formats. Patterns are anchored on vendor prefixes to stay precise.
const PATTERN_RULES: PatternRule[] = [
  { id: "private-key", reason: "private key header", pattern: /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----/ },
  { id: "aws-access-key", reason: "AWS access key ID", pattern: /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/ },
  { id: "github-token", reason: "GitHub token", pattern: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{22,})\b/ },
  { id: "slack-token", reason: "Slack token", pattern: /\bxox[abprs]-[A-Za-z0-9-]{10,}/ },
  { id: "stripe-key", reason: "Stripe live secret key", pattern: /\b[sr]k_live_[A-Za-z0-9]{16,}/ },
  { id: "google-api-key", reason: "Google API key", pattern: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { id: "anthropic-key", reason: "Anthropic API key", pattern: /\bsk-ant-[A-Za-z0-9_-]{20,}/ },
];

// scheme://user:password@host — the password part is captured for the placeholder check only.
const URL_CREDENTIALS = /\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@'"]+:([^\s@/'"]+)@/gi;

// <name ending in a sensitive word> <assignment operator> <value>
const ASSIGNMENT =
  /([\w.-]*(?:password|passwd|pwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token|token))["']?\s*(?:=>|:=|=|:)\s*(.*)$/i;

/** True when a value is clearly not a literal secret: env references, templates, code, placeholders. */
function isNonSecretValue(value: string): boolean {
  const v = value.trim();
  if (v.length < 6) return true;
  if (/^[$%<{]/.test(v)) return true; // $VAR, ${VAR}, %s, <placeholder>, {{ template }}
  if (/process\.env|os\.environ|getenv|ENV\[|System\.getenv|secrets\./i.test(v)) return true;
  if (/^(?:true|false|null|none|nil|undefined|\d+)$/i.test(v)) return true;
  if (/^(?:x+|\*+|changeme|password|secret|example|placeholder|your[_-].*|redacted)$/i.test(v)) return true;
  return false;
}

/** The assigned literal: a quoted string, or a bare token that does not look like code. */
function assignedLiteral(rhs: string): string | null {
  const quoted = /^(["'`])((?:\\.|(?!\1).)*)\1/.exec(rhs.trim());
  if (quoted) return quoted[2]!;
  const bare = /^[^\s,;#"'`]+/.exec(rhs.trim())?.[0];
  if (!bare) return null;
  if (/[().[\]]/.test(bare)) return null; // function call, member access, index: code, not a literal
  return bare;
}

export function detect(added: AddedLine[]): Finding[] {
  const findings: Finding[] = [];
  for (const { file, line, text } of added) {
    const hits: { rule: string; reason: string }[] = [];

    for (const r of PATTERN_RULES) {
      if (r.pattern.test(text)) hits.push({ rule: r.id, reason: r.reason });
    }

    for (const m of text.matchAll(URL_CREDENTIALS)) {
      if (!isNonSecretValue(m[1]!)) {
        hits.push({ rule: "url-credentials", reason: "connection URL with embedded password" });
        break;
      }
    }

    // The generic assignment rule only runs when nothing more specific matched the line.
    if (hits.length === 0) {
      const m = ASSIGNMENT.exec(text);
      const value = m ? assignedLiteral(m[2]!) : null;
      if (m && value !== null && !isNonSecretValue(value)) {
        hits.push({ rule: "hardcoded-secret", reason: `hardcoded value assigned to "${m[1]}"` });
      }
    }

    for (const h of hits) findings.push({ file, line, ...h });
  }
  return findings;
}

export function scanDiff(diff: string): Finding[] {
  return detect(parseAddedLines(diff));
}

export function formatFindings(findings: Finding[]): string {
  return findings.map((f) => `${f.file}:${f.line}  ${f.rule}  ${f.reason}`).join("\n");
}
