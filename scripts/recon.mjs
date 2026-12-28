#!/usr/bin/env node
/**
 * Read-only repository reconnaissance script for The Last Dance (`the-last-dance`).
 * Zero external dependencies. Never reads contents of .env*, keys, or .bak files.
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";

const IGNORED_DIRS = new Set([
  ".git",
  "node_modules",
  "dist",
  "build",
  "out",
  "target",
  "vendor",
  ".next",
  ".nuxt",
  ".svelte-kit",
  ".turbo",
  ".cache",
  "__pycache__",
  ".venv",
  "venv",
  "coverage",
  ".terraform",
  ".gradle",
  "bin",
  "obj",
]);

const SOURCE_EXTS = new Set([
  ".js", ".mjs", ".cjs", ".jsx", ".ts", ".mts", ".cts", ".tsx",
  ".py", ".go", ".rs", ".java", ".kt", ".cs", ".rb", ".php",
  ".c", ".h", ".cc", ".cpp", ".hpp", ".swift", ".scala",
  ".sql", ".sh", ".ps1", ".tf", ".hcl", ".vue", ".svelte",
]);

const LOCKFILE_RE = /(?:package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb|poetry\.lock|uv\.lock|Cargo\.lock|go\.sum|composer\.lock|Gemfile\.lock)$/i;
const SENSITIVE_NAME_RE = /^(?:\.env(?:\..+)?|.*\.pem|.*\.key|.*\.p12|.*\.pfx|id_rsa.*|id_ed25519.*|.*\.bak|.*\.dump|credentials\.json|secrets\.ya?ml)$/i;
const TEST_FILE_RE = /(?:^|[\\/])(?:__tests__|tests?|spec|e2e)[\\/]|(?:\.test\.|\.spec\.|_test\.go$|test_.*\.py$)/i;

function parseArgs(argv) {
  const args = { target: process.cwd(), format: "md", days: 180, withRemote: false, maxFiles: 25000 };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--target" && argv[i + 1]) args.target = path.resolve(argv[++i]);
    else if (token === "--format" && argv[i + 1]) args.format = argv[++i].toLowerCase();
    else if (token === "--days" && argv[i + 1]) args.days = Math.max(1, Number.parseInt(argv[++i], 10) || 180);
    else if (token === "--max-files" && argv[i + 1]) args.maxFiles = Math.max(100, Number.parseInt(argv[++i], 10) || 25000);
    else if (token === "--with-remote") args.withRemote = true;
    else if (token === "--help" || token === "-h") {
      console.log("Usage: node scripts/recon.mjs [--target <dir>] [--format md|json] [--days 180] [--with-remote] [--max-files 25000]");
      process.exit(0);
    }
  }
  return args;
}

function safeExec(cmd, cmdArgs, cwd) {
  try {
    return execFileSync(cmd, cmdArgs, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 10000 }).trim();
  } catch {
    return null;
  }
}

function countLinesFast(filePath, maxBytes = 512 * 1024) {
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size === 0 || stat.size > maxBytes) return 0;
    const buf = fs.readFileSync(filePath);
    let lines = 0;
    for (let i = 0; i < buf.length; i += 1) {
      if (buf[i] === 10) lines += 1;
    }
    return buf[buf.length - 1] === 10 ? lines : lines + 1;
  } catch {
    return 0;
  }
}

function readJsonSafe(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
}

function walkRepo(root, maxFiles) {
  const result = {
    totalFiles: 0,
    sourceFiles: 0,
    testFiles: 0,
    approxLoc: 0,
    truncated: false,
    extCounts: new Map(),
    manifests: [],
    sensitiveFiles: [],
    docFiles: [],
    agentInstructions: [],
    ciFiles: [],
    infraFiles: [],
    topDirs: [],
  };

  try {
    const entries = fs.readdirSync(root, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory() && !IGNORED_DIRS.has(entry.name)) result.topDirs.push(entry.name);
    }
  } catch (err) {
    throw new Error(`Cannot read target directory ${root}: ${err.message}`);
  }

  const stack = [root];
  while (stack.length > 0) {
    const current = stack.pop();
    let entries;
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (result.totalFiles >= maxFiles) {
        result.truncated = true;
        return result;
      }
      const fullPath = path.join(current, entry.name);
      const rel = path.relative(root, fullPath).replace(/\\/g, "/");

      if (entry.isDirectory()) {
        if (IGNORED_DIRS.has(entry.name)) continue;
        stack.push(fullPath);
        continue;
      }
      if (!entry.isFile()) continue;

      result.totalFiles += 1;
      const base = entry.name;
      const ext = path.extname(base).toLowerCase();

      if (SENSITIVE_NAME_RE.test(base) && !/\.example$|\.sample$|\.template$/i.test(base)) {
        result.sensitiveFiles.push(rel);
      }
      if (/^(?:AGENTS|GEMINI|CLAUDE|COPILOT)\.md$/i.test(base) || rel === ".github/copilot-instructions.md") {
        result.agentInstructions.push(rel);
      }
      if (/^(?:README|CONTRIBUTING|ARCHITECTURE|SECURITY|CHANGELOG)(?:\..+)?$/i.test(base) || /^docs\/.*\.md$/i.test(rel)) {
        if (result.docFiles.length < 40) result.docFiles.push(rel);
      }
      if (/^(?:package\.json|tsconfig.*\.json|pyproject\.toml|requirements.*\.txt|go\.mod|Cargo\.toml|pom\.xml|build\.gradle(?:\.kts)?|composer\.json|Gemfile|pnpm-workspace\.yaml|lerna\.json|nx\.json|turbo\.json)$/i.test(base) || /\.csproj$/i.test(base)) {
        if (result.manifests.length < 60) result.manifests.push(rel);
      }
      if (/^\.github\/workflows\/.*\.ya?ml$/i.test(rel) || /^(?:\.gitlab-ci\.ya?ml|Jenkinsfile|azure-pipelines\.ya?ml|\.circleci\/config\.ya?ml)$/i.test(rel)) {
        result.ciFiles.push(rel);
      }
      if (/^(?:Dockerfile.*|docker-compose.*\.ya?ml|compose\.ya?ml|helmfile\.ya?ml)$/i.test(base) || ext === ".tf" || ext === ".hcl") {
        if (result.infraFiles.length < 40) result.infraFiles.push(rel);
      }
      if (SOURCE_EXTS.has(ext) && !LOCKFILE_RE.test(base)) {
        result.sourceFiles += 1;
        result.extCounts.set(ext, (result.extCounts.get(ext) || 0) + 1);
        result.approxLoc += countLinesFast(fullPath);
        if (TEST_FILE_RE.test(rel)) result.testFiles += 1;
      }
    }
  }
  return result;
}

function detectPackages(root, manifests) {
  const pkgPaths = new Set();
  const rootPkg = readJsonSafe(path.join(root, "package.json"));
  const workspaces = Array.isArray(rootPkg?.workspaces)
    ? rootPkg.workspaces
    : Array.isArray(rootPkg?.workspaces?.packages)
      ? rootPkg.workspaces.packages
      : [];

  for (const m of manifests) {
    if (/^(?:apps|packages|services|libs|modules)\/[^/]+\/(?:package\.json|pyproject\.toml|go\.mod|Cargo\.toml)$/i.test(m)) {
      pkgPaths.add(path.dirname(m));
    }
  }

  return {
    rootPackage: rootPkg
      ? {
          name: rootPkg.name || null,
          scripts: Object.keys(rootPkg.scripts || {}),
          depCount: Object.keys(rootPkg.dependencies || {}).length,
          devDepCount: Object.keys(rootPkg.devDependencies || {}).length,
          hasTypeScript: Boolean(rootPkg.devDependencies?.typescript || rootPkg.dependencies?.typescript),
          testHints: Object.keys({ ...(rootPkg.dependencies || {}), ...(rootPkg.devDependencies || {}) }).filter((d) =>
            /^(?:vitest|jest|mocha|ava|playwright|cypress|@playwright\/test|@testing-library\/|supertest|fast-check|@stryker-mutator\/|eslint|biome|prettier|zod|joi|valibot|helmet|prisma|drizzle-orm|typeorm|sequelize|pg|mongoose)$/i.test(d),
          ),
        }
      : null,
    workspaces,
    detectedSubpackages: Array.from(pkgPaths).sort(),
  };
}

function detectSizeClass(approxLoc, subpkgCount, workspacesCount, packageManifestCount, hasMonorepoConfig) {
  if (subpkgCount >= 2 || workspacesCount >= 1 || hasMonorepoConfig || packageManifestCount >= 3) return "monorepo";
  if (approxLoc >= 50000) return "large";
  if (approxLoc >= 8000) return "medium";
  return "small";
}

function inspectGit(root, days, withRemote) {
  const isGit = safeExec("git", ["rev-parse", "--is-inside-work-tree"], root) === "true";
  if (!isGit) return { isGit: false };

  const branch = safeExec("git", ["branch", "--show-current"], root) || "(detached)";
  const statusRaw = safeExec("git", ["-c", "core.quotePath=false", "status", "--porcelain", "--", "."], root) || "";
  const statusLines = statusRaw ? statusRaw.split(/\r?\n/).filter(Boolean) : [];
  const dirtyFiles = statusLines.slice(0, 30).map((line) => line.trim());
  const lastCommit = safeExec("git", ["log", "-1", "--format=%h %ad %s", "--date=short"], root);
  const worktreesRaw = safeExec("git", ["worktree", "list", "--porcelain"], root) || "";
  const worktreeCount = (worktreesRaw.match(/^worktree /gm) || []).length;
  const stashRaw = safeExec("git", ["stash", "list"], root) || "";
  const stashCount = stashRaw ? stashRaw.split(/\r?\n/).filter(Boolean).length : 0;
  const commitCount = Number.parseInt(safeExec("git", ["rev-list", "--count", "HEAD"], root) || "0", 10) || 0;

  const logNames = safeExec("git", ["-c", "core.quotePath=false", "log", `--since=${days} days ago`, "--name-only", "--pretty=format:", "--", "."], root) || "";
  const churn = new Map();
  for (const rawLine of logNames.split(/\r?\n/)) {
    const f = rawLine.trim().replace(/\\/g, "/");
    if (!f || LOCKFILE_RE.test(f)) continue;
    if (!SOURCE_EXTS.has(path.extname(f).toLowerCase())) continue;
    churn.set(f, (churn.get(f) || 0) + 1);
  }
  const hotspots = Array.from(churn.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15)
    .map(([file, changes]) => ({ file, changes }));

  let remote = null;
  if (withRemote) {
    const ghVersion = safeExec("gh", ["--version"], root);
    if (ghVersion) {
      const issuesJson = safeExec("gh", ["issue", "list", "--limit", "100", "--json", "number"], root);
      const prsJson = safeExec("gh", ["pr", "list", "--limit", "100", "--json", "number"], root);
      remote = {
        ghAvailable: true,
        openIssuesSample: issuesJson ? JSON.parse(issuesJson).length : null,
        openPrsSample: prsJson ? JSON.parse(prsJson).length : null,
      };
    } else {
      remote = { ghAvailable: false };
    }
  }

  return {
    isGit: true,
    branch,
    dirtyCount: statusLines.length,
    dirtyFiles,
    dirtyTruncated: statusLines.length > 30,
    commitCount,
    lastCommit,
    worktreeCount,
    stashCount,
    hotspotsDays: days,
    hotspots,
    remote,
  };
}

function discoverSkillNames(targetRoot) {
  const home = os.homedir();
  const candidates = [
    path.join(targetRoot, ".agents", "skills"),
    path.join(home, ".agents", "skills"),
    path.join(home, ".gemini", "config", "skills"),
    path.join(home, ".claude", "skills"),
  ];
  const seen = new Set();
  const rootsFound = [];
  for (const dir of candidates) {
    if (!fs.existsSync(dir)) continue;
    rootsFound.push(dir);
    try {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (!entry.isDirectory() && !entry.isSymbolicLink()) continue;
        const skillMd = path.join(dir, entry.name, "SKILL.md");
        if (fs.existsSync(skillMd)) seen.add(entry.name);
      }
    } catch {
      // ignore unreadable directories
    }
  }
  return { rootsFound, skills: Array.from(seen).sort() };
}

function formatMarkdown(report) {
  const lines = [];
  lines.push(`# Reconocimiento local: \`${report.target}\``);
  lines.push("");
  const plural = (n, sing, plur) => `${n} ${n === 1 ? sing : plur}`;
  lines.push(`- **Tamaño estimado:** \`${report.sizeClass}\` (${plural(report.files.sourceFiles, "archivo de código", "archivos de código")}, ${plural(report.files.testFiles, "archivo de test", "archivos de test")}, ~${report.files.approxLoc} LOC${report.files.truncated ? ", truncado" : ""})`);
  lines.push(`- **Extensiones principales:** ${report.files.topExtensions.map((e) => `\`${e.ext}\` (${e.count})`).join(", ") || "ninguna detectada"}`);
  lines.push(`- **Directorios raíz:** ${report.files.topDirs.map((d) => `\`${d}\``).join(", ") || "(ninguno)"}`);
  lines.push(`- **Manifests (${report.files.manifests.length}):** ${report.files.manifests.slice(0, 12).map((m) => `\`${m}\``).join(", ") || "ninguno"}`);
  if (report.packages.detectedSubpackages.length > 0 || report.packages.workspaces.length > 0) {
    lines.push(`- **Subpaquetes / Workspaces:** ${(report.packages.detectedSubpackages.length ? report.packages.detectedSubpackages : report.packages.workspaces).map((p) => `\`${p}\``).join(", ")}`);
  }
  if (report.packages.rootPackage) {
    lines.push(`- **Scripts raíz (\`package.json\`):** ${report.packages.rootPackage.scripts.map((s) => `\`${s}\``).join(", ") || "ninguno"}`);
    lines.push(`- **Dependencias:** ${report.packages.rootPackage.depCount} runtime / ${report.packages.rootPackage.devDepCount} dev | Hints: ${report.packages.rootPackage.testHints.map((h) => `\`${h}\``).join(", ") || "ninguno"}`);
  }
  lines.push(`- **CI/CD:** ${report.files.ciFiles.map((f) => `\`${f}\``).join(", ") || "no detectado"}`);
  lines.push(`- **Infra/Contenedores:** ${report.files.infraFiles.slice(0, 10).map((f) => `\`${f}\``).join(", ") || "no detectado"}`);
  lines.push(`- **Instrucciones de agentes:** ${report.files.agentInstructions.map((f) => `\`${f}\``).join(", ") || "no detectadas"}`);
  lines.push(`- **Docs detectadas (${report.files.docFiles.length}):** ${report.files.docFiles.slice(0, 8).map((f) => `\`${f}\``).join(", ") || "ninguna"}`);
  lines.push(`- **Archivos sensibles (solo nombre, contenido NO leído):** ${report.files.sensitiveFiles.length ? report.files.sensitiveFiles.map((f) => `\`${f}\``).join(", ") : "ninguno"}`);
  lines.push("");
  lines.push("## Estado Git");
  if (!report.git.isGit) {
    lines.push("- No es un repositorio Git.");
  } else {
    lines.push(`- **Rama:** \`${report.git.branch}\` | **Cambios sin commitear:** ${report.git.dirtyCount} | **Commits:** ${report.git.commitCount} | **Worktrees:** ${report.git.worktreeCount} | **Stashes:** ${report.git.stashCount}`);
    if (report.git.lastCommit) lines.push(`- **Último commit:** ${report.git.lastCommit}`);
    if (report.git.dirtyFiles.length) lines.push(`- **Archivos sucios:** ${report.git.dirtyFiles.slice(0, 15).map((f) => `\`${f}\``).join(", ")}${report.git.dirtyCount > 15 ? " ..." : ""}`);
    if (report.git.hotspots.length) {
      lines.push(`- **Hotspots de churn (${report.git.hotspotsDays}d):**`);
      for (const h of report.git.hotspots.slice(0, 10)) lines.push(`  - \`${h.file}\` (${plural(h.changes, "cambio", "cambios")})`);
    }
    if (report.git.remote) {
      lines.push(`- **Remoto (\`gh\`):** disponible=${report.git.remote.ghAvailable}, issues_abiertos_muestra=${report.git.remote.openIssuesSample ?? "n/a"}, prs_abiertos_muestra=${report.git.remote.openPrsSample ?? "n/a"}`);
    }
  }
  lines.push("");
  lines.push("## Skills locales detectadas (solo nombres)");
  lines.push(report.skills.skills.length ? report.skills.skills.map((s) => `\`${s}\``).join(", ") : "ninguna");
  lines.push("");
  lines.push("## Limitaciones no observables por script");
  lines.push("- Cuota restante, fecha de renovación, ventana de contexto efectiva, modelos/niveles de esfuerzo disponibles, MCPs activos y soporte de subagentes/swarms deben verificarse en el runtime o consultarse al usuario.");
  return lines.join("\n");
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(args.target) || !fs.statSync(args.target).isDirectory()) {
    console.error(`Error: target directory does not exist: ${args.target}`);
    process.exit(1);
  }
  const walked = walkRepo(args.target, args.maxFiles);
  const packages = detectPackages(args.target, walked.manifests);
  const git = inspectGit(args.target, args.days, args.withRemote);
  const skills = discoverSkillNames(args.target);
  const topExtensions = Array.from(walked.extCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([ext, count]) => ({ ext, count }));

  const hasMonorepoConfig = walked.manifests.some((m) => /(?:^|\/)(?:pnpm-workspace\.yaml|lerna\.json|nx\.json|turbo\.json)$/i.test(m));
  const packageManifestCount = walked.manifests.filter((m) => !/(?:^|\/)tsconfig.*\.json$/i.test(m) && !/(?:^|\/)(?:pnpm-workspace\.yaml|lerna\.json|nx\.json|turbo\.json)$/i.test(m)).length;

  const report = {
    generatedAt: new Date().toISOString(),
    target: args.target,
    platform: { os: process.platform, arch: process.arch, node: process.version },
    sizeClass: detectSizeClass(walked.approxLoc, packages.detectedSubpackages.length, packages.workspaces.length, packageManifestCount, hasMonorepoConfig),
    files: {
      totalFiles: walked.totalFiles,
      sourceFiles: walked.sourceFiles,
      testFiles: walked.testFiles,
      approxLoc: walked.approxLoc,
      truncated: walked.truncated,
      topExtensions,
      topDirs: walked.topDirs.sort(),
      manifests: walked.manifests.sort(),
      sensitiveFiles: walked.sensitiveFiles.sort(),
      docFiles: walked.docFiles.sort(),
      agentInstructions: walked.agentInstructions.sort(),
      ciFiles: walked.ciFiles.sort(),
      infraFiles: walked.infraFiles.sort(),
    },
    packages,
    git,
    skills,
    unobservableByScript: [
      "quota_remaining",
      "quota_reset_at",
      "context_window",
      "available_models_and_effort_levels",
      "active_mcp_servers",
      "subagent_or_swarm_capability",
    ],
  };

  if (args.format === "json") console.log(JSON.stringify(report, null, 2));
  else console.log(formatMarkdown(report));
}

main();
