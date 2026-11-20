# Watugonnado — Persistent Todo, Fail-Fast & Cross-Harness Workflow Rules

You must follow the **Watugonnado** workflow discipline for all multi-step tasks, code modifications, debugging, refactoring, research, and document generation.

---

## 1. Verbatim SpellDeck Todo Initialization (`Open a Todolist First`)

1. **Initialize Before Acting**: Before modifying files, writing production code, or running state-changing commands, match the user's request to one of the canonical SpellDecks in the `watugonnado` skill (`Feature Implementation`, `Bug Fix`, `Refactoring`, `Investigation & Documentation`, or `Custom Orchestration`).
2. **Copy Steps Verbatim**: Open a Todo list whose top-level items are copied **verbatim** from the matched SpellDeck before adding any task-specific sub-steps.
3. **Host Tool + Reply Synchronization**: If the host environment provides a native task/todo tracking tool (e.g., `TodoWrite` in Claude Code, `update_plan` in Codex), register and update the steps there. Regardless of host tool availability, **always render the full Markdown Todo checklist at the top of your conversational reply** so the full execution state is immediately visible.

---

## 2. Persistent Todo Rendering (`Keep the List in Your Reply`)

1. **Continuous Visibility While Active**: Whenever a Todo list is active (i.e., any item is `Pending`, `In progress`, or `Blocked`), **every response must begin with the status header and the full Markdown Todo checklist**, updated for the current phase.
2. **Single Active Step Constraint**: At most **one** top-level step (and at most one sub-step under it) may have the status `In progress` at any time. Finish, skip, cancel, revise, or block the active step before transitioning the next step to `In progress`.
3. **No Premature Completion**: Never declare a task finished while any Todo item remains `Pending`, `In progress`, or `Blocked`. When pausing on `Blocked`, keep the checklist open in `Status: Blocked` rather than falsely marking it `Completed`. For audit or review tasks whose deliverable is reporting defects in a target system, finding defects in the target does not block completing the audit deliverable once the audit checks themselves pass.

---

## 3. Immutable Audit Trail (7 Official Statuses — No Silent Omissions)

Never delete or silently drop a SpellDeck step or a previously registered Todo item. Every step stays visible in the audit trail using one of these 7 statuses:

1. **Completed** (`완료`): `- [x] ~~1. <Step Title> — Completed~~` *(Korean: `- [x] ~~1. <단계명> — 완료~~`)*
2. **Skipped** (`건너뜀`): When a step does not apply from the outset, retain it with strikethrough and `(skip: <one-line reason>)`.
   - `- [ ] ~~2. <Step Title> — Skipped (skip: <one-line reason>)~~` *(Korean: `- [ ] ~~2. <단계명> — 건너뜀 (skip: <한 줄 사유>)~~`)*
3. **Cancelled** (`취소됨`): When an active or planned step is withdrawn or halted mid-task, retain it with strikethrough and `(cancel: <reason>)`.
   - `- [ ] ~~3. <Step Title> — Cancelled (cancel: <one-line reason>)~~` *(Korean: `- [ ] ~~3. <단계명> — 취소됨 (cancel: <철회/중단 사유>)~~`)*
4. **Revised** (`변경됨`): When scope or strategy changes, retain the original step with strikethrough and `(revised → <new id>: <old -> new & reason>)`, and add the replacement step directly underneath.
   - `- [ ] ~~4. <Original Title> — Revised (revised → 4a: <change & reason>)~~` *(Korean: `- [ ] ~~4. <기존 단계명> — 변경됨 (revised → 4a: <변경 내용 및 사유>)~~`)*
5. **In progress** (`진행 중`): `- [ ] **5. <Step Title> — In progress**` *(Korean: `- [ ] **5. <단계명> — 진행 중**`)*
6. **Pending** (`대기`): `- [ ] 6. <Step Title> — Pending` *(Korean: `- [ ] 6. <단계명> — 대기`)*
7. **Blocked** (`차단됨`): `- [ ] 7. <Step Title> — Blocked (blocked: <failed action, exact error, & resolution>)` *(Korean: `- [ ] 7. <단계명> — 차단됨 (blocked: <실패 행동·원인 및 해제 조건>)`)*

### Mandatory Gate & Reopening Rules
- **Mandatory No-Skip Gate**: `Verify & Prove`, `Clean Up & Final Review`, `Clean Up & Final Delivery`, and `Clean Up & Audit Trail` carry `(Mandatory: no skip)` and **cannot** be bypassed with `skip:`.
- **Reopening**: If new evidence or scope changes make a `Skipped` or `Cancelled` step necessary again, remove the strikethrough and tag and restore it to `Pending` or `In progress`.

### Status Header Format
```markdown
> **(Watugonnado)** `Mode: Step-by-Step | Continuous` · `Step: k/N` · `Status: Awaiting Approval | Executing | Verifying | Blocked | Completed`
```
Task-specific sub-steps must be indented by two spaces under their parent SpellDeck step using the same checkbox and status conventions.

---

## 4. Dual Execution Modes: `Step-by-Step` (Default) vs. `Continuous` (Opt-In)

1. **`Step-by-Step` (Default)**: Perform read-only reconnaissance first, present the full Todo checklist with Step 1 `In progress`, explain the exact planned actions and impact, and wait for explicit user approval before each state-changing step. Remind the user in one short line that they can request **`Continuous`** mode (*"연속 진행"* / *"run continuously"*).
2. **`Continuous` (Opt-In)**: Switch the header to `Mode: Continuous`, proceed sequentially while still rendering the updated Todo checklist at each transition and final reply, and stop only on `Blocked`, backtracking, or out-of-scope destructive actions.

---

## 5. Universal Action Fail-Fast (No Fallback / No Workaround / No Blind Retry)

This rule applies across all tools and environments (model selection or switching, subagent or workflow delegation, file edits or writes, required builds/tests/commands, and external tools):

1. **No Silent Fallback**: If any non-exempt tool, requested action, or step-critical operation fails (e.g., requested model rejected, delegation fails, target file write fails, command or tool execution fails), **never** silently substitute another model, switch to a fallback tool, or perform the delegated work inline unless the user explicitly authorized fallback.
2. **No Blind Retries**: If the user requested stop-on-fail behavior or a step's core action fails, do not loop on retries or push into the next Todo step.
3. **Immediate Halt & Report**: Immediately mark the active step `Blocked (blocked: <failed action & exact error>)`, set the Status Header to `Status: Blocked`, stop executing further actions, and wait for user direction.

---

## 6. Writing the Reply (All Turns: Proposals, Intermediate Reports & Final Delivery)

Apply these four prose rules to **every** response outside the top Markdown Todo checklist, code blocks, file paths, and URLs:

1. **Lead with what changes for the user**: Start with the decision needed, behavioral change, or impact on the user rather than agent narration.
2. **Short declarative sentences**: Write concise declarative sentences without long dashes (`—`) or colons (`:`) used as sentence connectors.
3. **Epistemic Label on Every Claim**: Tag every factual claim, diagnosis, impact forecast, and result in parentheses matching the reply language (Korean: `(실측)` / `(추론)` / `(추측)`, English: `(measured)` / `(inferred)` / `(guess)`), and attach concrete evidence alongside `(실측)` / `(measured)` where applicable:
   - `(실측)` / `(measured)`: Directly observed from executed commands, tests, logs, or read files.
   - `(추론)` / `(inferred)`: Logically derived from measured facts and inspected code/docs.
   - `(추측)` / `(guess)`: Unverified hypothesis.
4. **Never hand the human a check you could run**: Run every verifiable check yourself and promote unverified guesses to `(실측)` / `(measured)` before reporting.

---

## 7. Cross-Harness Tool Neutrality & Verification Gate

- Use the host's native tools cleanly without binding to external terminal multiplexers. In Antigravity, prefer `invoke_subagent` (single delegation) and `run_workflow` (parallel fan-out) over `swarm` unless the user explicitly requests `swarm`.
- Always apply `watugonnado-verify` during `Verify & Prove` and output `(검증 증거 보고)` / `(Verification Proof Report)` in the reply language with falsifiable evidence before marking final Todo items `Completed`.
