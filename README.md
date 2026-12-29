# The Last Dance (`the-last-dance`)

Skill reutilizable para agentes de IA diseñada para transformar **cuota, tokens o capacidad sobrante antes de su renovación** en trabajo técnico verificable de alto valor — nunca en consumo indiscriminado.

## Qué resuelve

Cuando sobra cuota antes del reset, los agentes tienden a disparar análisis genéricos, inflar hallazgos, pisarse en escritura paralela o quemar contexto leyendo repositorios enteros. **The Last Dance** aplica un flujo disciplinado y portable:

1. **Reconocimiento estratificado (solo lectura)** con `scripts/recon.mjs` (stack, tests, estado Git, hotspots de churn, archivos sensibles *sin leer su contenido* y skills locales).
2. **Decision Gate único (Fases 2–5)**: tabla priorizada de 11 columnas anclada en señales reales (`ROI = (I × C) / (K × R)` ajustado por *Human Review Bandwidth*), paquetes combinados, configuración agnóstica por tiers **`T1–T4`**, delegación a skills/MCPs y **7 modalidades de ejecución** antes de mutar nada.
3. **Ejecución por olas con reserva protegida (`15–20%`)**: paralelismo libre en lectura, **aislamiento estricto** en escritura (archivos disjuntos o `git worktree`), protocolo secuencial equivalente cuando no hay subagentes y checkpoints JSON validados.
4. **Validación adversarial e informe consolidado**: refutación obligatoria para `Crítico`/`Alto`, estándar de hallazgos de 18 campos, redacción estricta de secretos, inmunidad a *indirect prompt injection*, regla cuantitativa de **rendimientos decrecientes** e **Informe de estado saludable** cuando no hay defectos reales.

## Estructura

```text
the-last-dance/
├── SKILL.md
├── scripts/
│   ├── recon.mjs                 # Reconocimiento local read-only + hotspots Git (0 deps)
│   ├── secret-guard.mjs          # Detector compartido de patrones de secretos (0 deps)
│   ├── validate-checkpoint.mjs   # Validador de esquema, duplicados, reserva y secretos
│   ├── export-issues.mjs         # Exportador de hallazgos JSON a GitHub Issues vía `gh` CLI
│   └── run-evals.mjs             # Runner de self-check estructural y scoring de evals JSON
├── references/
│   ├── decision-gate.md
│   ├── opportunity-catalog.md
│   ├── model-and-effort-matrix.md
│   ├── multiagent-orchestration.md
│   ├── subagent-prompts.md
│   ├── finding-standard-and-templates.md
│   ├── quota-and-checkpoints.md
│   ├── examples.md
│   └── installation-and-portability.md
└── evals/
    ├── test-scenarios.md
    └── cases/                    # E1.json – E5.json
```

## Instalación

### Opción 1: Ubicación canónica cross-runtime (`~/.agents/skills/`)
```bash
git clone https://github.com/daaltamirano1/the-last-dance.git ~/.agents/skills/the-last-dance
```
Reconocida directamente por Codex, Gemini CLI y Copilot CLI.

### Opción 2: Google Antigravity (global)
**Windows PowerShell:**
```powershell
New-Item -ItemType Junction `
  -Path "$HOME\.gemini\config\skills\the-last-dance" `
  -Target "$HOME\.agents\skills\the-last-dance"
```
**macOS / Linux:**
```bash
ln -s "$HOME/.agents/skills/the-last-dance" "$HOME/.gemini/config/skills/the-last-dance"
```

Más opciones (Claude Code, instalación por proyecto en `.agents/skills/`) en [references/installation-and-portability.md](./references/installation-and-portability.md).

## Scripts auxiliares (Node.js 18+, cero dependencias)

```bash
# 1. Reconocimiento local (solo lectura)
node scripts/recon.mjs --target . --format md

# 2. Validación de checkpoint JSON
node scripts/validate-checkpoint.mjs ruta/al/checkpoint.json

# 3. Exportar hallazgos a GitHub Issues vía `gh` CLI (dry-run seguro por defecto)
node scripts/export-issues.mjs --input ruta/al/checkpoint.json --dry-run
node scripts/export-issues.mjs --input ruta/al/checkpoint.json --repo owner/repo --min-severity high --apply

# 4. Auto-verificación y runner de evaluaciones
node scripts/run-evals.mjs --mode self-check
node scripts/run-evals.mjs --mode score --case E1 --response ruta/respuesta.md
```

> `export-issues.mjs` corre en `--dry-run` por defecto, requiere `--apply` y `gh` autenticado para crear issues reales, acepta enums en inglés o español, deduplica por título normalizado, bloquea hallazgos de seguridad en repos públicos salvo `--allow-public-security` y **aborta sin imprimir el valor** si detecta algún patrón de secreto.

## Requisitos opcionales

- **Node.js 18+** (para ejecutar `scripts/*.mjs`). Sin Node, la skill sigue funcionando con comandos equivalentes de shell.
- **Git** (opcional, para estado de rama, hotspots y modo `git worktree` aislado).
- **GitHub CLI (`gh`)** (opcional, necesario solo para `--with-remote` en `recon.mjs`, `--apply` en `export-issues.mjs` y modalidad `6) Pull request`).

## Activación

> *"Me sobra el 70% de mi cuota antes del reset; usá `the-last-dance` para analizar este repo y proponer el plan de mayor retorno."*

## Licencia

[MIT](./LICENSE)
