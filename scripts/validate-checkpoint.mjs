#!/usr/bin/env node
/**
 * Validates The Last Dance (`the-last-dance`) checkpoint JSON files.
 * Zero external dependencies. Never echoes matched secret values.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { scanSecrets } from "./secret-guard.mjs";

const VALID_MODES = new Set([
  "analysis",
  "documentation",
  "issues",
  "implementation",
  "isolated",
  "pr",
  "hybrid",
]);
const VALID_TASK_STATUS = new Set(["pending", "in_progress", "completed", "validated", "blocked", "skipped"]);
const VALID_CLASSIFICATION = new Set(["confirmed", "potential_risk", "hypothesis", "opportunity"]);
const VALID_SEVERITY = new Set(["critical", "high", "medium", "low", "info"]);
const VALID_CONFIDENCE = new Set(["high", "medium", "low"]);

const REQUIRED_TOP_KEYS = [
  "schemaVersion",
  "runId",
  "createdAt",
  "updatedAt",
  "project",
  "mode",
  "budget",
  "config",
  "tasks",
  "findings",
  "waves",
  "coverage",
  "nextAction",
];

export function buildFindingFingerprint(finding) {
  if (!Array.isArray(finding?.files) || finding.files.length === 0 || !finding?.category) return null;
  const loc = String(finding.files[0]).replace(/\\/g, "/").trim();
  const cat = String(finding.category).toLowerCase().trim();
  const title = String(finding.title || "").toLowerCase().trim();
  return `${loc}|${cat}|${title}`;
}

function validateCheckpoint(data) {
  const errors = [];
  const warnings = [];

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { errors: ["Root value must be a JSON object."], warnings };
  }

  for (const key of REQUIRED_TOP_KEYS) {
    if (!(key in data)) errors.push(`Missing required top-level key: "${key}"`);
  }

  if (data.schemaVersion !== "1.0") {
    errors.push(`Unsupported schemaVersion: "${String(data.schemaVersion)}" (expected "1.0").`);
  }
  if (!VALID_MODES.has(data.mode)) {
    errors.push(`Invalid mode "${String(data.mode)}". Expected one of: ${Array.from(VALID_MODES).join(", ")}.`);
  }

  if (data.budget && typeof data.budget === "object") {
    const reserve = data.budget.validationReservePct;
    if (typeof reserve !== "number" || reserve < 0 || reserve > 100) {
      errors.push("budget.validationReservePct must be a number between 0 and 100.");
    } else if (reserve < 15) {
      errors.push(`budget.validationReservePct is ${reserve}% (minimum 15% required reserve for validation & synthesis).`);
    }
    if (typeof data.budget.source !== "string" || !data.budget.source.trim()) {
      errors.push('budget.source must specify origin (e.g., "user_estimate", "runtime_api", "timebox").');
    }
  } else if ("budget" in data) {
    errors.push("budget must be an object.");
  }

  const taskIds = new Set();
  if (Array.isArray(data.tasks)) {
    data.tasks.forEach((task, i) => {
      if (!task || typeof task !== "object") {
        errors.push(`tasks[${i}] must be an object.`);
        return;
      }
      if (!task.id || typeof task.id !== "string") errors.push(`tasks[${i}].id is required.`);
      else if (taskIds.has(task.id)) errors.push(`Duplicate task id: "${task.id}".`);
      else taskIds.add(task.id);

      if (!task.title || typeof task.title !== "string") errors.push(`tasks[${i}].title is required.`);
      if (!VALID_TASK_STATUS.has(task.status)) {
        errors.push(`tasks[${i}].status "${String(task.status)}" is invalid.`);
      }
    });
  } else if ("tasks" in data) {
    errors.push("tasks must be an array.");
  }

  const findingIds = new Set();
  const fingerprints = new Set();
  if (Array.isArray(data.findings)) {
    data.findings.forEach((finding, i) => {
      if (!finding || typeof finding !== "object") {
        errors.push(`findings[${i}] must be an object.`);
        return;
      }
      if (!finding.id || typeof finding.id !== "string") errors.push(`findings[${i}].id is required.`);
      else if (findingIds.has(finding.id)) errors.push(`Duplicate finding id: "${finding.id}".`);
      else findingIds.add(finding.id);

      if (!VALID_CLASSIFICATION.has(finding.classification)) {
        errors.push(`findings[${i}].classification "${String(finding.classification)}" is invalid.`);
      }
      if (!VALID_SEVERITY.has(finding.severity)) {
        errors.push(`findings[${i}].severity "${String(finding.severity)}" is invalid.`);
      }
      if (!VALID_CONFIDENCE.has(finding.confidence)) {
        errors.push(`findings[${i}].confidence "${String(finding.confidence)}" is invalid.`);
      }
      if (finding.classification === "confirmed" && (!finding.evidence || !String(finding.evidence).trim())) {
        errors.push(`findings[${i}] is "confirmed" but lacks verifiable evidence.`);
      }
      const fp = buildFindingFingerprint(finding);
      if (fp) {
        if (fingerprints.has(fp)) errors.push(`Duplicate finding fingerprint at findings[${i}]: "${fp}".`);
        else fingerprints.add(fp);
      }
    });
  } else if ("findings" in data) {
    errors.push("findings must be an array.");
  }

  if (!Array.isArray(data.waves)) errors.push("waves must be an array.");
  if (!data.coverage || typeof data.coverage !== "object") errors.push("coverage must be an object.");

  const hasOpenTasks = Array.isArray(data.tasks) && data.tasks.some((t) => t?.status === "pending" || t?.status === "in_progress");
  if (hasOpenTasks && (!data.nextAction || !String(data.nextAction).trim())) {
    warnings.push("nextAction is empty while pending/in_progress tasks remain.");
  }

  for (const hit of scanSecrets(data, "$")) {
    errors.push(`Potential leaked secret (${hit.label}) detected at ${hit.path} — redact before saving.`);
  }
  return { errors, warnings };
}

function main() {
  const fileArg = process.argv[2];
  if (!fileArg || fileArg === "--help" || fileArg === "-h") {
    console.log("Usage: node scripts/validate-checkpoint.mjs <checkpoint.json>");
    process.exit(fileArg ? 0 : 1);
  }
  const fullPath = path.resolve(fileArg);
  if (!fs.existsSync(fullPath)) {
    console.error(`Error: file not found: ${fullPath}`);
    process.exit(1);
  }
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(fullPath, "utf8"));
  } catch (err) {
    console.error(`Error: invalid JSON in ${fullPath}: ${err.message}`);
    process.exit(1);
  }

  const { errors, warnings } = validateCheckpoint(parsed);
  if (warnings.length) {
    console.log("WARNINGS:");
    warnings.forEach((w) => console.log(`  - ${w}`));
  }
  if (errors.length) {
    console.error("ERRORS:");
    errors.forEach((e) => console.error(`  - ${e}`));
    process.exit(1);
  }
  console.log(
    `OK: checkpoint valid (${parsed.tasks.length} tasks, ${parsed.findings.length} findings, ${parsed.waves.length} waves, mode=${parsed.mode}).`,
  );
}

const isMain = process.argv[1] && (
  process.platform === "win32"
    ? path.resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()
    : path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
);
if (isMain) main();
