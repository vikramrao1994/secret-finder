import { expect, test } from "bun:test";
import { formatFindings, parseAddedLines, scanDiff } from "../src/scan.ts";

// Synthetic credentials only, assembled at runtime so no complete token-shaped string is committed.
const fake = {
  aws: "AKIA" + "Q7SYNTHETICTESTX",
  github: "ghp_" + "S".repeat(36),
  slack: "xoxb-" + "0000000000-synthetic",
  stripe: "sk_live_" + "s".repeat(24),
  password: "Tr0ub4dor" + "-synthetic",
  urlPassword: "p4ss" + "w0rd-synthetic",
};

const added = (file: string, lines: string[]) =>
  `diff --git a/${file} b/${file}\nnew file mode 100644\n--- /dev/null\n+++ b/${file}\n` +
  `@@ -0,0 +1,${lines.length} @@\n${lines.map((l) => `+${l}`).join("\n")}\n`;

test("detects representative secrets without exposing their values", () => {
  const diff = added("config/secrets.env", [
    `AWS_ACCESS_KEY_ID=${fake.aws}`,
    `GITHUB_TOKEN=${fake.github}`,
    `SLACK_BOT=${fake.slack}`,
    `STRIPE=${fake.stripe}`,
    `DB_PASSWORD="${fake.password}"`,
    `DATABASE_URL=postgres://app:${fake.urlPassword}@db.internal:5432/app`,
    "-----BEGIN RSA " + "PRIVATE KEY-----",
  ]);

  const findings = scanDiff(diff);
  expect(findings.map((f) => [f.line, f.rule])).toEqual([
    [1, "aws-access-key"],
    [2, "github-token"],
    [3, "slack-token"],
    [4, "stripe-key"],
    [5, "hardcoded-secret"],
    [6, "url-credentials"],
    [7, "private-key"],
  ]);

  const output = formatFindings(findings) + JSON.stringify(findings);
  for (const value of Object.values(fake)) expect(output).not.toContain(value);
});

test("tracks file names and destination line numbers across hunks, ignoring removed lines", () => {
  const diff = [
    "diff --git a/src/app.ts b/src/app.ts",
    "index 1111111..2222222 100644",
    "--- a/src/app.ts",
    "+++ b/src/app.ts",
    "@@ -1,3 +1,3 @@",
    " import x from 'x';",
    `-const password = "${fake.password}-old";`, // removed: must not be reported
    `+const password = "${fake.password}";`, // new line 2
    " export {};",
    "@@ -20,2 +20,5 @@ function f() {",
    " a();",
    "+const ok = 1;", // new line 21
    "+++ this content line starts with plus signs", // new line 22, not a header
    `+const token = "${fake.github}";`, // new line 23
    " b();",
    "diff --git a/old.txt b/renamed dir/new.txt",
    "similarity index 90%",
    "rename from old.txt",
    "rename to renamed dir/new.txt",
    "--- a/old.txt",
    "+++ b/renamed dir/new.txt",
    "@@ -5,0 +6 @@",
    `+${fake.slack}`, // new line 6
    "diff --git a/gone.txt b/gone.txt",
    "deleted file mode 100644",
    "--- a/gone.txt",
    "+++ /dev/null",
    "@@ -1 +0,0 @@",
    `-${fake.aws}`, // deleted file: must not be reported
  ].join("\n");

  expect(parseAddedLines(diff).map((l) => `${l.file}:${l.line}`)).toEqual([
    "src/app.ts:2",
    "src/app.ts:21",
    "src/app.ts:22",
    "src/app.ts:23",
    "renamed dir/new.txt:6",
  ]);
  expect(scanDiff(diff).map((f) => `${f.file}:${f.line}:${f.rule}`)).toEqual([
    "src/app.ts:2:hardcoded-secret",
    "src/app.ts:23:github-token",
    "renamed dir/new.txt:6:slack-token",
  ]);
});

test("does not report ordinary configuration values or environment variable references", () => {
  const diff = added("app.yaml", [
    "password_min_length: 12",
    "password: ${DB_PASSWORD}",
    "DB_PASSWORD=$DB_PASSWORD",
    'const password = process.env.DB_PASSWORD;',
    'api_key = os.environ["API_KEY"]',
    "token: {{ .Values.token }}",
    "secret: <your-secret-here>",
    'password = ""',
    "password: changeme",
    "token_ttl_seconds: 3600",
    "const token = await getToken(user);",
    "DATABASE_URL=postgres://app:${DB_PASS}@db:5432/app",
    "homepage: https://example.com/docs",
    "log_level: debug",
  ]);
  expect(scanDiff(diff)).toEqual([]);
});
