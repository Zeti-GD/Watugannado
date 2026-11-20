---
name: watugonnado
description: >-
  Use at the start of any multi-step coding, debugging, refactoring, research, or documentation task
  to enforce pstack-style verbatim SpellDeck Todo lists, 7-status audit trails (including Cancelled and
  Revised), step-by-step confirmation or continuous mode, universal Action Fail-Fast, pstack-style
  epistemic reply rules (measured/inferred/guess), and evidence-first completion across Antigravity,
  Claude Code, and Codex.
---

# Watugonnado — Cross-Harness SpellDeck Router & Persistent Todo Workflow

`watugonnado` combines **`pstack`-style engineering SpellDecks, strict epistemic reporting, and auditable Todo lists** with **Step-by-Step Confirmation** (default), **Continuous Execution** (opt-in), and **Universal Action Fail-Fast**.

Core principle: **"If you want to go fast, go deep first — keep the Todo audit trail visible on every turn, halt immediately when a critical action fails, and label every claim."**

---

## 1. Workflow Lifecycle

### Phase 1: Triage & SpellDeck Selection
1. Perform read-only reconnaissance (reading target files, checking status, searching symbols) to ground your plan in real data rather than assumptions.
2. Match the task to one of the canonical SpellDecks in **Section 2**.
3. Copy the chosen SpellDeck's top-level steps **verbatim** into the Todo list (using either the canonical English titles or their canonical Korean equivalents in **Section 2** matching the reply language) before adding task-specific sub-steps underneath them. Sync with the host's native todo tool (`TodoWrite` in Claude Code, `update_plan` in Codex) when present.

### Phase 2: Mode Selection & Initial Presentation
1. Set the execution mode:
   - **`Step-by-Step` (Default)**: Pause before executing each state-changing step to get explicit user confirmation (read-only reconnaissance may run before asking).
   - **`Continuous` (Opt-In)**: Activated whenever the user says *"연속 진행"*, *"끝까지 해줘"*, *"run continuously"*, *"auto"*, or similar.
2. Render the Status Header and the full Markdown Todo checklist at the very top of your response.
3. If an optional SpellDeck step is unnecessary from the start, **never omit it**; mark it immediately as `Skipped`:
   `- [ ] ~~N. <Step Title> — Skipped (skip: <concrete one-line reason>)~~`
   Steps marked **`(Mandatory: no skip)`** cannot be skipped.

### Phase 3: Execution, Fail-Fast & Status Transitions
- **Single `In progress` Rule**: Only one top-level step (and one active sub-step) may be marked `In progress` at a time.
- **Universal Action Fail-Fast**:
  - When a requested or step-critical action fails (model selection/switching, subagent/workflow delegation, file writes, required commands/tests, or external tool calls), **do not** silently fall back to another model, tool, or inline execution, and **do not** loop on blind retries.
  - Immediately mark the active step `Blocked (blocked: <failed action & exact error>)`, set the Status Header to `Status: Blocked`, halt execution, and report the failure to the user.
- **Cancellation & Revision (`Cancelled` / `Revised`)**:
  - **Cancellation**: If the user withdraws a step or task mid-flight, never delete the step. Mark it `- [ ] ~~N. <Step Title> — Cancelled (cancel: <reason>)~~`, cancel active subagents, leave the workspace clean, and output the snapshot.
  - **Revision**: If scope or approach changes, mark the old step `- [ ] ~~N. <Old Title> — Revised (revised → Na: <old -> new & reason>)~~` and insert `Na` directly underneath.
- **In `Step-by-Step` mode**:
  1. Show the updated Todo checklist at the top of the reply.
  2. Apply **Section 4 (`Writing the Reply`)** to summarize the completed step, explain exact planned actions and impact, and ask for explicit confirmation before the next state-changing step (noting *"연속 진행"* / *"continuous"* is available).
- **In `Continuous` mode**:
  1. Advance through each step sequentially while emitting the updated Todo checklist at each phase transition.
  2. Do not stop until every step is `Completed`, `Skipped`, `Cancelled`, or `Revised`, unless stopped by `Blocked` or an out-of-scope destructive action.

### Phase 4: Verification Gate (`watugonnado-verify`, Mandatory: no skip)
- When reaching `Verify & Prove`, apply [`watugonnado-verify`](../watugonnado-verify/SKILL.md).
- Gather falsifiable execution evidence and output `(검증 증거 보고)` / `(Verification Proof Report)` matching the reply language.
- Only after verification passes may you mark `Verify & Prove` and the final cleanup/report step as `Completed`.

---

## 2. Canonical SpellDecks (Copy Verbatim)

Use the canonical English step titles for English replies and the parenthesized Korean titles for Korean replies (or translate cleanly into other requested reply languages), while keeping the exact 5-step sequence intact.

### SpellDeck A — Feature Implementation (`feature`)
1. `Context & Deep Comprehension` *(컨텍스트 및 코드 심층 파악)*
2. `Design & Impact Plan` *(설계 및 영향 범위 계획)*
3. `Implementation` *(구현)*
4. `Verify & Prove` *(검증 및 증거 확인 — Mandatory: no skip)*
5. `Clean Up & Final Review` *(워크스페이스 정리 및 최종 보고 — Mandatory: no skip)*

### SpellDeck B — Bug Fix (`bugfix`)
1. `Reproduce & Isolate Root Cause` *(문제 재현 및 근본 원인 격리)*
2. `Minimal Fix & Regression Plan` *(최소 수정 및 회귀 방지 계획)*
3. `Apply Fix & Regression Guard` *(수정 적용 및 회귀 방지 장치 추가)*
4. `Verify & Prove` *(검증 및 증거 확인 — Mandatory: no skip)*
5. `Clean Up & Final Review` *(워크스페이스 정리 및 최종 보고 — Mandatory: no skip)*

### SpellDeck C — Refactoring (`refactor`)
1. `Baseline Behavior & Invariants` *(기존 동작 기준선 및 불변 조건 확인)*
2. `Incremental Refactor Blueprint` *(점진적 리팩토링 설계)*
3. `Structural Transformation` *(구조 변환 수행)*
4. `Verify & Prove` *(동작 동치성 검증 및 증거 확인 — Mandatory: no skip)*
5. `Clean Up & Final Review` *(워크스페이스 정리 및 최종 보고 — Mandatory: no skip)*

### SpellDeck D — Investigation, Research & Documentation (`investigate`)
1. `Scope & Source Inventory` *(조사 범위 및 소스 목록 확인)*
2. `Deep Evidence Collection` *(근거 데이터 및 세부 맥락 수집)*
3. `Structure & Draft Synthesis` *(구조 설계 및 본문 작성)*
4. `Verify & Prove` *(사실 관계·누락·링크 검증 — Mandatory: no skip)*
5. `Clean Up & Final Delivery` *(최종 산출물 점검 및 전달 — Mandatory: no skip)*

### SpellDeck E — Custom / Multi-Phase Orchestration (`custom`)
1. `Frame Goal & Definition of Done` *(목표 및 완료 조건 정의)*
2. `Design Workflow & Phase Breakdown` *(세부 단계 및 워크플로 설계)*
3. `Execute Phases Sequentially` *(단계별 순차 실행)*
4. `Verify & Prove` *(검증 및 증거 확인 — Mandatory: no skip)*
5. `Clean Up & Audit Trail` *(정리 및 감사 기록 완료 — Mandatory: no skip)*

---

## 3. Canonical Todo Display Template (7 Statuses)

Always place this block at the top of your reply while work is active:

```markdown
> **(Watugonnado)** `Mode: Step-by-Step` · `Step: 3/5` · `Status: Awaiting Approval`

- [x] ~~1. 컨텍스트 및 코드 심층 파악 — 완료~~
- [x] ~~2. 설계 및 영향 범위 계획 — 완료~~
  - [ ] ~~2a. 초기 설계안 — 변경됨 (revised → 2b: 요구사항 변경으로 재설계)~~
  - [x] ~~2b. 개정 설계안 — 완료~~
- [ ] **3. 구현 — 진행 중**
  - [ ] ~~3a. 선택적 보조 스크립트 — 건너뜀 (skip: 기존 런타임으로 대체)~~
  - [ ] ~~3b. 임시 마이그레이션 — 취소됨 (cancel: 사용자 요청으로 철회)~~
  - [ ] **3c. 핵심 모듈 구현 — 진행 중**
- [ ] 4. 검증 및 증거 확인 (Mandatory: no skip) — 대기
- [ ] 5. 워크스페이스 정리 및 최종 보고 (Mandatory: no skip) — 대기
```

---

## 4. Writing the Reply (All Turns: Intermediate Approvals, Updates & Final Report)

Apply these rules to **every** conversational turn (both intermediate approval prompts/status updates and the final report):

1. **Lead with what changes for the user**: State the user-facing impact, blocker, or decision required in the opening sentence.
2. **Short declarative sentences**: Write crisp declarative prose. Do not use long dashes (`—`) or colons (`:`) as prose connectors (exemptions: the top Watugonnado header/checklist syntax, code blocks, file paths, and URLs).
3. **Give every claim its evidence or a label**: Tag every factual assertion, root-cause diagnosis, impact estimate, and verification claim in parentheses matching the reply language: Korean `(실측)`, `(추론)`, `(추측)` or English `(measured)`, `(inferred)`, `(guess)`. Never use square brackets `[]` for these labels.
   - `(실측)` / `(measured)`: Directly verified via command output, test run, file read, or tool return.
   - `(추론)` / `(inferred)`: Derived logically from verified facts or inspected source code.
   - `(추측)` / `(guess)`: Unverified hypothesis. Never leave a checkable item as `(추측)` / `(guess)`; run the check first.
4. **Never hand the human a check you could run**: Execute every check available in your environment yourself before asking for approval or declaring completion.

---

## 5. Cross-Harness Tool Mapping & Backtracking

| Capability | Antigravity | Claude Code | Codex |
| :--- | :--- | :--- | :--- |
| Native Todo sync | Markdown checklist | `TodoWrite` + Markdown | `update_plan` + Markdown |
| Single delegation | `invoke_subagent` | `Agent` | Subagent / single run |
| Parallel fan-out | `run_workflow` (avoid `swarm` unless requested) | Parallel `Agent` calls | Parallel runs / worktrees |
| User confirmation | Plain text or `ask_question` | `AskUserQuestion` or plain text | Plain text prompt |
| Hard fail-fast hook | `hooks.json` (`PreToolUse` `deny`, `PostToolUse` + `Pre/PostInvocation` `terminate`) | `hooks/hooks.json` (`PostToolUseFailure` / `PostToolUse` `continue: false`, `PreToolUse` exit `2`) | `hooks/hooks.json` (`PostToolUse` `continue: false`, `PreToolUse` exit `2`) |

### Backtracking & Safe Pause Protocol
1. **Backtracking on Failure**: If an error or broken assumption surfaces, do not push forward. Record the failure context, revise the affected step (`Revised`) or reopen the planning/implementation step (`In progress`), and get approval (in `Step-by-Step` mode) before proceeding.
2. **Safe Pause (`wip` Boundary)**: On mid-task stop/pause, cancel active child agents, leave the repository clean, mark cancelled items as `Cancelled`, and output the exact Todo snapshot for cold-start resumption.
