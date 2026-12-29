# Instalación, portabilidad y adaptación multiplataforma

## Contenido
- [Estructura del paquete](#estructura-del-paquete)
- [Instalación por plataforma](#instalación-por-plataforma)
- [Requisitos opcionales](#requisitos-opcionales)
- [Verificación de la instalación](#verificación-de-la-instalación)
- [Portabilidad entre agentes y modelos](#portabilidad-entre-agentes-y-modelos)

## Estructura del paquete

```text
the-last-dance/
├── SKILL.md
├── README.md
├── LICENSE
├── scripts/
│   ├── recon.mjs
│   ├── secret-guard.mjs
│   ├── validate-checkpoint.mjs
│   ├── export-issues.mjs
│   └── run-evals.mjs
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
    └── cases/
        ├── E1.json
        ├── E2.json
        ├── E3.json
        ├── E4.json
        └── E5.json
```

Todos los archivos de referencia están a **1 nivel de profundidad** desde `SKILL.md` para carga progresiva sin lecturas anidadas parciales.

## Instalación por plataforma

### 1. Ubicación canónica cross-runtime (`~/.agents/skills/`)
Reconocida por Codex, Gemini CLI, Copilot CLI y útil como origen único compartido:
- Windows: `%USERPROFILE%\.agents\skills\the-last-dance`
- macOS / Linux: `~/.agents/skills/the-last-dance`

### 2. Google Antigravity (global)
Crear un enlace hacia la ubicación canónica (o copiar la carpeta en `~/.gemini/config/skills/`):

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

### 3. Claude Code (personal)
```bash
ln -s "$HOME/.agents/skills/the-last-dance" "$HOME/.claude/skills/the-last-dance"
```

### 4. Por proyecto (compartida con el equipo vía Git)
Copiar o enlazar la carpeta en `<repo>/.agents/skills/the-last-dance/` y versionarla. En Antigravity, las skills de workspace tienen precedencia sobre las globales.

## Requisitos opcionales

- **Node.js 18+** (recomendado para `recon.mjs`, `validate-checkpoint.mjs`, `export-issues.mjs` y `run-evals.mjs`). Cero dependencias `npm`. Si no hay Node, la skill sigue operando con comandos equivalentes de shell y validación manual de checkpoints.
- **Git** (opcional, necesario solo para branch/dirty status/hotspots y modo worktree aislado).
- **`gh` CLI** (opcional, necesario solo para `--with-remote` en `recon.mjs`, `--apply` en `export-issues.mjs` o modalidad `6) Pull request` con publicación real).

## Verificación de la instalación

1. Confirmar descubrimiento:
   - En Windows PowerShell: `Test-Path "$HOME\.gemini\config\skills\the-last-dance\SKILL.md"`
   - En bash: `ls ~/.agents/skills/the-last-dance/SKILL.md`
2. Probar los scripts auxiliares y el runner de evaluación en modo seguro:
   ```bash
   node "<ruta-skill>/scripts/recon.mjs" --target . --format md
   node "<ruta-skill>/scripts/validate-checkpoint.mjs" --help
   node "<ruta-skill>/scripts/export-issues.mjs" --help
   node "<ruta-skill>/scripts/run-evals.mjs" --mode self-check
   ```
3. Verificar activación en un prompt nuevo: *"Me queda mucha cuota antes del reset; ayudame a decidir qué trabajo de alto valor hacer en este repo."*

## Portabilidad entre agentes y modelos

- La skill **no depende** de nombres propietarios de modelos ni de herramientas específicas de una plataforma.
- Los tiers `T1-Fast`, `T2-Balanced`, `T3-Deep` y `T4-Adversarial/Max` se mapean en tiempo de ejecución a lo que exponga el cliente (ej. modelos ligeros/rápidos → `T1`, equilibrados → `T2`, razonamiento profundo → `T3`, máximo esfuerzo/revisión crítica → `T4`).
- En runtimes sin soporte de subagentes/swarms, el flujo degrada limpiamente al protocolo secuencial equivalente documentado en [multiagent-orchestration.md](./multiagent-orchestration.md).
- En plataformas de solo lectura (sin shell ni escritura), se limita automáticamente a la modalidad `1) Solo análisis` y declara esa restricción en el Decision Gate.
