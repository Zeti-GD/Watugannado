---
name: watugonnado
description: >-
  Use at the start of any multi-step coding, debugging, refactoring, research, or documentation task
  to enforce pstack-style verbatim SpellDeck Todo lists, 7-status audit trails (including Cancelled and
  Revised), step-by-step confirmation, continuous mode, or agent-to-agent autopilot mode with 5 hard-stop
  gates, universal Action Fail-Fast, pstack-style epistemic reply rules (measured/inferred/guess), and
  evidence-first completion across Antigravity, Claude Code, and Codex.
---

# Watugonnado — Cross-Harness SpellDeck Router & Persistent Todo Workflow

`watugonnado` combines **`pstack`-style engineering SpellDecks, strict epistemic reporting, and auditable Todo lists** with **Step-by-Step Confirmation** (default), **Continuous Execution** (opt-in), **Agent-to-Agent Autopilot** (self-healing with 5 hard-stop gates), and **Universal Action Fail-Fast**.

Core principle: **"If you want to go fast, go deep first — keep the Todo audit trail visible on every turn, halt immediately when a critical action fails (or self-heal within Autopilot circuit-breaker bounds), and label every claim."**

---

## 1. Workflow Lifecycle

### Phase 1: Triage & SpellDeck Selection
1. Perform read-only reconnaissance (reading target files, checking status, searching symbols) to ground your plan in real data rather than assumptions.
2. Match the task to one of the canonical SpellDecks in **Section 2**.
3. Copy the chosen SpellDeck's top-level steps **verbatim** into the Todo list (using either the canonical English titles or their canonical Korean equivalents in **Section 2** matching the reply language) before adding task-specific sub-steps underneath them. Sync with the host's native todo tool (`TodoWrite` in Claude Code, `update_plan` in Codex) when present.

### Phase 2: Mode Selection & Initial Presentation
1. Use the session mode injected by the hook. For a missing context use the previous verified mode for this session or Step-by-Step.
2. Human sessions retain their mode during peer assignments, reports, collaboration, tool events and resume. A direct standalone mode request (e.g. `Continuous`, `run continuously`, `Step-by-Step`) is required to switch between the two human modes. An ordinary request to continue applies to the task.
3. Verified first assignments in fresh AI worker sessions, including a terminal emptied with `/clear`, select Autopilot. For authorized Herdr handoffs use `node <plugin-root>/hooks/handoff.mjs assign <terminal address or name> --file <task file>` and read the verdict it prints, or `report` to return results. On `not-first-message`, clear the worker and send again. Outside Herdr, start a new process with a `handoff.mjs token` receipt. A direct human `Step-by-Step` or `fail-fast` tightens an Autopilot session. Use a fresh worker for an Autopilot task.
4. Render the mode and complete checklist. In Step-by-Step obtain explicit authorization for state-changing work and honor the authorization already given. In Continuous carry out the requested sequence. In Autopilot keep independent work moving.

### Phase 3: Execution and recovery

- Use one active step. Keep Completed, Skipped, Revised, Cancelled, In progress, Pending and Blocked items visible. Mark a replacement directly below the revised item. Preserve reasons and release conditions.
- Treat an absent optional directory as expected. Use a conditional existence check before listing it. Investigate actual errors; check postconditions before retrying uncertain writes.
- Track failures against the operation that failed. A related success resolves its incident. At three failures pause that operation. Human modes halt the sequence; Autopilot reports and continues independent work. A worker stops at nine failures without a recovery: a success of the failed operation or ten successes in a row. Reading a missing file is not counted. Preserve incident evidence on reassignment.
- Apply strict stopping only on a direct standalone instruction such as `fail-fast`. Use `disable fail-fast` to release strict policy and `resume workflow` to release a recoverable block. Reports and ordinary new turns preserve these decisions.
- Respect cancellation, authorization and security boundaries. Stop affected writes on actual shared state corruption. Escalate an indispensable user decision, unavailable mandatory input, or an unresolved worker with no independent work. Keep denied operations, reports and their delivery status auditable.
- Verify repaired work against the original acceptance criteria.

### Phase 4: Verification Gate (`watugonnado-verify`, Mandatory: no skip)
- When reaching `Verify & Prove`, apply [`watugonnado-verify`](../watugonnado-verify/SKILL.md).
- Gather falsifiable execution evidence and output `(Verification Proof Report)` matching the reply language.
- In `Autopilot` mode, treat a 1st-pass `FAIL` as a trigger to record the failed check and original acceptance criteria, repair the defect, and re-run `Verify & Prove` against the same criteria (subject to the per-incident `N=3` circuit breaker).
- Only after verification passes (`PASS`) may you mark `Verify & Prove` and the final cleanup/report step as `Completed`.

---

## 2. Canonical SpellDecks (Copy Verbatim)

Use the following canonical titles, translated consistently into the reply language when appropriate. Keep the exact five-step sequence. The final two steps are mandatory in every playbook.

### SpellDeck A — Feature Implementation (`feature`)
1. `Context & Deep Comprehension`
2. `Design & Impact Plan`
3. `Implementation`
4. `Verify & Prove`
5. `Clean Up & Final Review`

### SpellDeck B — Bug Fix (`bugfix`)
1. `Reproduce & Isolate Root Cause`
2. `Minimal Fix & Regression Plan`
3. `Apply Fix & Regression Guard`
4. `Verify & Prove`
5. `Clean Up & Final Review`

### SpellDeck C — Refactoring (`refactor`)
1. `Baseline Behavior & Invariants`
2. `Incremental Refactor Blueprint`
3. `Structural Transformation`
4. `Verify & Prove`
5. `Clean Up & Final Review`

### SpellDeck D — Investigation, Research & Documentation (`investigate`)
1. `Scope & Source Inventory`
2. `Deep Evidence Collection`
3. `Structure & Draft Synthesis`
4. `Verify & Prove`
5. `Clean Up & Final Delivery`

### SpellDeck E — Custom / Multi-Phase Orchestration (`custom`)
1. `Frame Goal & Definition of Done`
2. `Design Workflow & Phase Breakdown`
3. `Execute Phases Sequentially`
4. `Verify & Prove`
5. `Clean Up & Audit Trail`

---

## 3. Canonical Todo Display Template (7 Statuses)

Always place this block at the top of your reply while work is active:

```markdown
> **(Watugonnado)** `Mode: Step-by-Step` · `Step: 3/5` · `Status: Awaiting Approval`

- [x] ~~1. Context & Deep Comprehension — Completed~~
- [x] ~~2. Design & Impact Plan — Completed~~
- [ ] **3. Implementation — In progress**
- [ ] 4. Verify & Prove (Mandatory: no skip) — Pending
- [ ] 5. Clean Up & Final Review (Mandatory: no skip) — Pending
```

---

## 4. Writing the Reply (All Turns: Intermediate Approvals, Updates & Final Report)

Apply these rules to **every** conversational turn (both intermediate approval prompts/status updates and the final report):

1. **Lead with what changes for the user**: State the user-facing impact, blocker, or decision required in the opening sentence.
2. **Short declarative sentences**: Write crisp declarative prose. Do not use long dashes (`—`) or colons (`:`) as prose connectors (exemptions: the top Watugonnado header/checklist syntax, code blocks, file paths, and URLs).
3. **Give every claim its evidence or a label**: Tag every factual assertion, root-cause diagnosis, impact estimate, and verification claim in parentheses matching the reply language: localized equivalents of `(measured)`, `(inferred)`, `(guess)`. Never use square brackets `[]` for these labels.
   - `(measured)`: Directly verified via command output, test run, file read, or tool return.
   - `(inferred)`: Derived logically from verified facts or inspected source code.
   - `(guess)`: Unverified hypothesis. Never leave a checkable item as `(guess)`; run the check first.
4. **Never hand the human a check you could run**: Execute every check available in your environment yourself before asking for approval or declaring completion.

---

## 5. Cross-Harness Tool Mapping & Backtracking

| Capability | Antigravity | Claude Code | Codex |
| :--- | :--- | :--- | :--- |
| Native Todo sync | Markdown checklist | `TodoWrite` + Markdown | `update_plan` + Markdown |
| Single delegation | `invoke_subagent` | `Agent` | Subagent / single run |
| Parallel fan-out | `run_workflow` (avoid `swarm` unless requested) | Parallel `Agent` calls | Parallel runs / worktrees |
| User confirmation | Plain text prompt; the user types the answer | Plain text prompt; the user types the answer (never `AskUserQuestion`) | Plain text prompt; the user types the answer |
| Hard fail-fast hook | `hooks.json` (`PreToolUse` `deny`, `PostToolUse` + `Pre/PostInvocation` `terminate`) | `hooks/hooks.json` (`PostToolUseFailure` / `PostToolUse` `continue: false`, `PreToolUse` exit `2`) | `hooks/hooks.json` (`PostToolUse` `continue: false`, `PreToolUse` exit `2`) |

### Backtracking & Safe Pause Protocol
1. **Backtracking on Failure**: If an error or broken assumption surfaces, do not push forward blindly. Record the failure context, revise the affected step (`Revised`) or reopen the planning/implementation step (`In progress`), and either get approval (in `Step-by-Step` mode), pause (in `Continuous` mode), or execute bounded self-repair within the per-incident `N=3` circuit breaker (in `Autopilot` mode).
2. **Safe Pause (`wip` Boundary)**: On mid-task stop/pause, cancel active child agents, leave the repository clean, mark cancelled items as `Cancelled`, and output the exact Todo snapshot for cold-start resumption.
