# Matriz de selección de modelos, esfuerzo y recursos

## Contenido
- [Las 3 restricciones ortogonales](#las-3-restricciones-ortogonales)
- [Tiers agnósticos de modelo y esfuerzo](#tiers-agnósticos-de-modelo-y-esfuerzo)
- [Matriz por tipo de tarea y paquete](#matriz-por-tipo-de-tarea-y-paquete)
- [Ajuste cuando hay gran excedente de cuota](#ajuste-cuando-hay-gran-excedente-de-cuota)
- [Mapeo en tiempo de ejecución y cambio manual](#mapeo-en-tiempo-de-ejecución-y-cambio-manual)

## Las 3 restricciones ortogonales

Nunca optimizar mirando solo la cuota semanal:

1. **Cuota total hasta renovación:** cuánto presupuesto agregado queda.
2. **Límite de tasa / concurrencia (RPM/TPM):** cuántos subagentes simultáneos admite el entorno sin throttling ni errores 429.
3. **Ventana de contexto y tiempo de reloj (wall-clock):** cuánto cabe limpio sin compactación prematura y cuánto tiempo real tiene el usuario.

Regla de distribución base de presupuesto por ejecución:
- **Reconocimiento y triaje:** `<= 5–10%`
- **Ejecución principal por olas:** `60–70%`
- **Validación adversarial, pruebas y síntesis:** **`15–20%` (reserva obligatoria)**
- **Colchón de contingencia / pivote:** `5–10%`

## Tiers agnósticos de modelo y esfuerzo

Evitar codificar nombres propietarios volátiles. En cada ejecución, mapear estos arquetipos a los modelos que el runtime exponga realmente:

| Tier | Perfil de capacidad | Nivel de esfuerzo sugerido | Uso óptimo | Uso que debe evitarse |
| :--- | :--- | :--- | :--- | :--- |
| **`T1-Fast`** | Rápido, económico, bajo costo por token | Bajo / Mínimo | Inventario de archivos, búsqueda dirigida, conteos, clasificación inicial, borradores de listas, formateo de tablas | Veredicto de seguridad, RCA complejo, diseño arquitectónico, refutación adversarial |
| **`T2-Balanced`** | Buen equilibrio velocidad/razonamiento/código | Medio | Exploración de módulos, revisión estándar de código, generación de tests unitarios/integración, docs, issues estructurados | Búsqueda mecánica masiva (caro innecesariamente) o concurrencia sutil sin segunda revisión |
| **`T3-Deep`** | Razonamiento profundo, alta precisión en síntesis | Alto | Arquitectura, análisis de seguridad/OWASP, debugging de causa raíz, condiciones de carrera, refactorizaciones riesgosas, orquestación compleja | Listar directorios, leer boilerplate o renombrar variables |
| **`T4-Adversarial/Max`** | Máximo razonamiento / esfuerzo extendido | Máximo / XHigh | Refutación adversarial de hallazgos Críticos/Altos, threat modeling complejo, revisión de invariantes matemáticos/financieros, decisiones irreversibles, comparación profunda de arquitecturas alternativas | Tareas mecánicas o exploración amplia del repositorio |

## Matriz por tipo de tarea y paquete

| Tarea / Paquete | Modelo principal | Esfuerzo | Modelos secundarios | Subagentes sugeridos | Topología | Validación recomendada | Presupuesto relativo |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Reconocimiento de repo** | `T1-Fast` (o script local) | Bajo | — | 0–2 exploradores | Script + fan-out lectura | Verificación de manifests/git real | Muy bajo (≤10%) |
| **Auditoría integral** | `T3-Deep` (orquestador) | Alto | `T1-Fast` exploración, `T2-Balanced` módulos | 3–5 (repo chico/medio), 5–8 (monorepo) | Hub-and-spoke lectura + refutador | Evidencia literal + refutador `T4` en Crítico/Alto | Alto |
| **Seguridad y robustez** | `T3-Deep` | Alto | `T2-Balanced` SCA/grep, `T4` refutador | 3–5 | Fan-out + par adversarial | Reproducción + intento de falsación + redacción check | Alto |
| **Arquitectura y escalabilidad** | `T3-Deep` | Alto | `T1-Fast` mapa deps, `T4` trade-offs | 2–4 | Pipeline (mapa → análisis → crítica) | Verificación de imports/ciclos reales | Medio–Alto |
| **Debugging / causa raíz** | `T3-Deep` | Alto | `T2-Balanced` tests de repro | 1–3 | Pipeline + hipótesis múltiples | Repro determinista antes/después | Medio–Alto |
| **Calidad y deuda técnica** | `T2-Balanced` | Medio | `T3-Deep` hotspots críticos | 2–4 | Fan-out por módulo/hotspot | Filtros de señal/ruido + tests | Medio |
| **Testing exhaustivo** | `T2-Balanced` | Medio | `T3-Deep` property/mutation design | 2–4 (partición disjunta o worktree) | Escritura aislada + integrador | Ejecución real de suite + cobertura + flakiness | Medio–Alto |
| **Rendimiento y optimización** | `T3-Deep` | Alto | `T2-Balanced` benchmarks | 1–3 | Pipeline (perfil → hipótesis → benchmark) | Medición antes/después reproducible | Medio |
| **Documentación y `AGENTS.md`** | `T2-Balanced` | Medio | `T1-Fast` extracción de scripts/rutas | 1–3 | Fan-out lectura + editor único | Cruzar rutas/comandos citados contra repo real | Bajo–Medio |
| **UX y accesibilidad** | `T2-Balanced` | Medio | `T3-Deep` flujos críticos | 1–3 | Fan-out por flujo/vista | Evidencia DOM/teclado/contraste (sin especular) | Medio |
| **Investigación y PoCs** | `T3-Deep` / `T4` | Alto–Máximo | `T2-Balanced` prototipo aislado | 2–3 | Comparación paralela + árbitro | Criterios objetivos y PoC en sandbox descartable | Alto |
| **Preparación para producción** | `T3-Deep` | Alto | `T2-Balanced` CI/Docker/docs | 3–4 | Fan-out dominios + checklist cierre | Dry-run de build/tests/config checks | Medio–Alto |
| **Refutación adversarial** | `T4-Adversarial/Max` | Máximo | — | 1 por ola (crítico independiente) | Revisor aislado sin sesgo previo | Intento explícito de refutar con evidencia | 10–15% (de la reserva) |

## Ajuste cuando hay gran excedente de cuota

Abundancia de cuota **NO** significa poner `T4` a hacer `grep` ni lanzar 12 subagentes a editar los mismos archivos. Invertir el excedente en **multiplicadores de calidad**:

1. **Más cobertura verificada:** incluir paquetes P1/P2 y hotspots históricos que normalmente se omiten.
2. **Más profundidad en zonas críticas:** pasar `T2→T3` o `T3→T4` en seguridad, dinero, concurrencia e invariantes.
3. **Más validación independiente:** sumar refutador adversarial, *property-based testing*, *mutation testing* y doble pasada de revisión sobre diffs.
4. **Más exploración útil:** generar 2–3 diseños alternativos o PoCs aisladas para decisiones arquitectónicas pendientes.

**No desperdiciar cuota en:** duplicar resúmenes ya hechos, releer archivos gigantes sin búsqueda previa, pulir micro-estilos no pedidos o fabricar hallazgos para llenar páginas.

## Mapeo en tiempo de ejecución y cambio manual

Si el runtime **no permite** que el agente cambie su propio modelo o nivel de esfuerzo (y solo el usuario puede cambiarlo en la interfaz o CLI):

1. Indicarlo explícitamente en el Decision Gate.
2. Sugerir la asignación exacta con una instrucción breve y accionable antes de iniciar la Fase 6:

```text
Configuración recomendada (requiere ajuste manual en tu cliente):
- Modelo principal: [equivalente disponible en el entorno para T3-Deep]
- Nivel de esfuerzo / razonamiento: [Alto / Máximo]
- Si mantenés el modelo actual ([modelo actual]), ajustaré las olas reduciendo [alcance/paralelismo] y reforzando las verificaciones deterministas.
¿Lo ajustaste o avanzamos con la configuración actual?
```

Si la plataforma permite fijar modelo **por subagente**, asignar tiers `T1–T4` por rol (ej.: exploradores en `T1`, revisores estándar en `T2`, especialistas críticos en `T3`, refutador en `T4`). Si no lo permite, mantener el modelo heredado y declararlo sin simular selección automática.
