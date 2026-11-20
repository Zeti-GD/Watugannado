[English](README.md) | [한국어](README.ko.md) | [中文](README.zh.md) | [日本語](README.ja.md) | [Español](README.es.md)

# Watugonnado

**Antigravity, Claude Code, Codex 환경을 위한 크로스 하네스 엔지니어링 워크플로, 영구 Todo 감사 추적, Fail-Fast 가드 및 증거 우선 검증 플러그인**

> *"빠르게 가고 싶다면 먼저 깊이 들어가라 — 매 턴마다 Todo 감사 추적을 유지하고, 파괴적 명령과 치명적 실패는 즉시 차단하며, 모든 주장에 근거 라벨을 붙여라."*

`pstack` 스타일의 엔지니어링 규율에서 영감을 받은 **Watugonnado** (`v1.0.0`)는 여러 AI 코딩 에이전트 환경에서 표준화된 스펠덱(SpellDeck), 투명한 진행 상태 추적, 런타임 Fail-Fast 훅, 그리고 반증 가능한 검증 게이트를 강제합니다.

---

## 목차

- [왜 Watugonnado인가?](#왜-watugonnado인가)
- [핵심 기능](#핵심-기능)
- [5가지 표준 스펠덱(SpellDeck)](#5가지-표준-스펠덱spelldeck)
- [7가지 상태 기반 불변 감사 추적](#7가지-상태-기반-불변-감사-추적)
- [실행 모드: 단계별 승인(Step-by-Step) vs 연속 진행(Continuous) vs 자동 주행(Autopilot)](#실행-모드-단계별-승인step-by-step-vs-연속-진행continuous-vs-자동-주행autopilot)
- [범용 즉시 중단(Universal Action Fail-Fast) 및 가드 훅](#범용-즉시-중단universal-action-fail-fast-및-가드-훅)
- [증거 우선 검증 (`watugonnado-verify`)](#증거-우선-검증-watugonnado-verify)
- [인식론적 응답 작성 규칙](#인식론적-응답-작성-규칙)
- [크로스 하네스 구조 및 파일 구성](#크로스-하네스-구조-및-파일-구성)

---

## 왜 Watugonnado인가?

AI 코딩 에이전트는 종종 계획 단계를 건너뛰거나, 실패했거나 번거로운 단계를 조용히 삭제하고, 실패하는 도구를 무작정 재시도하며, 실제 확인 없이 작업이 완료되었다고 보고합니다. Watugonnado는 **행동 규칙·스킬**과 **결정론적 훅(Hook) 강제**를 결합해 이러한 문제를 해결합니다.

1. **구조 누락 방지**: 모든 다단계 작업은 먼저 5가지 표준 스펠덱(SpellDeck) 중 하나에 매칭한 뒤, 최상위 단계를 원문 그대로 Todo 체크리스트에 복사하여 시작합니다.
2. **은폐 없는 감사 추적**: 작업 도중 단계를 임의로 삭제하거나 생략하지 않으며, 모든 항목을 7가지 공식 상태 중 하나로 기록해 유지합니다.
3. **임의 우회·루프 차단**: 런타임 가드 훅(`watugonnado-guard.mjs`)이 미승인 파괴적 명령과 명시적 `fail-fast`·상태 손상을 즉시 차단하고, 일반 도구 실패(`edit_file` 불일치 등)는 회당 `N=3`회(1~2회 자가 교정 허용, 3회째 중단, 성공 시 `0` 초기화) 서킷 브레이커로 루프를 막습니다.
4. **근거 없는 완료 선언 금지**: 모든 스펠덱의 마지막 두 단계(`검증 및 증거 확인`과 `워크스페이스 정리 및 최종 보고`, `최종 산출물 점검 및 전달`, 또는 `정리 및 감사 기록 완료`)는 `(Mandatory: no skip)`으로 지정되어 있으며 실제 실행 증거 없이는 완료 처리할 수 없습니다.

---

## 핵심 기능

| 기능 | 설명 |
| :--- | :--- |
| **스펠덱 라우터 (`watugonnado`)** | 기능 구현, 버그 수정, 리팩토링, 조사·문서화, 커스텀 오케스트레이션 작업을 표준 5단계 스펠덱으로 연결합니다. |
| **영구 Todo 체크리스트 출력** | 작업이 진행 중일 때 매 응답 최상단에 상태 헤더와 전체 Markdown 체크리스트를 출력하며 호스트 도구(`TodoWrite`, `update_plan`)와 동기화합니다. |
| **7가지 상태 감사 추적** | `완료`, `건너뜀`, `취소됨`, `변경됨`, `진행 중`, `대기`, `차단됨` 상태로 작업 이력을 보존합니다. |
| **삼중 실행 모드** | 기본 `Step-by-Step` 모드(상태 변경 단계마다 사용자 승인 대기), 단일 `Continuous` 모드, 에이전트 간 협업용 `Autopilot`(자동 주행) 모드를 제공합니다. |
| **런타임 2계층 가드 & 회당 `N=3` 서킷 브레이커** | Node.js 스크립트(`hooks/watugonnado-guard.mjs`)가 미승인 파괴적 명령·명시적 `fail-fast` 지시·상태 손상은 즉시 차단하고, 일반 도구 실패(`edit_file` 불일치 등)는 모든 모드에서 누적 상한 없이 회당 `N=3`회(1~2회 자가 교정 허용, 3회째 실패 시 중단, 성공 시 초기화) 서킷 브레이커를 적용합니다. |
| **증거 우선 검증 (`watugonnado-verify`)** | 4단계 검증 계층, 클린 워크스페이스 점검, 그리고 필수 `(검증 증거 보고)` 출력을 강제합니다. |
| **인식론적 규율** | 모든 사실·진단·예측·결과 주장에 `(실측)`, `(추론)`, `(추측)` 라벨을 부여하고, 에이전트가 직접 실행할 수 있는 검증을 사용자에게 넘기지 않습니다. |

---

## 5가지 표준 스펠덱(SpellDeck)

파일을 수정하거나 상태를 변경하는 명령을 실행하기 전에, 에이전트는 먼저 읽기 전용 정찰을 수행한 뒤 작업 성격에 맞는 스펠덱을 선택하여 최상위 단계를 원문 그대로 Todo 리스트에 등록합니다.

### 스펠덱 A — 기능 구현 (`feature`)
1. `컨텍스트 및 코드 심층 파악` (`Context & Deep Comprehension`)
2. `설계 및 영향 범위 계획` (`Design & Impact Plan`)
3. `구현` (`Implementation`)
4. `검증 및 증거 확인` (`Verify & Prove` — *Mandatory: no skip*)
5. `워크스페이스 정리 및 최종 보고` (`Clean Up & Final Review` — *Mandatory: no skip*)

### 스펠덱 B — 버그 수정 (`bugfix`)
1. `문제 재현 및 근본 원인 격리` (`Reproduce & Isolate Root Cause`)
2. `최소 수정 및 회귀 방지 계획` (`Minimal Fix & Regression Plan`)
3. `수정 적용 및 회귀 방지 장치 추가` (`Apply Fix & Regression Guard`)
4. `검증 및 증거 확인` (`Verify & Prove` — *Mandatory: no skip*)
5. `워크스페이스 정리 및 최종 보고` (`Clean Up & Final Review` — *Mandatory: no skip*)

### 스펠덱 C — 리팩토링 (`refactor`)
1. `기존 동작 기준선 및 불변 조건 확인` (`Baseline Behavior & Invariants`)
2. `점진적 리팩토링 설계` (`Incremental Refactor Blueprint`)
3. `구조 변환 수행` (`Structural Transformation`)
4. `동작 동치성 검증 및 증거 확인` (`Verify & Prove` — *Mandatory: no skip*)
5. `워크스페이스 정리 및 최종 보고` (`Clean Up & Final Review` — *Mandatory: no skip*)

### 스펠덱 D — 조사·리서치·문서화 (`investigate`)
1. `조사 범위 및 소스 목록 확인` (`Scope & Source Inventory`)
2. `근거 데이터 및 세부 맥락 수집` (`Deep Evidence Collection`)
3. `구조 설계 및 본문 작성` (`Structure & Draft Synthesis`)
4. `사실 관계·누락·링크 검증` (`Verify & Prove` — *Mandatory: no skip*)
5. `최종 산출물 점검 및 전달` (`Clean Up & Final Delivery` — *Mandatory: no skip*)

### 스펠덱 E — 커스텀 다단계 오케스트레이션 (`custom`)
1. `목표 및 완료 조건 정의` (`Frame Goal & Definition of Done`)
2. `세부 단계 및 워크플로 설계` (`Design Workflow & Phase Breakdown`)
3. `단계별 순차 실행` (`Execute Phases Sequentially`)
4. `검증 및 증거 확인` (`Verify & Prove` — *Mandatory: no skip*)
5. `정리 및 감사 기록 완료` (`Clean Up & Audit Trail` — *Mandatory: no skip*)

---

## 7가지 상태 기반 불변 감사 추적

한번 등록된 스펠덱 단계나 하위 단계는 절대 조용히 삭제하지 않습니다. 동시에 `진행 중` 상태를 가질 수 있는 최상위 단계(및 그 하위 단계)는 최대 **1개**로 제한됩니다.

| 상태 | 표기 형식 | 사용 시점 |
| :--- | :--- | :--- |
| **완료 (`Completed`)** | `- [x] ~~1. 단계명 — 완료~~` | 실행과 검증이 모두 끝난 상태 |
| **건너뜀 (`Skipped`)** | `- [ ] ~~2. 단계명 — 건너뜀 (skip: 사유)~~` | 처음부터 불필요한 선택 단계 (`Mandatory: no skip` 단계는 불가) |
| **취소됨 (`Cancelled`)** | `- [ ] ~~3. 단계명 — 취소됨 (cancel: 사유)~~` | 진행 중이거나 예정된 단계가 철회·중단된 상태 |
| **변경됨 (`Revised`)** | `- [ ] ~~4. 기존 단계명 — 변경됨 (revised → 4a: 내용 및 사유)~~` | 범위나 전략이 바뀐 경우, 바로 아래에 대체 단계 `4a` 추가 |
| **진행 중 (`In progress`)** | `- [ ] **5. 단계명 — 진행 중**` | 현재 실행 중인 단일 단계 |
| **대기 (`Pending`)** | `- [ ] 6. 단계명 — 대기` | 이후 실행 예정인 단계 |
| **차단됨 (`Blocked`)** | `- [ ] 7. 단계명 — 차단됨 (blocked: 실패 행동·원인 및 해제 조건)~~` | 핵심 실패 또는 선행 조건 미충족으로 중단된 상태 |

새로운 근거나 범위 변경으로 `건너뜀`·`취소됨` 단계가 다시 필요해지면 취소선과 태그를 제거하고 `대기` 또는 `진행 중` 상태로 복구합니다.

### 상태 헤더 예시

```markdown
> **(Watugonnado)** `Mode: Step-by-Step` · `Step: 3/5` · `Status: Awaiting Approval`
```

---

## 실행 모드: 단계별 승인(Step-by-Step) vs 연속 진행(Continuous) vs 자동 주행(Autopilot)

- **`Step-by-Step` (기본 모드)**:
  1. 먼저 읽기 전용 도구로 코드와 상태를 정찰합니다.
  2. 현재 단계를 `진행 중`으로 표시한 전체 Todo 체크리스트를 제시합니다.
  3. 수행할 구체적 행동과 예상 영향을 설명한 뒤, 상태를 변경하는 각 단계 전에 사용자의 명시적 승인을 기다립니다.
- **`Continuous` (선택 모드)**:
  - 사용자가 *"연속 진행"*, *"끝까지 해줘"*, *"run continuously"*, *"auto"* 등을 요청하면 활성화됩니다.
  - 헤더를 `Mode: Continuous`로 전환하고 각 단계 전환마다 갱신된 체크리스트를 출력하면서 순차 실행합니다.
  - `차단됨(Blocked)` 상태, 역추적(Backtracking) 필요 상황, 또는 범위를 벗어난 파괴적 작업이 발생했을 때만 멈춥니다.
- **`Autopilot` (에이전트 간 자동 주행 모드)**:
  - 에이전트끼리 협업(서브에이전트 위임, 멀티 에이전트 워크플로, 스웜, 피어 터미널)하거나 사용자가 *"자동 주행"*, *"오토파일럿"*, *"autopilot"*, *"에이전트끼리"* 등을 요청하면 활성화됩니다.
  - **자율 복구(멈추지 않음)**: 복구 가능한 도구·빌드·테스트 실패, 전제 오류로 인한 백트래킹(`Revised`), 단일 서브에이전트 실패, 검증(`Verify & Prove`) 1차 `FAIL`에서는 멈추지 않고 자가 수정(Self-Heal) 및 재할당 후 원래 합격 기준으로 재검증합니다.
  - **개별 동작 차단과 전체 중단 분리**: 미승인 위험 동작 하나만 실행 전에 막고 승인된 안전한 우회 경로가 있으면 계속 진행하며, 사용자의 직접 중단·취소 지시는 모든 규칙보다 우선합니다.
  - **5대 하드 스톱 사유** (이 조건과 사용자 직접 취소 외에는 멈추지 않음):
    1. **범위 밖·미승인 파괴적 작업**: 지정 폴더 외부 수정·삭제 또는 내부라도 사용자 작업을 지우는 파괴적 변경(`git reset --hard`, `git push --force` 등)에 안전한 대체 경로가 없을 때(외부 변경 타임아웃 시 반영 여부 먼저 확인).
    2. **보안·자격증명·권한 경계**: 시크릿 노출 및 인증·샌드박스 우회는 첫 시도 전 즉시 차단하고, 권한 부족은 승인된 대체 인증 수단으로 해결 불가해 사람의 승인만 남았을 때 멈춥니다(시크릿 원문 요청·기록 금지).
    3. **무한 루프·교착 서킷 브레이커 (회당 `N=3`)**: 동일 필수 단계·행동에서 성공하지 못한 채 회당 `N=3`회(초기 실패 1회 + 복구 실패 2회) 실패가 반복된 경우(성공 시 카운트 `0`으로 초기화되며 누적 상한 없음, 미해결 카운트는 하위 에이전트 재할당·`Revised` 시에도 승계), 또는 취소·재배정으로 풀 수 없는 순환 대기가 확인된 경우 멈춥니다.
    4. **핵심 목표 모순·필수 원본 부재**: 대체 불가능한 필수 원본이 범위 내에 없거나 요구사항 충돌로 합격 기준이 뒤집혀 사용자의 결정을 대신해야 할 때 멈춥니다.
    5. **감사 추적·세션 상태 손상**: 일시적 락 경합(대기 후 재확인)과 달리 최신 상태·쓰기 소유권·중단 마커 유효성을 확인할 수 없는 실제 손상(`stateCorrupted` 등) 시 모든 에이전트의 변경을 멈춥니다.

---

## 2계층 가드(Two-Tier Guard) 및 회당 `N=3` 서킷 브레이커

Watugonnado는 규칙 문서([`rules/AGENTS.md`](./rules/AGENTS.md))와 런타임 훅 스크립트([`hooks/watugonnado-guard.mjs`](./hooks/watugonnado-guard.mjs)) 양쪽에서 **임의 폴백 금지**와 **회당 `N=3` 자가 교정 상한(누적 상한 없음)** 원칙을 강제합니다.

### `watugonnado-guard.mjs` 동작 방식

1. **크로스 하네스 자동 판별**: CLI 인자(`--host=...`), JSON 페이로드 구조, 환경 변수(`CLAUDECODE`, `CODEX_HOME` 등)를 통해 `antigravity`, `claude`, `codex` 호스트를 자동 식별합니다.
2. **Tier 1 즉시 차단 (0회 유예)**:
   - **미승인 파괴적 명령 사전 차단**: `PreToolUse`에서 `git reset --hard`, `git push --force`/`-f`/`--force-with-lease`, `git clean -f`, `git checkout -- .`, `git restore .`, `git branch -D`, `rm -rf`, `Remove-Item -Recurse`, `Format-Volume`, `mkfs`, `dd if=` 등을 실행 전에 즉시 거부하고 3회 반복 시 턴 전체를 중단합니다.
   - **명시적 `fail-fast` 지시 및 상태 손상**: 사용자가 `"실패 시 중단"`, `"fail-fast"`, `"stop on fail"`을 명시(부정 표현 제외)하면 첫 실패(`1/1`)에 즉시 중단하며, 세션 상태 손상·락 소유권 상실 시에도 Fail-Closed로 즉시 차단합니다.
3. **Tier 2 회당 `N=3` 자가 교정 허용 (누적 상한 없음)**:
   - `edit_file` 타겟 불일치, 경로 오타, 셸 문법 오타, 테스트·빌드 1차 실패 등 일반 도구 오류는 모든 모드에서 1~2회 자가 교정을 허용해 병렬 호출 연쇄 중단을 막고, 같은 회차에서 성공하지 못한 채 `3/3`회 실패할 때만 서킷 브레이커로 중단합니다.
   - 해당 도구나 셸 명령이 성공하면 회당 카운터가 `0`으로 초기화되며, 하위 에이전트 재위임 시 `inheritedFailureCount` / `inherited_failure_count` 페이로드나 `WATUGONNADO_INITIAL_FAILURES` 환경 변수로 미해결 카운트를 승계할 수 있습니다.
4. **무해한 탐색 명령 예외 및 강제 실행 차단**:
   - 체이닝되지 않은 단일 셸 탐색 명령(`grep`, `rg`, `findstr`, `select-string`, `test-path`, `where`, `which`, `test -e/-f/-d`, `git diff --quiet`)의 종료 코드 `1`은 엄격한 `fail-fast` 요청이 없는 한 실패 횟수에 합산하지 않습니다.
   - 중단 조건 도달 시 `.abort.json`을 원자적으로 기록해 **Antigravity**(`PreToolUse` `deny`, `Pre/PostInvocation` `terminate`)와 **Claude Code·Codex**(`PostToolUse`/`PostToolUseFailure` `continue: false`, 후속 `PreToolUse` 종료 코드 `2`)를 차단하고, 새 사용자 프롬프트 입력 시 자동 초기화합니다.

---

## 증거 우선 검증 (`watugonnado-verify`)

[`skills/watugonnado-verify/SKILL.md`](./skills/watugonnado-verify/SKILL.md)는 모든 스펠덱의 필수 관문인 `검증 및 증거 확인` 단계를 담당합니다.

### 4단계 검증 계층

1. **Level 1 — 자동화 동작 테스트 및 재현 증명**: 수정 전 실패하고 수정 후 통과하는 재현 명령, 단위·통합·E2E 테스트 실행 결과 확보
2. **Level 2 — 실제 런타임 / 사용자 시나리오 실행**: CLI, 훅, 설정 파일에 실제 입력을 넣어 stdout, stderr, 종료 코드, 상태 변화를 직접 확인
3. **Level 3 — 정적·구조·스키마 검증**: 타입 체커, 컴파일러, 린터, JSON/YAML/TOML 파서 및 파일 경로·심볼 참조 정합성 확인
4. **Level 4 — 문서·인식론 라벨·산출물 완전성 감사**: 사용자 요구사항 누락 여부, 링크·인코딩 정상 여부, 임시 플레이스홀더(`TODO`, `...`) 부재 확인, 확인 가능한 `(추측)` 항목을 `(실측)`으로 승격

기존 테스트 스위트가 없는 경우에도 `2~5`개의 동적 점검(예: **정상 경로 로드**, **실패/Fail-Fast 계약**, **크로스 하네스 및 회귀 점검**, **클린 워크스페이스 점검**)을 구성해 실행하며, 임시 스크립트나 디버그 파일이 남지 않았는지 확인한 뒤 `PASS` 또는 `FAIL` 판정이 담긴 `(검증 증거 보고)`를 출력해야 합니다.

---

## 인식론적 응답 작성 규칙

진행 중 승인 요청부터 최종 완료 보고까지 모든 대화 응답에는 다음 4가지 규칙이 적용됩니다.

1. **사용자 영향부터 먼저 제시**: 에이전트 작업 서술보다 사용자에게 필요한 결정, 동작 변화, 영향 범위를 첫 문장에 배치합니다.
2. **짧은 평서문 유지**: 상단 Watugonnado 헤더·체크리스트, 코드 블록, 파일 경로, URL을 제외한 본문 문장에서는 긴 줄표(`—`)나 연결용 콜론(`:`)을 쓰지 않습니다.
3. **모든 주장에 근거 라벨 표기**: 사실 확인, 원인 진단, 영향 예측, 검증 결과마다 `(실측)`, `(추론)`, `(추측)` 라벨을 괄호로 표기합니다.
4. **직접 확인할 수 있는 점검을 사용자에게 넘기지 않기**: 실행 가능한 확인은 모두 직접 수행해 `(추측)`을 `(실측)`으로 바꾼 뒤 보고합니다.

---

## 크로스 하네스 구조 및 파일 구성

| 호스트 하네스 | 매니페스트 / 규칙 | 네이티브 Todo 동기화 | Fail-Fast 훅 이벤트 |
| :--- | :--- | :--- | :--- |
| **Antigravity** | [`plugin.json`](./plugin.json), [`hooks.json`](./hooks.json), [`rules/AGENTS.md`](./rules/AGENTS.md) | Markdown 체크리스트 | `PreInvocation`, `PreToolUse`, `PostToolUse`, `PostInvocation` |
| **Claude Code** | [`.claude-plugin/plugin.json`](./.claude-plugin/plugin.json), [`hooks/hooks.json`](./hooks/hooks.json) | `TodoWrite` + Markdown | `UserPromptSubmit`, `PreToolUse`, `PostToolUse`, `PostToolUseFailure` |
| **Codex** | [`.codex-plugin/plugin.json`](./.codex-plugin/plugin.json), [`hooks/hooks.json`](./hooks/hooks.json) | `update_plan` + Markdown | `UserPromptSubmit`, `PreToolUse`, `PostToolUse` (`PostToolUseFailure`는 Claude 전용) |

### 저장소 파일 구조

```text
Watugonnado/
├── .claude-plugin/
│   └── plugin.json                 # Claude Code 플러그인 매니페스트 (v1.0.0)
├── .codex-plugin/
│   └── plugin.json                 # Codex 플러그인 매니페스트 및 UI 메타데이터
├── hooks/
│   ├── hooks.json                  # Claude Code · Codex 훅 설정
│   └── watugonnado-guard.mjs       # 크로스 하네스 Fail-Fast 가드 스크립트 (Node.js)
├── rules/
│   └── AGENTS.md                   # 워크플로, 감사 추적, Fail-Fast, 응답 규칙 정의
├── skills/
│   ├── watugonnado/
│   │   └── SKILL.md                # 메인 스펠덱 라우터 및 영구 Todo 워크플로 스킬
│   └── watugonnado-verify/
│       └── SKILL.md                # 필수 4단계 증거 우선 검증 스킬
├── hooks.json                      # Antigravity 훅 설정
├── plugin.json                     # 루트 플러그인 식별자
├── README.md                       # 영어 문서
├── README.ko.md                    # 한국어 문서
├── README.zh.md                    # 중국어 문서
├── README.ja.md                    # 일본어 문서
└── README.es.md                    # 스페인어 문서
```
