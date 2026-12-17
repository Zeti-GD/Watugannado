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
- [2계층 가드(Two-Tier Guard) 및 회당 `N=3` 서킷 브레이커](#2계층-가드two-tier-guard-및-회당-n3-서킷-브레이커)
- [증거 우선 검증 (`watugonnado-verify`)](#증거-우선-검증-watugonnado-verify)
- [인식론적 응답 작성 규칙](#인식론적-응답-작성-규칙)
- [설치](#설치)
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

훅은 저장된 세션 모드를 어시스턴트에게 알려 줍니다. 사람이 시작한 대화는 Step-by-Step 으로 시작합니다. 모드를 바꾸려면 Continuous 를 직접 요청해야 합니다. 다른 에이전트의 메시지, 위임, 재개는 사람 세션의 모드를 바꾸지 않습니다.

검증된 새 작업자 세션은 Autopilot 으로 시작합니다. 같은 작업이 반복해서 실패하면 그 작업만 멈추고, 상관없는 작업은 계속합니다. 인계, 보고, 복구 명령은 [워크플로 규칙](rules/AGENTS.md)에 있습니다.

**에이전트에게 일을 넘기는 방법.** 세션은 첫 메시지에 검증된 할당이 들어 있을 때만 Autopilot 이 됩니다. `/clear` 로 비운 터미널도 같습니다. 판단 근거는 메시지 모양이 아니라 보내는 쪽이 디스크에 남긴 영수증입니다. 그래서 봉투가 바뀌거나, 줄바꿈이 공백으로 바뀌거나, 한글이 자모로 풀려서 도착해도 일치로 봅니다. 증명할 수 없는 것은 모두 Step-by-Step 으로 남고, 받는 쪽은 그 이유를 영수증 옆에 기록합니다.

| 보내는 쪽 | 방법 | 보내는 쪽이 읽을 수 있는 결과 |
| :--- | :--- | :--- |
| Herdr 에이전트 터미널 | `node hooks/handoff.mjs assign <주소 또는 이름> --file task.md` | 판정을 출력합니다. `accepted`, `not accepted (<이유>)`, `not yet acknowledged` 중 하나입니다. 받는 쪽 입력 칸에 작업이 그대로 남아 있을 때만 Enter 를 한 번 누릅니다. |
| Herdr 부모 터미널에서 자식으로 | 글자 그대로의 `hc send` (따옴표로 감싼 본문이나 PowerShell here-string) | guard 가 등록합니다. 셸이 만든 본문이면 대신 경고를 보냅니다. |
| Herdr 밖의 새 프로세스 | `node hooks/handoff.mjs token --file task.md` 를 실행하고, 출력된 `WATUGONNADO_ASSIGNMENT=<id>` 와 같은 작업으로 프로세스를 시작합니다 | `node hooks/handoff.mjs status <id>` |
| 그 밖의 경우 | 직접 치거나 붙여 넣은 글 | 사람으로 봅니다. Step-by-Step 입니다. |

자주 나오는 이유는 `not-first-message`(받는 쪽을 비우고 다시 보냄), `expired`, `body-mismatch`, `mixed-with-typed-text`, `already-claimed` 입니다. Autopilot 세션에서도 사람이 `Step-by-Step` 이나 `fail-fast` 를 치면 더 엄격한 쪽으로 바뀝니다. `Continuous` 는 그 세션에서 무시합니다.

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
   - Autopilot 작업자는 실패가 모두 `9`회 쌓이면 멈춥니다. 실패했던 작업이 성공하거나 성공이 `10`회 이어지면 이 합계를 지웁니다. 이미 멈춘 개별 작업은 그대로 멈춰 있습니다.
4. **무해한 탐색 명령 예외 및 강제 실행 차단**:
   - 체이닝되지 않은 단일 셸 탐색 명령(`grep`, `rg`, `findstr`, `select-string`, `test-path`, `where`, `which`, `test -e/-f/-d`, `git diff --quiet`)의 종료 코드 `1`과 파일 읽기 도구의 「파일 없음」은 엄격한 `fail-fast` 요청이 없는 한 실패 횟수에 합산하지 않습니다.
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

## 설치

**필요한 것.** `PATH` 에 Node.js 18 이상이 있어야 합니다(개발과 시험은 Node 24 에서 했습니다). Herdr(`hc`)는 선택 사항입니다. 터미널 사이에 일을 넘길 때만 필요합니다.

1. 이 폴더를 원하는 위치에 클론하거나 내려받습니다.
2. `node scripts/install.mjs` 를 실행합니다. 계획만 먼저 보려면 `--dry-run` 을 붙입니다. 스크립트는 다음을 합니다.
   - 플러그인을 `~/.agents/plugins/Watugonnado` 에 복사하고, 그곳의 로컬 마켓플레이스에 등록합니다.
   - Antigravity 플러그인 폴더(`~/.gemini/config/plugins/Watugonnado`)에 복사합니다.
   - Claude Code 나 Codex 가 이미 캐시해 둔 사본을 갱신합니다.
   - 항상 적용되는 규칙을 설치합니다. `~/.claude/rules/watugonnado.md` 와 `~/.codex/AGENTS.md` 안의 표식 블록입니다.

   파일을 지우지 않고, 자기 블록 밖의 글은 고치지 않습니다.
3. 호스트마다 마무리합니다. 스크립트가 실제 경로를 넣어 이 단계를 출력합니다.

| 호스트 | 처음 설치할 때 | 갱신할 때마다 |
| :--- | :--- | :--- |
| Claude Code | `/plugin marketplace add ~/.agents/plugins` 다음에 `/plugin install Watugonnado@local-agents` | 세션을 다시 시작 |
| Codex | `~/.codex/config.toml` 에 `[marketplaces.local-agents]`(`source_type = "local"`, `source = '<home>/.agents/plugins'`)와 `[plugins."Watugonnado@local-agents"]`(`enabled = true`)를 추가 | `/hooks` 에서 훅을 승인. Codex 는 플러그인 파일이 바뀔 때마다 다시 묻습니다 |
| Antigravity | 새 대화를 시작 | 새 대화를 시작 |

4. `node scripts/doctor.mjs` 로 설치를 확인합니다. 호스트와 같은 방식으로 훅을 띄우고, 실행 명령, 위험한 명령 차단, 검증된 할당, 규칙 항목마다 `PASS` 나 `FAIL` 을 출력합니다.

5. Claude Code 에서는 `/wtgd`, Codex 에서는 `$wtgd` 로 짧게 부를 수 있습니다. 전체 `watugonnado` 스킬을 그대로 불러오는 별칭입니다.

시험은 `node --test "tests/*.test.mjs"` 로 돌립니다(Node 22 이상).

훅 실행 명령은 마켓플레이스 이름과 버전 폴더가 무엇이든 플러그인을 찾습니다. 그래서 마켓플레이스 이름을 바꾸거나 버전을 올려도 훅이 깨지지 않습니다. `scripts/build-hooks.mjs` 의 실행 명령을 고친 뒤에는 `node scripts/build-hooks.mjs` 로 `hooks/hooks.json` 을 다시 만듭니다.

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
│   ├── watugonnado-guard.mjs       # 크로스 하네스 Fail-Fast 가드 스크립트 (Node.js)
│   ├── session-policy.mjs          # 세션 출처와 모드 판정
│   └── handoff.mjs                 # 인계 영수증과 assign / report / token / status 명령
├── rules/
│   └── AGENTS.md                   # 워크플로, 감사 추적, Fail-Fast, 응답 규칙 정의
├── skills/
│   ├── watugonnado/
│   │   └── SKILL.md                # 메인 스펠덱 라우터 및 영구 Todo 워크플로 스킬
│   ├── watugonnado-verify/
│   │   └── SKILL.md                # 필수 4단계 증거 우선 검증 스킬
│   └── wtgd/
│       └── SKILL.md                # 짧은 별칭: watugonnado 스킬을 불러옴
├── scripts/
│   ├── install.mjs                 # 세 호스트용 설치 스크립트
│   ├── doctor.mjs                  # 설치 확인
│   └── build-hooks.mjs             # 실행 명령을 hooks/hooks.json 에 기록
├── tests/                          # node --test 시험
├── hooks.json                      # Antigravity 훅 설정
├── plugin.json                     # 루트 플러그인 식별자
├── README.md                       # 영어 문서
├── README.ko.md                    # 한국어 문서
├── README.zh.md                    # 중국어 문서
├── README.ja.md                    # 일본어 문서
└── README.es.md                    # 스페인어 문서
```
