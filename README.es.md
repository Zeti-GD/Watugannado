[English](README.md) | [한국어](README.ko.md) | [中文](README.zh.md) | [日本語](README.ja.md) | [Español](README.es.md)

# Watugonnado

**Plugin de flujo de trabajo de ingeniería multiplataforma, registro de auditoría Todo persistente, guardia Fail-Fast y verificación basada en evidencias para Antigravity, Claude Code y Codex.**

> *"Si quieres ir rápido, profundiza primero — mantén el registro de auditoría Todo visible en cada turno, detente de inmediato cuando falle una acción crítica y etiqueta cada afirmación."*

Inspirado en la disciplina de ingeniería de `pstack`, **Watugonnado** (`v1.0.0`) impone SpellDecks estandarizados, seguimiento transparente del progreso, hooks Fail-Fast en tiempo de ejecución y compuertas de verificación refutables en distintos agentes de programación con IA.

---

## Índice

- [¿Por qué Watugonnado?](#por-qué-watugonnado)
- [Capacidades principales](#capacidades-principales)
- [Los 5 SpellDecks canónicos](#los-5-spelldecks-canónicos)
- [Registro de auditoría inmutable de 7 estados](#registro-de-auditoría-inmutable-de-7-estados)
- [Modos de ejecución: Step-by-Step vs. Continuous](#modos-de-ejecución-step-by-step-vs-continuous)
- [Universal Action Fail-Fast y hook de guardia](#universal-action-fail-fast-y-hook-de-guardia)
- [Verificación basada en evidencias (`watugonnado-verify`)](#verificación-basada-en-evidencias-watugonnado-verify)
- [Reglas epistémicas de respuesta](#reglas-epistémicas-de-respuesta)
- [Arquitectura multiplataforma y estructura de archivos](#arquitectura-multiplataforma-y-estructura-de-archivos)

---

## ¿Por qué Watugonnado?

Los agentes de código con IA suelen saltarse la planificación, eliminar silenciosamente pasos fallidos o incómodos, reintentar a ciegas herramientas con errores o declarar una tarea terminada sin ejecutar comprobaciones. Watugonnado resuelve estos fallos combinando **reglas y habilidades de comportamiento** con **bloqueo determinista mediante hooks**:

1. **Sin omisión de estructura**: Toda tarea multipaso comienza emparejándose con un SpellDeck canónico y copiando sus pasos principales literalmente en una lista de verificación Todo visible.
2. **Sin omisiones silenciosas**: Nunca se borra un paso durante la tarea. Todos permanecen en el historial con uno de los 7 estados oficiales.
3. **Sin alternativas silenciosas**: Cuando falla una herramienta crítica, llamada de modelo, delegación o comando, el hook de guardia (`watugonnado-guard.mjs`) detiene la ejecución de inmediato para evitar rodeos no autorizados.
4. **Sin cierres sin pruebas**: Todo SpellDeck termina con dos compuertas `(Mandatory: no skip)` —`Verify & Prove` y su paso final de cierre (`Clean Up & Final Review`, `Clean Up & Final Delivery` o `Clean Up & Audit Trail`)— respaldadas por evidencia observable.

---

## Capacidades principales

| Capacidad | Descripción |
| :--- | :--- |
| **Enrutador de SpellDecks (`watugonnado`)** | Enruta tareas de nuevas funciones, corrección de errores, refactorización, investigación/documentación y orquestación personalizada en SpellDecks de 5 pasos. |
| **Lista Todo persistente** | Muestra un encabezado de estado y la lista Markdown completa al inicio de cada respuesta activa, sincronizada con herramientas nativas (`TodoWrite`, `update_plan`). |
| **Auditoría de 7 estados** | Registra `Completed`, `Skipped`, `Cancelled`, `Revised`, `In progress`, `Pending` y `Blocked` sin perder historial. |
| **Modos de ejecución duales** | Funciona por defecto en modo `Step-by-Step` (aprobación del usuario antes de cada cambio de estado) con modo `Continuous` opcional. |
| **Guardia Fail-Fast en ejecución** | El script Node.js (`hooks/watugonnado-guard.mjs`) intercepta fallos en Antigravity, Claude Code y Codex y bloquea llamadas posteriores hasta el siguiente turno del usuario. |
| **Verificación con pruebas (`watugonnado-verify`)** | Exige una jerarquía de verificación de 4 niveles, control de espacio de trabajo limpio y un `(Verification Proof Report)` obligatorio. |
| **Disciplina epistémica** | Exige etiquetar cada afirmación como `(measured)`, `(inferred)` o `(guess)`, y prohíbe delegar al usuario comprobaciones ejecutables por el agente. |

---

## Los 5 SpellDecks canónicos

Antes de modificar archivos o ejecutar comandos que cambien el estado, el agente realiza un reconocimiento de solo lectura, selecciona el SpellDeck adecuado y copia sus pasos principales literalmente en la lista Todo.

### SpellDeck A — Implementación de funciones (`feature`)
1. `Context & Deep Comprehension`
2. `Design & Impact Plan`
3. `Implementation`
4. `Verify & Prove` *(Mandatory: no skip)*
5. `Clean Up & Final Review` *(Mandatory: no skip)*

### SpellDeck B — Corrección de errores (`bugfix`)
1. `Reproduce & Isolate Root Cause`
2. `Minimal Fix & Regression Plan`
3. `Apply Fix & Regression Guard`
4. `Verify & Prove` *(Mandatory: no skip)*
5. `Clean Up & Final Review` *(Mandatory: no skip)*

### SpellDeck C — Refactorización (`refactor`)
1. `Baseline Behavior & Invariants`
2. `Incremental Refactor Blueprint`
3. `Structural Transformation`
4. `Verify & Prove` *(Mandatory: no skip)*
5. `Clean Up & Final Review` *(Mandatory: no skip)*

### SpellDeck D — Investigación y documentación (`investigate`)
1. `Scope & Source Inventory`
2. `Deep Evidence Collection`
3. `Structure & Draft Synthesis`
4. `Verify & Prove` *(Mandatory: no skip)*
5. `Clean Up & Final Delivery` *(Mandatory: no skip)*

### SpellDeck E — Orquestación personalizada multifase (`custom`)
1. `Frame Goal & Definition of Done`
2. `Design Workflow & Phase Breakdown`
3. `Execute Phases Sequentially`
4. `Verify & Prove` *(Mandatory: no skip)*
5. `Clean Up & Audit Trail` *(Mandatory: no skip)*

---

## Registro de auditoría inmutable de 7 estados

Una vez registrado un paso o subpaso, nunca se elimina en silencio. Solo puede haber como máximo **un** paso principal (y un subpaso bajo él) en estado `In progress` al mismo tiempo.

| Estado | Formato | Cuándo se usa |
| :--- | :--- | :--- |
| **Completed** | `- [x] ~~1. Título — Completed~~` | Finalizado y verificado. |
| **Skipped** | `- [ ] ~~2. Título — Skipped (skip: motivo)~~` | Innecesario desde el inicio (prohibido en pasos `Mandatory: no skip`). |
| **Cancelled** | `- [ ] ~~3. Título — Cancelled (cancel: motivo)~~` | Retirado o detenido a mitad de tarea. |
| **Revised** | `- [ ] ~~4. Título original — Revised (revised → 4a: cambio y motivo)~~` | Cambió el alcance o la estrategia; el reemplazo `4a` se inserta debajo. |
| **In progress** | `- [ ] **5. Título — In progress**` | Paso activo actualmente. |
| **Pending** | `- [ ] 6. Título — Pending` | En espera de ejecución. |
| **Blocked** | `- [ ] 7. Título — Blocked (blocked: acción, error y resolución)` | Detenido por fallo o requisito faltante. |

Si nueva evidencia vuelve necesario un paso marcado como `Skipped` o `Cancelled`, se retira el tachado y la etiqueta y se reabre como `Pending` o `In progress`.

### Ejemplo de encabezado de estado

```markdown
> **(Watugonnado)** `Mode: Step-by-Step` · `Step: 3/5` · `Status: Awaiting Approval`
```

---

## Modos de ejecución: Step-by-Step vs. Continuous

- **`Step-by-Step` (Predeterminado)**:
  1. Realiza primero un reconocimiento de solo lectura.
  2. Presenta la lista Todo completa con el paso actual en `In progress`.
  3. Explica las acciones planeadas y su impacto, y espera aprobación explícita del usuario antes de cada paso que modifique el estado.
- **`Continuous` (Opcional)**:
  - Se activa cuando el usuario solicita *"run continuously"*, *"auto"*, *"연속 진행"* o *"끝까지 해줘"*.
  - Cambia el encabezado a `Mode: Continuous` y avanza secuencialmente actualizando la lista en cada transición.
  - Solo se detiene ante `Blocked`, retrocesos (backtracking) o acciones destructivas fuera del alcance.

---

## Universal Action Fail-Fast y hook de guardia

Watugonnado aplica la política estricta de **Sin alternativa silenciosa / Sin reintento ciego** tanto en las instrucciones ([`rules/AGENTS.md`](./rules/AGENTS.md)) como en el código ([`hooks/watugonnado-guard.mjs`](./hooks/watugonnado-guard.mjs)).

### Cómo funciona `watugonnado-guard.mjs`

1. **Detección multiplataforma**: Identifica automáticamente `antigravity`, `claude` o `codex` mediante argumentos CLI (`--host=...`), estructura del payload o variables de entorno (`CLAUDECODE`, `CODEX_HOME`, etc.).
2. **Detección de señales de fallo**:
   - Se detiene ante cualquier error de herramienta no exento (`payload.error`, `is_error`, códigos de salida distintos de cero, indicadores de error estructurados o eventos explícitos de fallo)
   - Decodifica códigos de salida de shell (incluyendo lectura inversa por bloques del rollout JSONL de Codex para `CommandExecution`) y restringe las heurísticas de `code` y texto de fallo a herramientas de shell
   - Salida explícita de pruebas fallidas (`N tests failed`) en ejecuciones de shell sin estado autoritativo `0`
   - Solicitudes explícitas de detención inmediata en el prompt (`fail-fast`, `stop on fail`, `실패 시 중단`, etc.), ignorando instrucciones negadas
3. **Exclusión de sondas benignas**: Comandos simples de shell sin encadenamiento cuyo código de salida autoritativo `1` significa ausencia o no coincidencia (`grep`, `rg`, `findstr`, `select-string`, `test-path`, `where`, `which`, `test -e/-f/-d`, `git diff --quiet`) se ignoran salvo que el usuario pida Fail-Fast estricto; los comandos puros de impresión (`echo`, `printf`, `write-output`, `write-host`) solo suprimen heurísticas de texto, nunca códigos de salida reales distintos de cero.
4. **Bloqueo estricto y reinicio automático**:
   - Guarda de forma atómica un marcador `.abort.json` aislado por host y sesión en `PLUGIN_DATA`, `CLAUDE_PLUGIN_DATA` o `os.tmpdir()/watugonnado-guard`, con aislamiento por `turn_id` y huella del prompt (`promptHash`).
   - **Antigravity**: Deniega llamadas posteriores en el mismo turno mediante `PreToolUse` (`{ decision: "deny", reason }`) y finaliza el turno en `PreInvocation` / `PostInvocation` con `terminationBehavior: "terminate"`.
   - **Claude Code y Codex**: Devuelve `{ continue: false, stopReason }` en `PostToolUse` (y `PostToolUseFailure` en Claude Code) y bloquea los `PreToolUse` siguientes con código de salida `2`.
   - **Reinicio en nuevo turno**: Ignora eventos tardíos de turnos anteriores y limpia el estado de aborto automáticamente cuando llega un nuevo prompt del usuario (`UserPromptSubmit`, o `PreInvocation` con nuevo prompt / `invocationNum === 0`), adaptando los mensajes de aborto al idioma detectado del usuario (inglés o coreano).

---

## Verificación basada en evidencias (`watugonnado-verify`)

[`skills/watugonnado-verify/SKILL.md`](./skills/watugonnado-verify/SKILL.md) regula la fase obligatoria `Verify & Prove` en todos los SpellDecks.

### Jerarquía de verificación en 4 niveles

1. **Nivel 1 — Pruebas automatizadas de comportamiento y reproducción**: Comandos de reproducción que fallaban antes y pasan después, suites unitarias/integración/e2e y ciclos TDD.
2. **Nivel 2 — Ejecución en entorno real / escenario de usuario**: Probar CLIs, hooks o configuraciones con entradas reales capturando stdout, stderr, código de salida y cambios de estado.
3. **Nivel 3 — Verificación estática, estructural y de esquema**: Verificadores de tipos, compiladores, linters, analizadores JSON/YAML/TOML y validación de rutas o símbolos.
4. **Nivel 4 — Auditoría de documentación, etiquetas epistémicas y completitud**: Contrastar cada requisito del usuario, comprobar rutas, enlaces y codificación sin marcadores pendientes, y asegurar que ninguna comprobación verificable quede como `(guess)`.

Si el proyecto no tiene suite de pruebas, `watugonnado-verify` construye una rutina dinámica de `2–5` controles (por ejemplo **Carga en ruta normal**, **Contrato de fallo / Fail-Fast**, **Regresión y compatibilidad multiplataforma** y **Espacio de trabajo limpio**), confirma que no queden scripts temporales y exige un `(Verification Proof Report)` con veredicto `PASS` o `FAIL`.

---

## Reglas epistémicas de respuesta

Cada turno de conversación cumple cuatro reglas estrictas de redacción:

1. **Comenzar por lo que cambia para el usuario**: Abrir con la decisión requerida, cambio de comportamiento o impacto visible.
2. **Oraciones declarativas cortas**: Evitar rayas (`—`) o dos puntos (`:`) como conectores en prosa fuera del encabezado/lista Watugonnado, bloques de código, rutas de archivos y URLs.
3. **Etiquetar cada afirmación factual**: Añadir `(measured)`, `(inferred)` o `(guess)` a toda afirmación, diagnóstico, predicción o resultado.
4. **No delegar al usuario comprobaciones ejecutables por el agente**: Ejecutar todas las verificaciones posibles para elevar los puntos `(guess)` a `(measured)` antes de informar.

---

## Arquitectura multiplataforma y estructura de archivos

| Plataforma | Manifiesto / Reglas | Sincronización Todo nativa | Eventos de hook Fail-Fast |
| :--- | :--- | :--- | :--- |
| **Antigravity** | [`plugin.json`](./plugin.json), [`hooks.json`](./hooks.json), [`rules/AGENTS.md`](./rules/AGENTS.md) | Lista Markdown | `PreInvocation`, `PreToolUse`, `PostToolUse`, `PostInvocation` |
| **Claude Code** | [`.claude-plugin/plugin.json`](./.claude-plugin/plugin.json), [`hooks/hooks.json`](./hooks/hooks.json) | `TodoWrite` + Markdown | `UserPromptSubmit`, `PreToolUse`, `PostToolUse`, `PostToolUseFailure` |
| **Codex** | [`.codex-plugin/plugin.json`](./.codex-plugin/plugin.json), [`hooks/hooks.json`](./hooks/hooks.json) | `update_plan` + Markdown | `UserPromptSubmit`, `PreToolUse`, `PostToolUse` (`PostToolUseFailure` es específico de Claude) |

### Estructura del repositorio

```text
Watugonnado/
├── .claude-plugin/
│   └── plugin.json                 # Manifiesto de plugin para Claude Code (v1.0.0)
├── .codex-plugin/
│   └── plugin.json                 # Manifiesto y metadatos UI para Codex
├── hooks/
│   ├── hooks.json                  # Definición de hooks para Claude Code y Codex
│   └── watugonnado-guard.mjs       # Script guardia Fail-Fast multiplataforma (Node.js)
├── rules/
│   └── AGENTS.md                   # Reglas de flujo, auditoría, Fail-Fast y redacción
├── skills/
│   ├── watugonnado/
│   │   └── SKILL.md                # Habilidad principal de enrutador de SpellDecks y flujo Todo
│   └── watugonnado-verify/
│       └── SKILL.md                # Habilidad obligatoria de verificación en 4 niveles
├── hooks.json                      # Definición de hooks para Antigravity
├── plugin.json                     # Identificador raíz del plugin
├── README.md                       # Documentación en inglés
├── README.ko.md                    # Documentación en coreano
├── README.zh.md                    # Documentación en chino
├── README.ja.md                    # Documentación en japonés
└── README.es.md                    # Documentación en español
```
