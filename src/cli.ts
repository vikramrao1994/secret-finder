#!/usr/bin/env bun
import { readFileSync } from "node:fs";
import { formatFindings, parseAddedLines, detect } from "./scan.ts";

const USAGE = `Usage: secret-finder <mode>

Modes (exactly one):
  --diff-file <path>   scan a unified Git diff stored in a file
  --stdin              scan a unified Git diff read from standard input
  --commit <rev>       scan the changes introduced by a commit
  --working-tree       scan staged and unstaged changes to tracked files (git diff HEAD)

Exit status: 0 no findings, 1 findings reported, 2 usage or Git error.`;

class UsageError extends Error {}

// Git is invoked with an argument vector, never through a shell.
function git(args: string[]): string {
  const res = Bun.spawnSync(["git", "-c", "core.quotePath=false", ...args], { stdout: "pipe", stderr: "pipe" });
  if (res.exitCode !== 0) {
    const err = res.stderr.toString().trim().split("\n")[0] || `exit status ${res.exitCode}`;
    throw new Error(`git ${args[0]} failed: ${err}`);
  }
  return res.stdout.toString();
}

const DIFF_FLAGS = ["--no-color", "--no-ext-diff", "--no-textconv", "--unified=0"];

async function readDiff(argv: string[]): Promise<string> {
  const [mode, value, ...rest] = argv;
  const needsValue = mode === "--diff-file" || mode === "--commit";
  if (rest.length > 0 || (needsValue ? value === undefined : value !== undefined)) throw new UsageError("expected exactly one mode");

  switch (mode) {
    case "--diff-file":
      try {
        return readFileSync(value!, "utf8");
      } catch (e) {
        throw new Error(`cannot read diff file: ${(e as NodeJS.ErrnoException).code ?? "error"}`);
      }
    case "--stdin":
      return await Bun.stdin.text();
    case "--commit": {
      if (value!.startsWith("-") || value!.length === 0) throw new UsageError("invalid commit reference");
      let sha: string;
      try {
        sha = git(["rev-parse", "--verify", "--quiet", "--end-of-options", `${value}^{commit}`]).trim();
      } catch {
        throw new Error(`not a commit in this repository: ${value}`);
      }
      return git(["show", "--format=", "--diff-merges=first-parent", ...DIFF_FLAGS, sha]);
    }
    case "--working-tree":
      return git(["diff", "HEAD", ...DIFF_FLAGS]);
    default:
      throw new UsageError(mode === undefined ? "no mode given" : `unknown argument: ${mode}`);
  }
}

async function main(argv: string[]): Promise<number> {
  if (argv[0] === "-h" || argv[0] === "--help") {
    console.log(USAGE);
    return 0;
  }
  let diff: string;
  try {
    diff = await readDiff(argv);
  } catch (e) {
    console.error(`secret-finder: ${(e as Error).message}`);
    if (e instanceof UsageError) console.error(`\n${USAGE}`);
    return 2;
  }

  const added = parseAddedLines(diff);
  if (added.length === 0) {
    console.log("No added lines to scan.");
    return 0;
  }
  const findings = detect(added);
  if (findings.length === 0) {
    console.log(`No secrets found in ${added.length} added line(s).`);
    return 0;
  }
  console.log(formatFindings(findings));
  console.log(`\n${findings.length} potential secret(s) found. Values are not shown.`);
  return 1;
}

process.exit(await main(Bun.argv.slice(2)));
