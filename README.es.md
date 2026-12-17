[English](README.md) | [한국어](README.ko.md) | [中文](README.zh.md) | [日本語](README.ja.md) | [Español](README.es.md)

# Watugonnado

**Plugin de flujo de trabajo de ingeniería multiplataforma, registro de auditoría Todo persistente, guardia Fail-Fast y verificación basada en evidencias para Antigravity, Claude Code y Codex.**

> *"Si quieres ir rápido, profundiza primero — mantén el registro de auditoría Todo visible en cada turno, bloquea de inmediato comandos destructivos y fallos fatales, y etiqueta cada afirmación."*

Inspirado en la disciplina de ingeniería de `pstack`, **Watugonnado** (`v1.0.0`) impone SpellDecks estandarizados, seguimiento transparente del progreso, hooks Fail-Fast en tiempo de ejecución y compuertas de verificación refutables en distintos agentes de programación con IA.

---

## Índice

- [¿Por qué Watugonnado?](#por-qué-watugonnado)
- [Capacidades principales](#capacidades-principales)
- [Los 5 SpellDecks canónicos](#los-5-spelldecks-canónicos)
- [Registro de auditoría inmutable de 7 estados](#registro-de-auditoría-inmutable-de-7-estados)
- [Modos de ejecución: Step-by-Step, Continuous y Autopilot](#modos-de-ejecución-step-by-step-continuous-y-autopilot)
- [Guardia de 2 niveles (Two-Tier Guard) y disyuntor `N=3` por incidente](#guardia-de-2-niveles-two-tier-guard-y-disyuntor-n3-por-incidente)
- [Verificación basada en evidencias (`watugonnado-verify`)](#verificación-basada-en-evidencias-watugonnado-verify)
- [Reglas epistémicas de respuesta](#reglas-epistémicas-de-respuesta)
- [Instalación](#instalación)
- [Arquitectura multiplataforma y estructura de archivos](#arquitectura-multiplataforma-y-estructura-de-archivos)

---

## ¿Por qué Watugonnado?

Los agentes de código con IA suelen saltarse la planificación, eliminar silenciosamente pasos fallidos o incómodos, reintentar a ciegas herramientas con errores o declarar una tarea terminada sin ejecutar comprobaciones. Watugonnado resuelve estos fallos combinando **reglas y habilidades de comportamiento** con **bloqueo determinista mediante hooks**:

1. **Sin omisión de estructura**: Toda tarea multipaso comienza emparejándose con un SpellDeck canónico y copiando sus pasos principales literalmente en una lista de verificación Todo visible.
2. **Sin omisiones silenciosas**: Nunca se borra un paso durante la tarea. Todos permanecen en el historial con uno de los 7 estados oficiales.
3. **Sin rodeos no autorizados ni bucles infinitos**: El hook de guardia (`watugonnado-guard.mjs`) bloquea de inmediato comandos destructivos no aprobados, prompts explícitos de `fail-fast` y corrupción de estado, y permite 1–2 reintentos de autorreparación por incidente (`3/3` detiene, se reinicia a `0` al tener éxito, sin límite acumulativo) para fallos rutinarios.
4. **Sin cierres sin pruebas**: Todo SpellDeck termina con dos compuertas `(Mandatory: no skip)` —`Verify & Prove` y su paso final de cierre (`Clean Up & Final Review`, `Clean Up & Final Delivery` o `Clean Up & Audit Trail`)— respaldadas por evidencia observable.

---

## Capacidades principales

| Capacidad | Descripción |
| :--- | :--- |
| **Enrutador de SpellDecks (`watugonnado`)** | Enruta tareas de nuevas funciones, corrección de errores, refactorización, investigación/documentación y orquestación personalizada en SpellDecks de 5 pasos. |
| **Lista Todo persistente** | Muestra un encabezado de estado y la lista Markdown completa al inicio de cada respuesta activa, sincronizada con herramientas nativas (`TodoWrite`, `update_plan`). |
| **Auditoría de 7 estados** | Registra `Completed`, `Skipped`, `Cancelled`, `Revised`, `In progress`, `Pending` y `Blocked` sin perder historial. |
| **Modos de ejecución triples** | Funciona por defecto en modo `Step-by-Step` (aprobación del usuario antes de cada cambio de estado), con modos opcionales `Continuous` y `Autopilot` para colaboración entre agentes. |
| **Guardia de 2 niveles y disyuntor `N=3` por incidente** | El script Node.js (`hooks/watugonnado-guard.mjs`) bloquea de inmediato comandos destructivos no aprobados, prompts explícitos de `fail-fast` y corrupción de estado, mientras permite 1–2 reintentos de autorreparación por incidente en todos los modos (deteniendo al `3er` fallo, reiniciando a `0` al tener éxito, sin límite acumulativo). |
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

## Modos de ejecución: Step-by-Step, Continuous y Autopilot

El hook comunica al asistente el modo de sesión guardado. Las conversaciones iniciadas por una persona empiezan en Step-by-Step. Para cambiar de modo hay que pedir Continuous de forma explícita. Un mensaje de otro agente, una delegación o una reanudación no cambian el modo de una sesión humana.

Las sesiones de trabajo nuevas y verificadas empiezan en Autopilot. Una operación que falla repetidamente se suspende y el trabajo independiente continúa. Consulta las [reglas del flujo](rules/AGENTS.md) para los comandos de traspaso, informe y recuperación.

**Pasar trabajo a un agente.** Una sesión entra en Autopilot solo cuando su primer mensaje lleva una asignación verificada. Esto incluye una terminal vaciada con `/clear`. La prueba es un recibo en disco escrito por quien envía, no la forma del mensaje. Por eso siguen coincidiendo un sobre modificado, un salto de línea convertido en espacio o el hangul descompuesto. Todo lo que no se puede probar queda en Step-by-Step, y quien recibe anota el motivo junto al recibo.

| Quién envía | Cómo | Resultado que puede leer quien envía |
| :--- | :--- | :--- |
| Terminal de agente en Herdr | `node hooks/handoff.mjs assign <dirección o nombre> --file task.md` | Muestra el veredicto: `accepted`, `not accepted (<motivo>)` o `not yet acknowledged`. Pulsa Enter una sola vez, y solo si la tarea sigue esperando en la entrada del receptor. |
| Terminal padre de Herdr a su hija | Un `hc send` literal (texto entre comillas o here-string de PowerShell) | El guardián lo registra. Un mensaje construido por la shell recibe un aviso. |
| Un proceso nuevo fuera de Herdr | `node hooks/handoff.mjs token --file task.md`, y luego iniciarlo con el `WATUGONNADO_ASSIGNMENT=<id>` impreso y la misma tarea | `node hooks/handoff.mjs status <id>` |
| Cualquier otro caso | Texto tecleado o pegado | Se trata como una persona. Step-by-Step. |

Los motivos habituales son `not-first-message` (vacía el receptor y vuelve a enviar), `expired`, `body-mismatch`, `mixed-with-typed-text` y `already-claimed`. En una sesión Autopilot una persona todavía puede escribir `Step-by-Step` o `fail-fast` para hacerla más estricta. Allí `Continuous` se ignora.

## Guardia de 2 niveles (Two-Tier Guard) y disyuntor `N=3` por incidente

Watugonnado aplica **Sin alternativa silenciosa** y un **límite `N=3` de autorreparación por incidente (sin límite acumulativo)** tanto en las instrucciones ([`rules/AGENTS.md`](./rules/AGENTS.md)) como en el código ([`hooks/watugonnado-guard.mjs`](./hooks/watugonnado-guard.mjs)).

### Cómo funciona `watugonnado-guard.mjs`

1. **Detección multiplataforma**: Identifica automáticamente `antigravity`, `claude` o `codex` mediante argumentos CLI (`--host=...`), estructura del payload o variables de entorno (`CLAUDECODE`, `CODEX_HOME`, etc.).
2. **Nivel 1 Bloqueo inmediato (0 tolerancia)**:
   - **Bloqueo previo de comandos destructivos**: `PreToolUse` deniega antes de ejecutarse `git reset --hard`, `git push --force`/`-f`/`--force-with-lease`, `git clean -f`, `git checkout -- .`, `git restore .`, `git branch -D`, `rm -rf`, `Remove-Item -Recurse`, `Format-Volume`, `mkfs` y `dd if=`, deteniendo todo el flujo si se repite `N=3` veces.
   - **`fail-fast` explícito y corrupción de estado**: Detiene al primer fallo (`1/1`) cuando el usuario solicita `fail-fast` / `stop on fail` / `실패 시 중단` (ignorando negaciones) y aplica Fail-Closed ante estado corrupto o pérdida de bloqueo.
3. **Nivel 2 Autorreparación `N=3` por incidente (sin límite acumulativo)**:
   - Fallos rutinarios (`edit_file` sin coincidencia exacta, rutas erróneas, errores de sintaxis o fallos iniciales de pruebas) permiten 1–2 reintentos en todos los modos sin abortar llamadas paralelas, deteniendo solo al llegar a `3/3`.
   - Al tener éxito, el contador del incidente vuelve a `0`; los subagentes pueden heredar conteos activos mediante `inheritedFailureCount` / `inherited_failure_count` o `WATUGONNADO_INITIAL_FAILURES`.
   - Un trabajador en Autopilot se detiene al sumar `9` fallos. El éxito de la operación fallida, o `10` éxitos seguidos, borra esa suma. Las operaciones suspendidas siguen suspendidas.
4. **Exclusión de sondas benignas y bloqueo estricto**:
   - Sondas simples sin encadenar (`grep`, `rg`, `findstr`, `select-string`, `test-path`, `where`, `which`, `test -e/-f/-d`, `git diff --quiet`) con salida `1`, y las herramientas de lectura que informan de un archivo inexistente, se ignoran salvo petición explícita de `fail-fast`.
   - Al activarse el bloqueo, escribe `.abort.json` atómicamente para detener **Antigravity** (`PreToolUse` `deny`, `Pre/PostInvocation` `terminate`) y **Claude Code / Codex** (`PostToolUse`/`PostToolUseFailure` `continue: false`, `PreToolUse` exit `2`), reiniciándose automáticamente en el siguiente prompt.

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

## Instalación

**Requisitos.** Node.js 18 o superior en el `PATH` (desarrollado y probado con Node 24). Herdr (`hc`) es opcional. Solo hace falta para pasar trabajo entre terminales.

1. Clona o descarga esta carpeta en cualquier lugar.
2. Ejecuta `node scripts/install.mjs`. Añade `--dry-run` para ver primero el plan. El script
   - copia el plugin en `~/.agents/plugins/Watugonnado` y lo registra en el marketplace local de esa carpeta,
   - lo copia en la carpeta de plugins de Antigravity (`~/.gemini/config/plugins/Watugonnado`),
   - actualiza las copias que Claude Code o Codex ya tenían en caché,
   - instala las reglas permanentes: `~/.claude/rules/watugonnado.md` y un bloque marcado en `~/.codex/AGENTS.md`.

   Nunca borra un archivo ni modifica texto fuera de su propio bloque.
3. Termina en cada host. El script imprime estos pasos con tus rutas reales.

| Host | Primera instalación | Después de cada actualización |
| :--- | :--- | :--- |
| Claude Code | `/plugin marketplace add ~/.agents/plugins` y después `/plugin install Watugonnado@local-agents` | Reinicia la sesión |
| Codex | Añade `[marketplaces.local-agents]` (`source_type = "local"`, `source = '<home>/.agents/plugins'`) y `[plugins."Watugonnado@local-agents"]` (`enabled = true`) en `~/.codex/config.toml` | Aprueba los hooks en `/hooks`. Codex vuelve a preguntar cada vez que cambia un archivo del plugin |
| Antigravity | Inicia una conversación nueva | Inicia una conversación nueva |

4. Comprueba la instalación con `node scripts/doctor.mjs`. Ejecuta los hooks igual que los hosts y muestra `PASS` o `FAIL` para el lanzador, el bloqueo de un comando destructivo, una asignación verificada y las reglas.

5. Inicia el flujo rápidamente con `/wtgd` en Claude Code o `$wtgd` en Codex. Es un alias corto que carga la habilidad `watugonnado` completa.

Ejecuta las pruebas con `node --test "tests/*.test.mjs"` (Node 22 o superior).

El lanzador de los hooks encuentra el plugin con cualquier nombre de marketplace y cualquier carpeta de versión. Por eso cambiar el nombre del marketplace o subir la versión no rompe los hooks. Después de editar el lanzador en `scripts/build-hooks.mjs`, ejecuta `node scripts/build-hooks.mjs` para reescribir `hooks/hooks.json`.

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
│   ├── watugonnado-guard.mjs       # Script guardia Fail-Fast multiplataforma (Node.js)
│   ├── session-policy.mjs          # Origen de la sesión y decisión del modo
│   └── handoff.mjs                 # Recibos de traspaso y la CLI assign / report / token / status
├── rules/
│   └── AGENTS.md                   # Reglas de flujo, auditoría, Fail-Fast y redacción
├── skills/
│   ├── watugonnado/
│   │   └── SKILL.md                # Habilidad principal de enrutador de SpellDecks y flujo Todo
│   ├── watugonnado-verify/
│   │   └── SKILL.md                # Habilidad obligatoria de verificación en 4 niveles
│   └── wtgd/
│       └── SKILL.md                # Alias corto: carga la habilidad watugonnado
├── scripts/
│   ├── install.mjs                 # Instalador para los tres hosts
│   ├── doctor.mjs                  # Comprobación de la instalación
│   └── build-hooks.mjs             # Escribe el lanzador en hooks/hooks.json
├── tests/                          # Pruebas de node --test
├── hooks.json                      # Definición de hooks para Antigravity
├── plugin.json                     # Identificador raíz del plugin
├── README.md                       # Documentación en inglés
├── README.ko.md                    # Documentación en coreano
├── README.zh.md                    # Documentación en chino
├── README.ja.md                    # Documentación en japonés
└── README.es.md                    # Documentación en español
```
