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
> **(Watugonnado)** `Mode: Step-by-Step | Continuous | Autopilot` · `Step: k/N` · `Status: Awaiting Approval | Executing | Verifying | Blocked | Completed`
```
Task-specific sub-steps must be indented by two spaces under their parent SpellDeck step using the same checkbox and status conventions.

---

## 4. Tri-Mode Execution: `Step-by-Step` (Default), `Continuous` (Opt-In) & `Autopilot` (Agent-to-Agent / Opt-In)

1. **`Step-by-Step` (Default)**: Perform read-only reconnaissance first, present the full Todo checklist with Step 1 `In progress`, explain the exact planned actions and impact, and wait for explicit user approval before each state-changing step. Remind the user in one short line that they can request **`Continuous`** mode (*"연속 진행"* / *"run continuously"*) or **`Autopilot`** mode (*"자동 주행"* / *"autopilot"*).
2. **`Continuous` (Opt-In)**: Switch the header to `Mode: Continuous`, proceed sequentially while still rendering the updated Todo checklist at each transition and final reply, and stop only on `Blocked`, backtracking, or out-of-scope destructive actions.
3. **`Autopilot` (Agent-to-Agent / Opt-In)**: Activated when agents work with each other (subagent delegation, multi-agent workflows, swarm, or peer terminals) or when the user requests *"자동 주행"*, *"오토파일럿"*, *"autopilot"*, or *"에이전트끼리"*. Switch the header to `Mode: Autopilot` and maximize autonomous completion:
   - **Action Block vs. Workflow Stop Separation**: Block any unapproved dangerous action before it executes, but if a safe, authorized alternative path achieves the same goal, continue via that path. Stop the entire Autopilot workflow only when a required step has no safe authorized path or shared state integrity cannot be trusted.
   - **Autonomous Self-Healing (Do Not Stop)**: Do **not** stop the workflow on recoverable tool/command/build/test failures, broken assumptions (record `Revised` in the audit trail and self-backtrack automatically), single subagent failures (provide feedback or reassign while preserving the failure counter), or 1st-pass `Verify & Prove` `FAIL` verdicts (treat 1st-pass `FAIL` as a self-repair trigger and re-verify against the original acceptance criteria).
   - **User Stop/Cancel Precedence**: Direct stop or cancellation instructions from the user override all Autopilot recovery rules and must be propagated immediately to child agents.
   - **5 Hard-Stop Conditions (Only Reasons Autopilot Stops)**:
     1. **Out-of-Scope or Unapproved Destructive Action**: Any modification outside the designated scope (even minor edits) or destructive operations inside the scope that risk losing user work (`git reset --hard`, `git push --force`, etc.) when no safe authorized alternative exists. If an external mutation times out, inspect whether it took effect first; stop if the outcome cannot be verified and retrying has side effects.
     2. **Security, Credential & Permission Boundary**: (a) Block secret exposure or auth/sandbox bypass before the first attempt. (b) On permission or credential shortage, check whether an approved authentication method can complete the required step first; stop only when human approval or grant is the sole remaining step, reporting only the required permission and target without requesting or logging raw secrets.
     3. **Infinite Loop & Deadlock Circuit Breaker (`N=3` Per Incident)**: Stop when the same required step or action accumulates 1 initial failure plus 2 evidence-backed recovery failures (`N=3`) without succeeding (or immediately if no new input, hypothesis, or action remains to try). There is no cumulative task-wide cap once an incident succeeds and recovers, but active failure counts persist across subagent reassignments and `Revised` step renames until resolved. Declare deadlock only on confirmed circular waits that cannot be resolved by safe cancellation or reassignment, never on brief slow responses.
     4. **Core Goal Contradiction or Missing Mandatory Ground-Truth Source**: Stop when continuing would force the agent to make a core user decision because an unsubstitutable mandatory input source is absent after searching the designated scope, or conflicting requirements invert the acceptance criteria and cannot be resolved by explicit priority rules.
     5. **Audit Trail or Shared Session State Corruption**: Separate transient lock contention (wait and re-check) from actual state corruption where the latest state, write ownership, or active abort validity cannot be determined (`stateCorrupted`, lost lock ownership). On actual corruption, halt mutations across all agents sharing that state without force-deleting locks or creating blank state files.

---

## 5. Two-Tier Guard & Per-Incident `N=3` Circuit Breaker

1. **Tier 1 — Immediate Hard Block (`0` Grace)**:
   - **Unapproved Destructive Commands**: Block destructive commands (`git reset --hard`, `git push --force`, dangerous `rm -rf`, etc.) before execution on the first attempt.
   - **Explicit Strict Fail-Fast Prompt**: When the user explicitly requests stop-on-fail (`실패 시 중단`, `fail-fast`, `stop on fail`), halt immediately on the 1st failure (`1/1`).
   - **Session State Corruption**: Halt immediately on corrupted session state or lost lock ownership.
2. **Tier 2 — Per-Incident Self-Correction (`N=3` Default Across All Modes, No Cumulative Cap)**:
   - **1–2 Self-Correction Retries Allowed**: For routine tool hiccups (`edit_file` target mismatch, duplicate match, `read_file` path typo, one-off shell syntax typo, or initial build/test failure), allow up to 2 evidence-backed self-correction retries per incident (stopping on the `3rd` failure, `3/3`) without aborting sibling parallel tool calls. Once the action succeeds, its incident failure counter resets to `0`.
   - **No Silent Scope/Model Fallback**: Even within the 3-attempt incident budget, never silently substitute a rejected model or bypass designated folder boundaries without user authorization.
   - **Immediate Halt on Breaker Trip (`3/3`)**: When an incident reaches `3/3` failures (or triggers any of the 5 Hard-Stop Conditions), immediately mark the active step `Blocked (blocked: <failed action & exact error>)`, set `Status: Blocked`, and halt.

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
