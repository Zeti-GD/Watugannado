---
name: watugonnado-verify
description: >-
  Use during the Verify & Prove phase of a Watugonnado workflow (Mandatory: no skip) across
  Antigravity, Claude Code, and Codex to gather falsifiable execution evidence, promote guess claims
  to measured facts, and enforce clean-workspace completion gates.
---

# Watugonnado Verify — Evidence-First Verification Skill

Inspired by `pstack`'s `verify-and-ship` and `create-verification-skill`, `watugonnado-verify` enforces a strict engineering rule:

> **Saying "it is done" or "it compiles" is never proof. A step is only verified when backed by observable, falsifiable `(실측)` / `(measured)` evidence.**

This phase carries **`(Mandatory: no skip)`** across every Watugonnado SpellDeck and cannot be bypassed with `skip:`.

---

## 1. The Verification Hierarchy

Always select the highest-signal verification method applicable to the task, and combine multiple levels when appropriate:

### Level 1 — Automated Behavioral Tests & Reproduction Proofs (Highest Signal)
- **For Bug Fixes**: Run the exact reproduction command or test case that failed before the fix and show that it now passes.
- **For Features & Refactors**: Run the relevant unit, integration, or end-to-end test suite and capture the pass summary.
- **TDD Loop**: Prefer writing or updating an automated test that fails without the change and passes with it.

### Level 2 — Live Runtime / User-Scenario Execution
- When automated test harnesses do not cover the change (e.g., CLI tools, scripts, UI flows, plugins, hooks, configs):
  - Drive the artifact the way a real user or host runtime does (e.g., feed sample stdin payloads to hook scripts, invoke the CLI command, parse config files with the real runtime).
  - Capture the exact command run and the observed stdout/stderr, exit code, or state change.

### Level 3 — Static, Structural & Schema Verification
- Run typecheckers, compilers, linters, JSON/YAML/TOML parsers, or schema validators on every modified file.
- Verify imports, symbol references, file paths, and configuration keys against the actual filesystem and schema specifications.

### Level 4 — Document, Epistemic Label & Artifact Completeness Audit
- Cross-check every requirement from the user's prompt against the generated or modified files.
- Verify that all referenced file paths exist, links are valid, encoding is intact, and no placeholder text (`TODO`, `...`) remains.
- **Epistemic Promotion Check**: Confirm that no verifiable check was left as `(추측)` / `(guess)` or handed to the user when the agent could run it.

---

## 2. Dynamic Verification Routine Construction (When No Tests Exist)

If the target project or task does not have an existing test suite or verification script:

1. **Discover Existing Entry Points**: Inspect manifests (`package.json`, `pyproject.toml`, `Cargo.toml`, `plugin.json`, `hooks.json`, `settings.json`, `config.toml`) to see how the project or plugin loads.
2. **Build a Scenario Verification Checklist**: Define 2–5 concrete, falsifiable checks:
   - **Check 1 — Happy-Path Load / Execution Check**: Does the new code, hook, config, or plugin load and pass normal inputs without error?
   - **Check 2 — Failure / Fail-Fast Contract Check**: Does an intentional failure input trigger the expected immediate stop/block without silent fallback?
   - **Check 3 — Cross-Harness & Regression Check**: Are existing configurations (`CLAUDE.md`, `settings.json`, `config.toml`, existing `AGENTS.md` lines) intact?
   - **Check 4 — Clean Workspace Check**: Were any temporary scripts or unintended files left behind?
3. **Execute & Record**: Run each check using read-only or non-destructive commands (without leaving temporary files behind) and record `(실측)` / `(measured)` outputs.

---

## 3. Clean Workspace Gate

Before marking verification complete:
1. Confirm that **no temporary scripts, scratch files, or debug artifacts** were left in the workspace.
2. If any existing configuration files (`.json`, `.toml`, `.md`) were edited, re-read or parse them to confirm valid syntax and intact pre-existing entries.

---

## 4. Mandatory Proof Report Format

When completing `Verify & Prove`, include a concise **Verification Proof Report** matching the reply language using `(실측)` / `(추론)` (or English `(measured)` / `(inferred)`), never leaving runnable checks as `(추측)` / `(guess)`:

```markdown
### (검증 증거 보고)
- **검증 수준**: Level 2 (훅·CLI 실행) + Level 3 (JSON·문법 검증)
- **실행한 점검 및 증거**:
  1. `<점검 1>`: `<실행 명령 또는 확인 내용>` -> `<관찰 출력 / 통과>` `(실측)`
  2. `<점검 2>`: `<실행 명령 또는 확인 내용>` -> `<관찰 출력 / 통과>` `(실측)`
- **클린 워크스페이스 확인**: `<임시 파일 0건 / 기존 설정 보존 확인>` `(실측)`
- **판정**: `PASS`
```

*(English replies use `(Verification Proof Report)` and `(measured)` / `(inferred)`.)*

### Handling Verification Failure (Action Fail-Fast, Backtracking & Autopilot Self-Repair)
- If **any** verification check on the agent's own deliverable fails:
  - Set the current pass verdict to `FAIL`.
  - Keep `Verify & Prove` uncompleted (`Blocked` or `In progress`).
  - Do not silently ignore or skip the failed check, and never weaken the original acceptance criteria.
  - **In `Step-by-Step` or `Continuous` mode**: Follow the **Two-Tier Guard** (Tier 1 immediate block on unapproved destructive commands, explicit `fail-fast` prompts, and state corruption; Tier 2 per-incident `N=3` self-correction that resets to `0` on success with no cumulative cap) or backtrack in `Step-by-Step` mode to get corrective approval.
  - **In `Autopilot` mode**: Treat a 1st-pass `FAIL` as a self-repair trigger rather than a workflow stop. Record the failed check and the original acceptance criteria, mark the corrective implementation sub-step as `Revised` / `In progress` (or reassign the subagent while carrying over the unresolved incident failure count), fix the defect, and re-run `Verify & Prove` against the exact same acceptance criteria. Under the **Two-Tier Guard**, Tier 1 (unapproved destructive commands blocked pre-execution and halting if repeated `3` times or lacking a safe path, explicit `fail-fast` halting at `1/1`, and actual state corruption) applies immediately, while Tier 2 allows per-incident recovery up to `N=3` (1 initial failure + 2 failed recovery attempts without succeeding, resetting to `0` on success with no cumulative cap); halt as `Blocked` only on reaching `N=3` or triggering one of the 5 Hard-Stop Conditions.
- **Audit vs. Target Verdict Separation**: For read-only audits or reviews whose goal is to detect defects in a target artifact, keep separate verdicts for the audit execution itself (`PASS` when audit checks ran accurately and left the workspace clean) and the target artifact's defect findings.
