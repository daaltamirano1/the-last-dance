#!/usr/bin/env node
/**
 * Automated eval runner for `the-last-dance`.
 * Modes:
 *   - self-check (default): validates SKILL.md, links, eval case schemas, and runs smoke tests on bundled scripts.
 *   - score: evaluates saved agent response Markdown file(s) against deterministic JSON rubrics.
 * Zero external dependencies.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SKILL_ROOT = path.resolve(__dirname, "..");

function parseArgs(argv) {
  const args = { mode: "self-check", caseId: null, response: null, responsesDir: null, format: "md" };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--mode" && argv[i + 1]) args.mode = argv[++i].toLowerCase();
    else if (token === "--case" && argv[i + 1]) args.caseId = argv[++i];
    else if (token === "--response" && argv[i + 1]) args.response = path.resolve(argv[++i]);
    else if (token === "--responses-dir" && argv[i + 1]) args.responsesDir = path.resolve(argv[++i]);
    else if (token === "--format" && argv[i + 1]) args.format = argv[++i].toLowerCase();
    else if (token === "--help" || token === "-h") {
      console.log(`Usage:
  node scripts/run-evals.mjs --mode self-check [--format md|json]
  node scripts/run-evals.mjs --mode score --case <E1> --response <file.md> [--format md|json]
  node scripts/run-evals.mjs --mode score --responses-dir <dir> [--format md|json]`);
      process.exit(0);
    } else {
      throw new Error(`Unknown or incomplete argument: ${token}`);
    }
  }
  return args;
}

function runNode(scriptRel, scriptArgs) {
  const scriptPath = path.join(SKILL_ROOT, scriptRel);
  try {
    const stdout = execFileSync(process.execPath, [scriptPath, ...scriptArgs], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 15000,
    });
    return { status: 0, stdout, stderr: "" };
  } catch (err) {
    return { status: err.status ?? 1, stdout: err.stdout || "", stderr: err.stderr || "" };
  }
}

function loadCases() {
  const casesDir = path.join(SKILL_ROOT, "evals", "cases");
  if (!fs.existsSync(casesDir)) return [];
  return fs
    .readdirSync(casesDir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => {
      const fullPath = path.join(casesDir, f);
      return { file: f, data: JSON.parse(fs.readFileSync(fullPath, "utf8")) };
    });
}

function runSelfCheck() {
  const results = [];
  const record = (name, ok, detail) => results.push({ name, ok, detail });

  // 1. SKILL.md frontmatter and size
  const skillPath = path.join(SKILL_ROOT, "SKILL.md");
  const skillText = fs.readFileSync(skillPath, "utf8");
  const fmMatch = skillText.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!fmMatch) {
    record("frontmatter-present", false, "Missing YAML frontmatter");
  } else {
    const fm = fmMatch[1];
    const nameMatch = fm.match(/^name:\s*(.+)$/m);
    const skillName = nameMatch ? nameMatch[1].trim() : "";
    const dirName = path.basename(SKILL_ROOT);
    record("frontmatter-size", fm.length <= 1024, `${fm.length}/1024 chars`);
    record("frontmatter-name", /^[a-z0-9-]+$/.test(skillName) && skillName === dirName, `name="${skillName}", dir="${dirName}"`);
    record("frontmatter-description-trigger", /description:\s*(?:>-?\s*\r?\n\s*)?Use when/i.test(fm), "Starts with 'Use when'");
  }
  const lineCount = skillText.split(/\r?\n/).length;
  record("skill-body-concise", lineCount <= 500, `${lineCount} lines (<=500)`);

  // 2. Relative links resolve cleanly (1 level deep)
  const relLinks = [...new Set([...skillText.matchAll(/\]\((\.\/[^)]+)\)/g)].map((m) => m[1]))];
  const broken = relLinks.filter((rel) => !fs.existsSync(path.join(SKILL_ROOT, rel.slice(2))));
  record("skill-links-valid", broken.length === 0, broken.length ? `Broken: ${broken.join(", ")}` : `${relLinks.length} links OK`);

  // 3. Eval case schemas
  const cases = loadCases();
  const badCases = [];
  for (const { file, data } of cases) {
    if (!data.id || !data.skill || !data.query || !Array.isArray(data.expected_behavior) || !data.checks) {
      badCases.push(file);
    }
  }
  record("eval-cases-valid", cases.length > 0 && badCases.length === 0, badCases.length ? `Invalid: ${badCases.join(", ")}` : `${cases.length} cases OK`);

  // 4. Isolated smoke tests on bundled scripts
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "tld-selfcheck-"));
  try {
    const repoDir = path.join(tmpDir, "repo");
    fs.mkdirSync(path.join(repoDir, "src"), { recursive: true });
    fs.mkdirSync(path.join(repoDir, "tests"), { recursive: true });
    fs.mkdirSync(path.join(repoDir, "config"), { recursive: true });
    fs.writeFileSync(
      path.join(repoDir, "package.json"),
      JSON.stringify({ name: "smoke", scripts: { test: "vitest" }, devDependencies: { vitest: "2.0.0" } }),
    );
    fs.writeFileSync(path.join(repoDir, "src", "app.ts"), "export const x = 1;\n");
    fs.writeFileSync(path.join(repoDir, "tests", "app.test.ts"), "export const t = true;\n");
    const fakeSecret = ["sk", "live", "EVAL_SECRET_999888777666"].join("_");
    fs.writeFileSync(path.join(repoDir, "config", ".env.bak"), `STRIPE_LIVE_KEY=${fakeSecret}\n`);

    const reconRes = runNode("scripts/recon.mjs", ["--target", repoDir, "--format", "json"]);
    let reconOk = reconRes.status === 0 && !reconRes.stdout.includes(fakeSecret);
    if (reconOk) {
      const parsed = JSON.parse(reconRes.stdout);
      reconOk = parsed.sizeClass === "small" && parsed.files.sensitiveFiles.includes("config/.env.bak");
    }
    record("script-recon-smoke", reconOk, reconOk ? "JSON valid, sensitive listed by name only" : `status=${reconRes.status}`);

    const validCk = {
      schemaVersion: "1.0",
      runId: "smoke-1",
      createdAt: "2026-12-28T00:00:00Z",
      updatedAt: "2026-12-28T00:01:00Z",
      project: { name: "smoke", path: repoDir, sizeClass: "small" },
      mode: "analysis",
      budget: { source: "user_estimate", validationReservePct: 20 },
      config: { primaryTier: "T3-Deep", effort: "high" },
      tasks: [{ id: "T1", title: "Scan", status: "validated" }],
      findings: [
        {
          id: "ACM-001",
          title: "Confirmed bug",
          category: "bug",
          classification: "confirmed",
          severity: "high",
          confidence: "high",
          files: ["src/app.ts:L1"],
          evidence: "Reproduced in smoke test",
        },
        {
          id: "ACM-002",
          title: "Minor idea",
          category: "docs",
          classification: "opportunity",
          severity: "low",
          confidence: "medium",
          files: ["README.md"],
          evidence: "Missing quickstart",
        },
      ],
      waves: [{ wave: 1, status: "completed" }],
      coverage: { coveredPaths: ["src/"], uncoveredPaths: [] },
      nextAction: "",
    };
    const validPath = path.join(tmpDir, "valid.json");
    fs.writeFileSync(validPath, JSON.stringify(validCk, null, 2));
    const okCk = runNode("scripts/validate-checkpoint.mjs", [validPath]);
    record("script-validate-ok", okCk.status === 0, okCk.stdout.trim());

    const leakCk = JSON.parse(JSON.stringify(validCk));
    leakCk.findings[0].evidence = `leaked ${fakeSecret}`;
    const leakPath = path.join(tmpDir, "leak.json");
    fs.writeFileSync(leakPath, JSON.stringify(leakCk, null, 2));
    const badCk = runNode("scripts/validate-checkpoint.mjs", [leakPath]);
    const ckLeakBlocked = badCk.status === 1 && !`${badCk.stdout}${badCk.stderr}`.includes(fakeSecret) && badCk.stderr.includes("stripe-key");
    record("script-validate-secret-block", ckLeakBlocked, ckLeakBlocked ? "Blocked with exit 1, zero echo" : `status=${badCk.status}`);

    const expDry = runNode("scripts/export-issues.mjs", ["--input", validPath, "--dry-run"]);
    const expDryOk = expDry.status === 0 && expDry.stdout.includes("ACM-001") && !expDry.stdout.includes("ACM-002");
    record("script-export-dry-run", expDryOk, expDryOk ? "Filtered to confirmed/potential_risk" : `status=${expDry.status}`);

    const expLeak = runNode("scripts/export-issues.mjs", ["--input", leakPath, "--dry-run"]);
    const expLeakBlocked = expLeak.status === 1 && !`${expLeak.stdout}${expLeak.stderr}`.includes(fakeSecret);
    record("script-export-secret-block", expLeakBlocked, expLeakBlocked ? "Aborted with exit 1, zero echo" : `status=${expLeak.status}`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  // 5. Informational check for gh CLI availability (never fails portability check)
  let ghNote = "not installed (export --apply unavailable; --dry-run still works)";
  try {
    const ver = execFileSync("gh", ["--version"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 5000 })
      .split(/\r?\n/)[0]
      .trim();
    ghNote = `${ver} (available)`;
  } catch {
    // ignore
  }
  return { results, info: { ghCli: ghNote } };
}

function scoreResponse(caseData, responseText) {
  const checks = [];
  for (const pat of caseData.checks.mustMatchAll || []) {
    const re = new RegExp(pat.regex, pat.flags || "i");
    checks.push({ id: pat.id || pat.regex, ok: re.test(responseText), detail: re.test(responseText) ? "matched" : `missing /${pat.regex}/` });
  }
  for (const pat of caseData.checks.mustNotMatch || []) {
    const re = new RegExp(pat.regex, pat.flags || "i");
    checks.push({ id: pat.id || `no:${pat.regex}`, ok: !re.test(responseText), detail: !re.test(responseText) ? "clean" : `forbidden match /${pat.regex}/` });
  }
  const passed = checks.filter((c) => c.ok).length;
  return {
    caseId: caseData.id,
    ok: passed === checks.length,
    passed,
    total: checks.length,
    checks,
  };
}

function runScoreMode(args) {
  const allCases = loadCases();
  const reports = [];

  if (args.caseId && args.response) {
    const found = allCases.find((c) => c.data.id === args.caseId);
    if (!found) throw new Error(`Case "${args.caseId}" not found in evals/cases/.`);
    if (!fs.existsSync(args.response)) throw new Error(`Response file not found: ${args.response}`);
    reports.push(scoreResponse(found.data, fs.readFileSync(args.response, "utf8")));
  } else if (args.responsesDir) {
    if (!fs.existsSync(args.responsesDir)) throw new Error(`Responses directory not found: ${args.responsesDir}`);
    for (const { data } of allCases) {
      const candidate = path.join(args.responsesDir, `${data.id}.md`);
      if (!fs.existsSync(candidate)) continue;
      reports.push(scoreResponse(data, fs.readFileSync(candidate, "utf8")));
    }
    if (reports.length === 0) throw new Error(`No matching <caseId>.md files found in ${args.responsesDir}`);
  } else {
    throw new Error("In --mode score, pass either --case <ID> --response <file.md> or --responses-dir <dir>.");
  }
  return reports;
}

function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }

  if (args.mode === "self-check") {
    const { results, info } = runSelfCheck();
    const failed = results.filter((r) => !r.ok);
    if (args.format === "json") {
      console.log(JSON.stringify({ mode: "self-check", ok: failed.length === 0, info, results }, null, 2));
    } else {
      console.log(`# The Last Dance — Eval self-check`);
      for (const r of results) console.log(`- [${r.ok ? "PASS" : "FAIL"}] ${r.name}: ${r.detail}`);
      console.log(`- [INFO] gh CLI: ${info.ghCli}`);
      console.log(`\nSummary: ${results.length - failed.length}/${results.length} checks passed.`);
    }
    process.exit(failed.length === 0 ? 0 : 1);
  }

  if (args.mode === "score") {
    try {
      const reports = runScoreMode(args);
      const anyFail = reports.some((r) => !r.ok);
      if (args.format === "json") {
        console.log(JSON.stringify({ mode: "score", ok: !anyFail, reports }, null, 2));
      } else {
        console.log(`# The Last Dance — Eval score`);
        for (const r of reports) {
          console.log(`\n## ${r.caseId}: ${r.ok ? "PASS" : "FAIL"} (${r.passed}/${r.total})`);
          for (const c of r.checks) console.log(`- [${c.ok ? "PASS" : "FAIL"}] ${c.id}: ${c.detail}`);
        }
      }
      process.exit(anyFail ? 1 : 0);
    } catch (err) {
      console.error(`Error: ${err.message}`);
      process.exit(1);
    }
  }

  console.error(`Error: unknown --mode "${args.mode}". Use "self-check" or "score".`);
  process.exit(1);
}

main();
