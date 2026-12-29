# Plantilla: Decision Gate único (Fases 2–5)

Consolidar Propuesta, Selección, Configuración y Modalidad en **un único mensaje claro** antes de mutar código o publicar artefactos externos:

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
