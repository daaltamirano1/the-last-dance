# Catálogo de oportunidades, paquetes y priorización

## Contenido
- [Regla de anclaje dinámico](#regla-de-anclaje-dinámico)
- [Dominios no obvios de alto retorno](#dominios-no-obvios-de-alto-retorno)
- [Sistema de priorización (ROI y capacidad de revisión)](#sistema-de-priorización-roi-y-capacidad-de-revisión)
- [Tabla obligatoria de oportunidades (11 columnas)](#tabla-obligatoria-de-oportunidades-11-columnas)
- [Paquetes de trabajo combinados (9 arquetipos)](#paquetes-de-trabajo-combinados-9-arquetipos)
- [Mapa de delegación a skills y MCPs](#mapa-de-delegación-a-skills-y-mcps)

## Regla de anclaje dinámico

No volcar el catálogo completo al usuario. Seleccionar únicamente entre **5 y 12 oportunidades** (o hasta 15 en monorepos) **ancladas en señales observables** del reconocimiento (`recon.mjs`, Git, tests, manifiestos, docs, hotspots). Descartar categorías sin superficie aplicable (ej.: no proponer auditoría de bundles en una librería backend sin frontend).

Cuando la superficie sea pequeña o muy limpia, proponer inversiones de **verificación profunda** (property-based testing, mutation testing, fuzzing controlado, análisis formal de invariantes) o señalar explícitamente qué otro módulo/proyecto ofrece mayor retorno.

## Dominios no obvios de alto retorno

Además de los dominios estándar de ingeniería (bugs, arquitectura, seguridad, testing, rendimiento, refactor, CI/CD, docs, UX), evaluar explícitamente estas 5 superficies que suelen pasarse por alto:

### 1. Agent-Readiness y harness
Evaluar qué tan fácil es para futuros agentes trabajar en el repo: comandos rápidos de verificación, mensajes de error diagnósticos, `AGENTS.md` conciso, contratos de tipos estrictos, scripts deterministas, fixtures aislados y guías de arquitectura.

### 2. Supply-chain y reproducibilidad
Integridad de lockfiles; reproducibilidad de builds; licencias incompatibles; dependencias abandonadas o con bus-factor 1; pines de versiones en CI y contenedores.

### 3. Pruebas de caracterización y migración en sandbox
Golden-master / characterization tests sobre código legado sin cobertura *antes* de refactorizar; PoC de actualización mayor de framework/runtime en rama o worktree descartable midiendo roturas reales.

### 4. Drift de contratos y esquemas
Discrepancias entre OpenAPI/GraphQL, migraciones de DB, validadores runtime (Zod/Pydantic) y tipos estáticos en frontend/backend.

### 5. Triage de hotspots Git y código zombi
Cruzar `git log` churn (`hotspots` de `recon.mjs`) con tamaño/complejidad y cobertura para enfocar esfuerzo donde realmente ocurren bugs. Detectar feature flags vencidos, endpoints huérfanos y configuraciones sin uso.

## Sistema de priorización (ROI y capacidad de revisión)

Puntuar cada oportunidad de **1 a 5** en cada dimensión:

- **Impacto (`I`):** valor real para fiabilidad, seguridad, velocidad o negocio (1=cosmético, 5=riesgo crítico o desbloqueo mayor).
- **Confianza (`C`):** evidencia observable hoy (1=especulativo, 3=señal indirecta, 5=evidencia verificada en recon).
- **Complejidad (`K`):** esfuerzo técnico y de coordinación (1=trivial, 5=multimódulo/riesgoso).
- **Riesgo operativo (`R`):** probabilidad de introducir regresiones o costos ocultos (1=solo lectura, 5=toca pagos/auth/datos en prod).

```text
ROI = (I × C) / (K × R)
```

| Rango ROI | Prioridad | Criterio |
| :--- | :--- | :--- |
| `>= 3.0` | **P0 — Inmediata** | Alto impacto, buena evidencia y bajo riesgo/fricción. |
| `1.5 – 2.9` | **P1 — Alta** | Buen retorno; ejecutar tras P0 o en paralelo con aislamiento. |
| `0.8 – 1.4` | **P2 — Media** | Útil si sobra presupuesto o dentro de un paquete temático. |
| `< 0.8` | **P3 — Diferir** | Bajo retorno o demasiado riesgo; solo documentar o convertir en PoC aislada. |

**Ajuste obligatorio por Human Review Bandwidth:**
Estimar cuántos entregables puede revisar realmente el usuario (`Bajo`: 1 informe o 1–2 PRs chicos; `Medio`: 3–5 temas; `Alto`: revisión dedicada multi-PR). Si las oportunidades exceden ese ancho de banda, **agrupar o posponer en backlog** en vez de generar deuda de revisión.

## Tabla obligatoria de oportunidades (11 columnas)

Usar `~` en cualquier estimación no medida directamente.

| Acción propuesta | Justificación (señal real) | Impacto esperado | Alcance | Complejidad | Cuota estimada | Tiempo estimado | Riesgo | Entregables esperados | Paralelización | Prioridad |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `[Nombre concreto]` | `[Evidencia de recon/archivo]` | `Alto / Medio / Bajo` | `[Módulos o rutas]` | `Baja / Media / Alta` | `Bajo / Medio / Alto / Muy alto (~)` | `~X min` | `Bajo / Medio / Alto` | `[Informe / Tests / PR / Issues]` | `Sí (lectura) / Sí (worktree) / No` | `P0 / P1 / P2 / P3` |

## Paquetes de trabajo combinados (9 arquetipos)

Adaptar siempre el alcance y el costo estimado a los archivos reales detectados:

| Paquete | Cuándo recomendarlo | Composición típica |
| :--- | :--- | :--- |
| **Auditoría integral del repositorio** | Primera sesión o repo sin revisión reciente | Recon profundo + arquitectura + bugs/hotspots + seguridad base + informe ejecutivo |
| **Seguridad y robustez** | APIs, auth, datos sensibles, archivos `.env*`/`.bak` detectados | Threat model + OWASP + secretos + SCA + refutación adversarial + tests de regresión |
| **Arquitectura y escalabilidad** | Acoplamiento alto, monorepo o crecimiento esperado | Mapa de dependencias + ciclos + SPOF + ADRs + simulación de carga/crecimiento |
| **Calidad y deuda técnica** | Churn alto en Git, archivos gigantes o código legado | Hotspots + code smells + código muerto + duplicación + plan de refactor gradual |
| **Testing exhaustivo** | Baja cobertura en rutas críticas o tests flaky | Gaps críticos + caracterización + unit/integración/E2E + property/mutation testing |
| **Documentación completa** | Sin `README`/`AGENTS.md`, docs desfasadas o equipo nuevo | README + mapa de conocimiento + API docs + diagramas Mermaid + runbooks + `AGENTS.md` |
| **Preparación para producción** | Pre-release o sin CI/observabilidad | CI/CD + Docker + logs/métricas + DR/backups + smoke tests + checklist go-live |
| **Exploración y experimentación** | Repo saludable con gran cuota sobrante | PoCs aisladas + comparación de alternativas + fuzzing + revisión adversarial de diseño |
| **Aprovechamiento máximo de capacidad** | Gran excedente de cuota antes de reset y tiempo suficiente | Combinación por olas priorizadas (P0→P1→P2) con validación adversarial y reevaluación al cierre de cada ola |

## Mapa de delegación a skills y MCPs

Antes de diseñar trabajo desde cero, cruzar cada oportunidad seleccionada con las **skills instaladas y servidores MCP verificados** en el entorno (ejemplos comunes; confirmar disponibilidad real en cada sesión):

- Seguridad / APIs / normativas → skills de seguridad o auditoría normativa instaladas.
- Debugging / errores intermitentes → skill de debugging sistemático.
- Testing / refactor → skills de TDD, revisión de código o auditoría de repo.
- Frontend / UX / accesibilidad → skills de accesibilidad, DevTools o diseño UI.
- Rendimiento → skills de optimización de performance o profiling.
- Documentación de librerías/frameworks actualizados → MCP de documentación oficial (si está conectado).
- Archivos externos/issues/PRs → CLI o MCP correspondiente solo si tiene permisos y autorización.

Indicar explícitamente qué skill/MCP se invocará y qué vacío cubre trabajo propio de esta skill.
