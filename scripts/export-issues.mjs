#!/usr/bin/env node
/**
 * Exports findings from a checkpoint JSON (or standalone findings JSON) to GitHub Issues via `gh`.
 * Safe by default: runs in dry-run mode unless `--apply` is explicitly passed.
 * Zero external dependencies. Aborts immediately if any secret pattern is detected
 * or if security findings target a public repository without `--allow-public-security`.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { scanSecrets } from "./secret-guard.mjs";

const SEVERITY_RANK = {
  info: 1,
  low: 2,
  medium: 3,
  high: 4,
  critical: 5,
};

const VALID_CLASSIFICATIONS = new Set(["confirmed", "potential_risk", "hypothesis", "opportunity"]);

const CLASSIFICATION_ALIASES = {
  confirmed: "confirmed",
  confirmado: "confirmed",
  potential_risk: "potential_risk",
  riesgo_potencial: "potential_risk",
  hypothesis: "hypothesis",
  hipotesis: "hypothesis",
  opportunity: "opportunity",
  oportunidad: "opportunity",
  oportunidad_de_mejora: "opportunity",
};

const SEVERITY_ALIASES = {
  critical: "critical",
  critica: "critical",
  critico: "critical",
  high: "high",
  alta: "high",
  alto: "high",
  medium: "medium",
  media: "medium",
  medio: "medium",
  low: "low",
  baja: "low",
  bajo: "low",
  info: "info",
  informativa: "info",
  informativo: "info",
};

export function normalizeText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, "_");
}

export function normalizeClassification(value) {
  return CLASSIFICATION_ALIASES[normalizeText(value)] || null;
}

export function normalizeSeverity(value) {
  return SEVERITY_ALIASES[normalizeText(value)] || null;
}

export function isSecurityFinding(finding) {
  const cat = normalizeText(finding?.category);
  return cat === "security" || cat === "seguridad" || cat === "sec";
}

export function normalizeIssueTitle(title) {
  return String(title || "")
    .replace(/\s*[\[(][A-Z]+-\d+[\])]\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function isDuplicateIssue(issue, existingTitles) {
  const needle = normalizeIssueTitle(issue?.title);
  if (!needle) return false;
  return existingTitles.some((t) => normalizeIssueTitle(t) === needle);
}

function printHelp() {
  console.log(`Usage: node scripts/export-issues.mjs --input <file.json> [options]

Options:
  --input <path>             Checkpoint JSON ({ findings: [...] }) or findings array JSON (required)
  --repo <owner/name>        Target GitHub repo passed to gh (-R). Defaults to current repo.
  --min-severity <level>     critical | high | medium | low | info (also Spanish) (default: info)
  --classification <list>    Comma-separated list or "all" (default: confirmed,potential_risk)
  --ids <list>               Only export specific finding IDs (e.g. ACM-001,ACM-003)
  --labels <list>            Comma-separated labels that already exist in the target repo
  --max-issues <n>           Safety cap per run (default: 10)
  --no-skip-existing         Do not skip issues whose normalized title already exists
  --allow-public-security    Allow publishing security findings to a PUBLIC repository
  --dry-run                  Preview issues and gh commands without creating anything (default)
  --apply                    Actually create issues via \`gh issue create\`
  -h, --help                 Show this help`);
}

function parseArgs(argv) {
  const args = {
    input: null,
    repo: null,
    minSeverity: "info",
    classification: ["confirmed", "potential_risk"],
    ids: null,
    labels: [],
    maxIssues: 10,
    skipExisting: true,
    allowPublicSecurity: false,
    apply: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--input" && argv[i + 1]) args.input = path.resolve(argv[++i]);
    else if (token === "--repo" && argv[i + 1]) args.repo = argv[++i].trim();
    else if (token === "--min-severity" && argv[i + 1]) {
      const sev = normalizeSeverity(argv[++i]);
      if (!sev) throw new Error(`Invalid --min-severity "${argv[i]}".`);
      args.minSeverity = sev;
    } else if (token === "--classification" && argv[i + 1]) {
      const raw = argv[++i].trim();
      if (normalizeText(raw) === "all") {
        args.classification = Array.from(VALID_CLASSIFICATIONS);
      } else {
        args.classification = raw
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
          .map((s) => {
            const norm = normalizeClassification(s);
            if (!norm) throw new Error(`Invalid classification "${s}".`);
            return norm;
          });
      }
    } else if (token === "--ids" && argv[i + 1]) {
      args.ids = new Set(argv[++i].split(",").map((s) => s.trim()).filter(Boolean));
    } else if (token === "--labels" && argv[i + 1]) {
      args.labels = argv[++i].split(",").map((s) => s.trim()).filter(Boolean);
    } else if (token === "--max-issues" && argv[i + 1]) {
      const parsed = Number.parseInt(argv[++i], 10);
      if (!Number.isInteger(parsed) || parsed < 1) {
        throw new Error("--max-issues must be a positive integer.");
      }
      args.maxIssues = parsed;
    } else if (token === "--no-skip-existing") args.skipExisting = false;
    else if (token === "--allow-public-security") args.allowPublicSecurity = true;
    else if (token === "--apply") args.apply = true;
    else if (token === "--dry-run") args.apply = false;
    else if (token === "--help" || token === "-h") {
      printHelp();
      process.exit(0);
    } else {
      throw new Error(`Unknown or incomplete argument: ${token}`);
    }
  }

  if (!args.input) throw new Error("--input <path> is required. Run with --help for usage.");
  return args;
}

function execGh(ghArgs) {
  return execFileSync("gh", ghArgs, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 30000,
  });
}

function ensureGhReady(execGhFn = execGh) {
  try {
    execGhFn(["--version"]);
  } catch {
    throw new Error("`gh` CLI is not installed or not in PATH. Install GitHub CLI or keep using --dry-run.");
  }
  try {
    execGhFn(["auth", "status"]);
  } catch (err) {
    const detail = (err.stderr || err.message || "").trim();
    throw new Error(`\`gh\` CLI is not authenticated. Run \`gh auth login\` first. ${detail}`);
  }
}

export function getRepoVisibility(repo, execGhFn = execGh) {
  const args = ["repo", "view", "--json", "visibility"];
  if (repo) args.push(repo);
  const raw = execGhFn(args);
  const parsed = JSON.parse(raw || "{}");
  return String(parsed.visibility || "").toUpperCase();
}

export function formatIssue(finding) {
  const sev = String(finding.severity || "info").toUpperCase();
  const cat = String(finding.category || "general").toUpperCase();
  const id = String(finding.id || "ACM-UNKNOWN");
  const title = `[${sev}] [${cat}] ${finding.title || "Untitled finding"} (${id})`;

  const files = Array.isArray(finding.files) && finding.files.length
    ? finding.files.map((f) => `\`${f}\``).join(", ")
    : "N/A";
  const deps = Array.isArray(finding.dependencies) && finding.dependencies.length
    ? finding.dependencies.join(", ")
    : finding.dependencies || "Ninguna";
  const acceptance = Array.isArray(finding.acceptanceCriteria) && finding.acceptanceCriteria.length
    ? finding.acceptanceCriteria.map((item) => `- [ ] ${item}`).join("\n")
    : "- [ ] Confirmar causa raíz y aplicar corrección mínima\n- [ ] Agregar pruebas de regresión y verificar suite pasando";

  const body = [
    `## [${sev}] [${cat}] ${finding.title || "Untitled finding"} (\`${id}\`)`,
    "",
    `- **Clasificación:** \`${finding.classification || "unknown"}\` | **Confianza:** \`${finding.confidence || "unknown"}\``,
    `- **Ubicación:** ${files}`,
    `- **Evidencia:** ${finding.evidence || "N/A"}`,
    "",
    "### Contexto y causa raíz",
    finding.rootCause || finding.description || "Ver evidencia y ubicación.",
    "",
    "### Impacto",
    finding.impact || "Pendiente de evaluación detallada.",
    "",
    "### Pasos de reproducción",
    finding.reproductionSteps || "N/A",
    "",
    "### Propuesta de solución",
    finding.recommendedFix || "Definir solución mínima verificable.",
    finding.alternatives ? `\n**Alternativas:** ${finding.alternatives}` : "",
    "",
    "### Criterios de aceptación",
    acceptance,
    "",
    "### Pruebas necesarias",
    finding.testsNeeded || "Pruebas unitarias o de integración acordes al cambio.",
    "",
    "### Dependencias y esfuerzo",
    `- Esfuerzo estimado: \`~${finding.effort || "Pendiente"}\` | Depende de: ${deps}`,
  ]
    .filter((line, idx, arr) => !(line === "" && arr[idx - 1] === ""))
    .join("\n")
    .trim();

  return { id, title, body };
}

function loadFindings(inputPath) {
  if (!fs.existsSync(inputPath)) throw new Error(`Input file not found: ${inputPath}`);
  const parsed = JSON.parse(fs.readFileSync(inputPath, "utf8"));
  if (Array.isArray(parsed)) return parsed;
  if (parsed && Array.isArray(parsed.findings)) return parsed.findings;
  throw new Error("Input JSON must be an array of findings or an object containing a `findings` array.");
}

function fetchExistingTitles(repo, execGhFn = execGh, errLog = console.error) {
  const args = ["issue", "list", "--state", "all", "--limit", "1000", "--json", "title"];
  if (repo) args.push("-R", repo);
  const raw = execGhFn(args);
  const items = JSON.parse(raw || "[]");
  if (items.length >= 1000) {
    errLog("WARNING: Deduplication only inspects the latest 1000 issues.");
  }
  return items.map((item) => String(item.title || ""));
}

export function applyIssues({
  formatted,
  selected,
  args,
  execGhFn = execGh,
  log = console.log,
  errLog = console.error,
}) {
  ensureGhReady(execGhFn);

  if (!args.allowPublicSecurity && selected.some(isSecurityFinding)) {
    const visibility = getRepoVisibility(args.repo, execGhFn);
    if (visibility === "PUBLIC") {
      throw new Error(
        "ABORTED: Refusing to publish security finding(s) to a PUBLIC repository. Patch privately or pass --allow-public-security explicitly.",
      );
    }
  }

  let existingTitles = [];
  if (args.skipExisting) {
    existingTitles = fetchExistingTitles(args.repo, execGhFn, errLog);
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "tld-issues-"));
  let created = 0;
  let skipped = 0;
  const failed = [];
  try {
    for (const issue of formatted) {
      if (args.skipExisting && isDuplicateIssue(issue, existingTitles)) {
        log(`SKIPPED (already exists): ${issue.id} — ${issue.title}`);
        skipped += 1;
        continue;
      }
      const bodyFile = path.join(tmpDir, `${issue.id.replace(/[^A-Za-z0-9_-]/g, "_")}.md`);
      fs.writeFileSync(bodyFile, issue.body, "utf8");
      const cmdArgs = ["issue", "create", "--title", issue.title, "--body-file", bodyFile];
      if (args.repo) cmdArgs.push("-R", args.repo);
      if (args.labels && args.labels.length) cmdArgs.push("--label", args.labels.join(","));
      try {
        const url = String(execGhFn(cmdArgs) || "").trim();
        log(`CREATED: ${issue.id} -> ${url}`);
        created += 1;
      } catch (err) {
        const msg = String(err.stderr || err.message || err).trim();
        errLog(`FAILED: ${issue.id} — ${msg}`);
        failed.push({ id: issue.id, title: issue.title, error: msg });
      }
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  log(`DONE: created=${created}, skipped=${skipped}, failed=${failed.length}, total=${formatted.length}.`);
  return { created, skipped, failed };
}

function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }

  let allFindings;
  try {
    allFindings = loadFindings(args.input);
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }

  // Validate and normalize every finding's enum fields before filtering.
  const normalized = [];
  for (let i = 0; i < allFindings.length; i += 1) {
    const f = allFindings[i];
    if (!f || typeof f !== "object") continue;
    const normClass = normalizeClassification(f.classification);
    if (!normClass) {
      console.error(`Error: Invalid classification "${String(f.classification)}" at finding[${i}] (${f.id || "no-id"}).`);
      process.exit(1);
    }
    const normSev = normalizeSeverity(f.severity);
    if (!normSev) {
      console.error(`Error: Invalid severity "${String(f.severity)}" at finding[${i}] (${f.id || "no-id"}).`);
      process.exit(1);
    }
    normalized.push({ ...f, classification: normClass, severity: normSev });
  }

  const allowedClasses = new Set(args.classification);
  const minRank = SEVERITY_RANK[args.minSeverity];
  const selected = normalized.filter((f) => {
    if (args.ids && !args.ids.has(String(f.id || ""))) return false;
    if (!allowedClasses.has(f.classification)) return false;
    return (SEVERITY_RANK[f.severity] || 0) >= minRank;
  });

  if (selected.length === 0) {
    console.log("No findings match the selected filters. Nothing to export.");
    process.exit(0);
  }

  if (selected.length > args.maxIssues) {
    console.error(
      `Error: ${selected.length} findings selected, exceeding safety cap --max-issues ${args.maxIssues}. Narrow filters or raise --max-issues intentionally.`,
    );
    process.exit(1);
  }

  const formatted = selected.map(formatIssue);

  // Hard security guard before printing previews OR calling gh.
  const secretHits = [];
  formatted.forEach((issue, idx) => {
    scanSecrets(issue.title, `issues[${idx}].title`, secretHits);
    scanSecrets(issue.body, `issues[${idx}].body`, secretHits);
  });
  if (secretHits.length > 0) {
    console.error("ABORTED: Potential leaked secret detected — refusing to export issues.");
    for (const hit of secretHits) {
      console.error(`  - ${hit.label} at ${hit.path}`);
    }
    process.exit(1);
  }

  if (!args.apply) {
    console.log(`DRY-RUN: ${formatted.length} issue(s) prepared (pass --apply to create via \`gh\`).`);
    for (const issue of formatted) {
      const repoFlag = args.repo ? ` -R ${args.repo}` : "";
      const labelFlag = args.labels.length ? ` --label ${args.labels.join(",")}` : "";
      console.log(`\n- ID: ${issue.id}`);
      console.log(`  TITLE: ${issue.title}`);
      console.log(`  CMD: gh issue create${repoFlag}${labelFlag} --title "${issue.title.replace(/"/g, '\\"')}" --body-file <tmp.md>`);
      console.log(`  BODY_LENGTH: ${issue.body.length} chars`);
    }
    process.exit(0);
  }

  try {
    const result = applyIssues({ formatted, selected, args });
    if (result.failed.length > 0) process.exit(1);
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
}

const isMain = process.argv[1] && (
  process.platform === "win32"
    ? path.resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()
    : path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
);
if (isMain) main();
