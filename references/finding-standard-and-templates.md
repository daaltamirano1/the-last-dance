# Estándar de hallazgos y plantillas reutilizables

## Contenido
- [Estándar de hallazgo (17 campos)](#estándar-de-hallazgo-17-campos)
- [Clasificación y nivel de confianza](#clasificación-y-nivel-de-confianza)
- [Plantilla: Decision Gate único (Fases 2–5)](#plantilla-decision-gate-único-fases-25)
- [Plantilla: Informe final (13 secciones)](#plantilla-informe-final-13-secciones)
- [Plantilla: Informe de estado saludable (sin defectos relevantes)](#plantilla-informe-de-estado-saludable-sin-defectos-relevantes)
- [Plantilla: Issue individual](#plantilla-issue-individual)
- [Plantilla: Pull Request](#plantilla-pull-request)

## Estándar de hallazgo (17 campos)

Todo hallazgo debe seguir esta estructura (usar `N/A` únicamente cuando realmente no aplique, ej. pasos de reproducción en una oportunidad de documentación):

```markdown
### [ACM-001] Título breve y verificable
- **ID:** ACM-001
- **Título:** <descripción concreta del defecto/riesgo/oportunidad>
- **Categoría:** <seguridad | bug | arquitectura | rendimiento | testing | devops | docs | ux | deuda | modernización>
- **Clasificación:** <Confirmado | Riesgo potencial | Hipótesis | Oportunidad de mejora>
- **Severidad:** <Crítica | Alta | Media | Baja | Informativa>
- **Nivel de confianza:** <Alta | Media | Baja> (<justificación en 1 línea>)
- **Archivos y líneas:** `ruta/archivo.ext:L10-L28`
- **Evidencia verificable:** <cita literal mínima, salida de test/comando o traza; secretos SIEMPRE redactados como `[REDACTED: tipo=<tipo>, len=<n>]`>
- **Descripción del problema:** <qué ocurre con precisión>
- **Causa raíz:** <por qué ocurre>
- **Impacto actual y potencial:** <efecto concreto si ocurre o escala>
- **Pasos de reproducción:** <input/comando/escenario mínimo o N/A>
- **Solución recomendada:** <cambio concreto y mínimo>
- **Alternativas:** <otras opciones viables y trade-offs>
- **Esfuerzo estimado:** <Bajo | Medio | Alto (~)>
- **Criterios de aceptación:** <condiciones binarias verificables>
- **Pruebas necesarias:** <unit / integración / property / E2E / verificación manual>
- **Dependencias:** <IDs relacionados o "Ninguna">
```

## Clasificación y nivel de confianza

| Clasificación | Cuándo usar | Requisito mínimo |
| :--- | :--- | :--- |
| **`Confirmado`** | Defecto/riesgo demostrado y no mitigado en el código actual | `archivo:línea` + evidencia literal/repro; si es Crítico/Alto, veredicto `CONFIRMADO_RESISTENTE` del Refutador |
| **`Riesgo potencial`** | Condición real observable que falla solo bajo supuestos externos o futuros | `archivo:línea` + condición explícita que dispararía el fallo |
| **`Hipótesis`** | Sospecha razonable que no pudo verificarse por falta de runtime/contexto | Indicar exactamente qué prueba o dato permitiría confirmarla o descartarla |
| **`Oportunidad de mejora`** | Refactor, test, doc, DX o modernización sin bug activo | Valor concreto esperado y costo aproximado |

- **Confianza Alta:** verificado con ejecución/repro o traza de código completa y sin ambigüedad.
- **Confianza Media:** traza estática sólida pero depende de configuración/caller no observado.
- **Confianza Baja:** señal parcial o indirecta; nunca elevar a `Confirmado`.

## Plantilla: Decision Gate único (Fases 2–5)

Consolidar Propuesta, Selección, Configuración y Modalidad en **un único mensaje claro**:

```markdown
## Reconocimiento inicial (solo lectura)
- **Entorno verificado:** <plataforma | modelo/esfuerzo actual | subagentes: Sí/No | cuota: legible/no legible | MCPs/skills clave>
- **Proyecto:** `<ruta>` | Tamaño: `<small|medium|large|monorepo>` (~X LOC) | Stack: `<stack>` | Tests: `<estado>`
- **Git:** rama `<rama>` | cambios sin commitear: `<N>` (`<alertas de archivos sensibles sin leer contenido>`) | hotspots principales: `<top 3>`
- **Limitaciones detectadas:** <qué NO pudo verificarse y qué dato falta (ej. presupuesto aproximado / timebox / fecha de renovación)>

## Oportunidades priorizadas (ancladas en señales reales)
| Acción propuesta | Justificación (señal real) | Impacto esperado | Alcance | Complejidad | Cuota estimada | Tiempo estimado | Riesgo | Entregables esperados | Paralelización | Prioridad |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| ... | ... | ... | ... | ... | ~... | ~... | ... | ... | ... | ... |

## Paquetes recomendados
1. **<Paquete recomendado>** — <qué incluye, estimación ~cuota/~tiempo, por qué encaja mejor>
2. **<Alternativa más liviana / conservadora>** — <resumen>
3. **<Alternativa de máxima cobertura>** — <resumen>

## Configuración recomendada (`T1–T4`)
- **Modelo principal / esfuerzo:** `<tier + equivalente real si se conoce>` *(indicar si el usuario debe cambiarlo manualmente)*
- **Modelos secundarios:** `<tiers por rol>`
- **Subagentes / topología:** `<cantidad + roles o "modo secuencial sin subagentes">`
- **Skills y MCPs a reutilizar:** `<lista real verificada>`
- **Presupuesto y reserva:** `<ej. 10% recon / 65% ejecución / 20% validación / 5% colchón>` | **Human Review Bandwidth:** `<Bajo|Medio|Alto>`
- **Criterio de corte:** `<regla de rendimientos decrecientes o timebox>`

## Decisión requerida para iniciar (Fase 6)
1. **Selección:** ¿Elegís una acción, varias, un paquete o delegás por máximo impacto?
2. **Modalidad:**
   1. Solo análisis (sin modificar el proyecto)
   2. Documentación (informes/ADRs Markdown)
   3. Gestión de issues (individuales con evidencias y criterios)
   4. Implementación directa (sobre rama acordada)
   5. Implementación aislada (rama independiente o Git worktree)
   6. Pull request (cambios implementados + PR lista para revisión)
   7. Híbrida (implementar parte + documentar el resto)
3. **Presupuesto aproximado / timebox** *(si no es legible desde el entorno)* y **manejo de cambios sin commitear previos** *(si el árbol está sucio)*.
4. **Configuración:** ¿Aprobás la configuración recomendada (o la ajustás)?
```

## Plantilla: Informe final (13 secciones)

```markdown
# Informe final — The Last Dance

## 1. Resumen ejecutivo
<Veredicto en 3–5 líneas: retorno logrado, estado real del proyecto, principal riesgo/mejora y estado de validación.>

## 2. Trabajo realizado
<Olas ejecutadas, roles/topología usada (o modo secuencial) y skills/MCPs aprovechados.>

## 3. Alcance efectivamente cubierto
<Rutas, módulos, paquetes y commits analizados o modificados.>

## 4. Áreas que no pudieron analizarse
<Qué quedó fuera, por qué (permisos, tiempo, presupuesto, falta de runtime/browser) y riesgo residual.>

## 5. Hallazgos clasificados por severidad y estado
<Tabla resumen: Confirmados / Riesgos potenciales / Hipótesis / Oportunidades × Crítica/Alta/Media/Baja/Info + tasa de refutación (candidatos evaluados vs descartados). Seguida por los hallazgos completos con el estándar de 17 campos.>

## 6. Cambios implementados
<Resumen de diffs, archivos tocados, rama/worktree usado — o "Ninguno (modalidad solo análisis)".>

## 7. Pruebas ejecutadas y resultados
<Comandos exactos ejecutados, resultado real (pass/fail/skip), cobertura si se midió — o "No ejecutadas" con motivo.>

## 8. Problemas pendientes
<Bloqueos, decisiones humanas abiertas y hallazgos no resueltos.>

## 9. Issues o Pull Requests generados
<Enlaces/IDs reales creados o borradores preparados — o "Ninguno".>

## 10. Documentación producida
<Archivos Markdown/ADRs/runbooks creados o actualizados.>

## 11. Recursos consumidos
<Métricas reales si son medibles (tiempo, olas, subagentes, archivos, tokens/cuota si el runtime lo reporta) o aclaración explícita "No medible por el runtime — estimación aproximada ~...". Incluir % preservado si se cerró temprano.>

## 12. Recomendaciones para futuras sesiones (valor compuesto)
<Mejoras sugeridas a `AGENTS.md`, reglas, scripts de verificación, tests o nuevas skills para abaratar futuras sesiones.>

## 13. Próximas acciones priorizadas
<Lista P0/P1/P2 accionable con dueño sugerido y esfuerzo aproximado.>
```

## Plantilla: Informe de estado saludable (sin defectos relevantes)

Usar cuando el alcance es pequeño/limpio y la regla de rendimientos decrecientes corta la auditoría sin fabricar hallazgos:

```markdown
# Informe de verificación — Estado saludable (`<proyecto>`)

- **Resultado general:** Sin defectos Críticos ni Altos confirmados en el alcance auditado.
- **Invariantes verificadas:** <qué se comprobó realmente y cómo (ej. validación de entrada, cero deps, suite pasando)>
- **Observaciones menores / bordes a confirmar:** <máximo los reales, correctamente clasificados como Riesgo potencial/Oportunidad, usando el estándar de 17 campos>
- **Evidencia de corte de rendimientos decrecientes:** <por qué seguir buscando bugs aquí tiene bajo retorno>
- **Redirección sugerida de la cuota restante:** <ej. property-based testing, mutation testing, fuzzing controlado, otro módulo/repo con mayor superficie>
```

## Plantilla: Issue individual

```markdown
## [<SEVERIDAD>] [<CATEGORÍA>] <Título conciso> (`ACM-XXX`)

- **Clasificación:** <Confirmado | Riesgo potencial | Oportunidad> | **Confianza:** <Alta | Media | Baja>
- **Ubicación:** `<ruta:línea>`
- **Evidencia:** <cita verificable; secretos SIEMPRE redactados>

### Contexto y causa raíz
<Explicación breve y precisa.>

### Impacto
<Actual y potencial.>

### Pasos de reproducción
<Comando o escenario mínimo / N/A.>

### Propuesta de solución
<Enfoque recomendado y alternativa si aplica.>

### Criterios de aceptación
- [ ] <Condición verificable 1>
- [ ] <Condición verificable 2>
- [ ] <Tests de regresión agregados y pasando>

### Dependencias y esfuerzo
- Esfuerzo estimado: `~<Bajo|Medio|Alto>` | Depende de: `<IDs o Ninguna>`
```

## Plantilla: Pull Request

```markdown
## Resumen
<Qué problema resuelve esta PR y qué hallazgos cierra (`ACM-XXX`).>

## Cambios realizados
- `<ruta>`: <motivo del cambio>

## Aislamiento y seguridad
- Rama / worktree: `<nombre>` (sin cambios no autorizados ni secretos incluidos)
- Cambios ajenos preservados: `<sí / n/a>`

## Verificación ejecutada
- `<comando>`: `<resultado real>`

## Plan de rollback
<Cómo revertir limpiamente si apareciera un problema.>

## Foco de revisión humana
<Los 2–3 puntos exactos donde conviene que el revisor preste más atención.>
```
