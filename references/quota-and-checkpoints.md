# Gestión dinámica de cuota, rendimientos decrecientes y checkpoints

## Contenido
- [Obtención de presupuesto y capacidades](#obtención-de-presupuesto-y-capacidades)
- [Planificación por olas y reserva obligatoria](#planificación-por-olas-y-reserva-obligatoria)
- [Regla cuantitativa de rendimientos decrecientes](#regla-cuantitativa-de-rendimientos-decrecientes)
- [Protocolo de checkpointing y recuperación](#protocolo-de-checkpointing-y-recuperación)
- [Esquema JSON del checkpoint (`v1.0`)](#esquema-json-del-checkpoint-v10)
- [Procedimiento de reanudación](#procedimiento-de-reanudación)

## Obtención de presupuesto y capacidades

- Si el runtime expone cuota restante y fecha de renovación, registrarlos con `"source": "runtime_api"`.
- Si **no** son accesibles (el caso habitual), **no adivinar** ni fingir lectura. Pedir al usuario en el Decision Gate un dato mínimo aproximado:

```text
No puedo consultar tu cuota restante ni la fecha de renovación desde este entorno.
Para dimensionar las olas y reservar capacidad de validación, indicame una aproximación:
- Nivel de presupuesto: bajo | medio | alto | muy alto (o % aproximado que querés dedicar)
- Tiempo/ventana disponible antes de renovación: ej. "2 horas" o "hoy antes de las 18:00"
- Tope de entregables que te resulte cómodo revisar (ej. 1 informe, 3–5 issues o 1–2 PRs)
```

## Planificación por olas y reserva obligatoria

Dividir cualquier trabajo que supere ~15 minutos o >2 subtareas en **olas pequeñas y recuperables**:

| Franja del presupuesto | Uso | Regla |
| :--- | :--- | :--- |
| **`5–10%`** | Reconocimiento y triaje | Usar `scripts/recon.mjs` y búsqueda dirigida antes de abrir archivos grandes. |
| **`60–70%`** | Olas de ejecución (P0 → P1 → P2) | Reevaluar prioridades al cerrar cada ola antes de abrir la siguiente. |
| **`15–20%`** | **Reserva protegida** | Solo para validación adversarial, pruebas, deduplicación, informe final y limpieza. **No consumirla en exploración nueva.** |
| **`5–10%`** | Contingencia / pivote | Absorber hallazgos inesperados o cierre ordenado si el límite llega antes de tiempo. |

Después de cada ola:
1. Actualizar y validar el checkpoint.
2. Evaluar si aparecieron oportunidades P0 más valiosas que las pendientes.
3. Aplicar la regla de rendimientos decrecientes antes de iniciar la siguiente ola.
4. Si todavía hay excedente autorizado y oportunidades reales de alto retorno, proponer una ola adicional al usuario (o ejecutarla si ya delegó dentro del presupuesto aprobado).

## Regla cuantitativa de rendimientos decrecientes

**Detener, pivotar o cerrar temprano** una línea de investigación cuando se cumpla **cualquiera** de estos criterios observables:

1. **Ola seca:** una ola completa (o 2 iteraciones consecutivas sobre el mismo módulo) produce **0 hallazgos `Confirmados`** de severidad `Media` o superior.
2. **Ruido dominante:** el Refutador adversarial descarta o degrada **>50%** de los candidatos de la ola por falsos positivos o duplicación.
3. **Saturación temática:** dos subagentes consecutivos devuelven esencialmente los mismos hallazgos ya registrados o micro-preferencias estilísticas.
4. **Techo de absorción humana:** se alcanzó el límite de entregables que el usuario puede revisar sin acumular deuda de revisión.
5. **Tope de reserva:** el presupuesto restante baja al `<= 20%` (pasar inmediatamente a Fase 7 Validación y Fase 8 Cierre).

Al cortar por rendimientos decrecientes: reportar explícitamente el motivo y la capacidad preservada. **Nunca** seguir inventando hallazgos ni bajando el listón de calidad para gastar cuota.

## Protocolo de checkpointing y recuperación

### Dónde guardar el checkpoint (sin ensuciar el repositorio)
Orden de preferencia:
1. Directorio de artefactos/scratch del runtime (ej.: `<artifact-dir>/scratch/capacity-runs/<runId>.json`).
2. Directorio temporal del sistema (`%TEMP%/acm-runs/` o `/tmp/acm-runs/`) si el usuario no quiere ningún rastro en el repo.
3. Dentro del repo **solo** con autorización explícita o en una ruta ignorada localmente (ej. `.git/info/exclude`). Nunca commitear checkpoints con estado efímero salvo que el usuario lo pida.

### Cuándo escribir y validar
- Al aprobarse el Decision Gate (estado inicial con todas las tareas `pending`).
- Al iniciar y al cerrar cada ola (o tras cada cambio de estado relevante de una tarea crítica).
- Antes de parar por interrupción, límite de contexto o cierre de sesión.
- Validar siempre con:

```bash
node scripts/validate-checkpoint.mjs <ruta-checkpoint.json>
```

El validador comprueba: campos obligatorios, enums válidos, IDs/fingerprints únicos, ausencia de patrones de secretos en texto plano y reserva mínima de validación (`>= 15%`).

## Esquema JSON del checkpoint (`v1.0`)

```json
{
  "schemaVersion": "1.0",
  "runId": "acm-2026-12-28-payments-api",
  "createdAt": "2026-12-28T13:00:00Z",
  "updatedAt": "2026-12-28T13:22:00Z",
  "project": {
    "name": "payments-api",
    "path": "/repo/payments-api",
    "branch": "acm/audit-and-tests",
    "baseCommit": "abc1234",
    "sizeClass": "medium"
  },
  "mode": "hybrid",
  "budget": {
    "source": "user_estimate",
    "remainingLabel": "high (~85% semanal)",
    "timebox": "2h",
    "validationReservePct": 20,
    "wavesCompleted": 1,
    "wavesPlanned": 3,
    "consumedNotes": "No medible por API; ~25 min transcurridos"
  },
  "config": {
    "primaryTier": "T3-Deep",
    "effort": "high",
    "topology": "hub-and-spoke-readonly-plus-worktree",
    "subagentsAvailable": true,
    "skillsUsed": ["systematic-debugging", "api-security-best-practices"],
    "mcpsUsed": []
  },
  "tasks": [
    {
      "id": "T1",
      "title": "Auditoría de idempotencia en checkout y refunds",
      "wave": 1,
      "ownerRole": "Especialista en debugging",
      "status": "validated",
      "paths": ["src/checkout.ts", "src/refunds.ts"]
    }
  ],
  "findings": [
    {
      "id": "ACM-001",
      "title": "Reintento de reembolso sin clave de idempotencia",
      "category": "bug",
      "classification": "confirmed",
      "severity": "high",
      "confidence": "high",
      "files": ["src/refunds.ts:L42-L67"],
      "evidence": "POST /refunds ejecuta insert y llamada externa sin constraint unique ni idempotencyKey."
    }
  ],
  "waves": [
    {
      "wave": 1,
      "status": "completed",
      "confirmedMediaPlus": 1,
      "candidatesReviewed": 2,
      "candidatesDiscarded": 1,
      "diminishingReturnsTriggered": false
    }
  ],
  "coverage": {
    "coveredPaths": ["src/checkout.ts", "src/refunds.ts"],
    "uncoveredPaths": ["src/webhooks/", "migrations/"],
    "limitations": ["No se ejecutaron pruebas contra Postgres real"]
  },
  "nextAction": "Despachar Ola 2 (tests de caracterización en worktree aislado sobre src/refunds.ts)"
}
```

## Procedimiento de reanudación

Al retomar una sesión interrumpida o tras compactación de contexto:
1. Leer **únicamente** el checkpoint JSON y ejecutar `node scripts/validate-checkpoint.mjs <archivo>`.
2. Verificar que `git status` y `baseCommit` no hayan cambiado de forma incompatible (si el usuario movió el repo, informar y recalibrar solo las tareas afectadas).
3. **No repetir** tareas en estado `validated` ni `completed` salvo que los archivos hayan cambiado desde `updatedAt`.
4. Retomar directamente en `nextAction`, conservando los IDs `ACM-XXX` existentes y el presupuesto/reserva restantes.
