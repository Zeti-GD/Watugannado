[English](README.md) | [한국어](README.ko.md) | [中文](README.zh.md) | [日本語](README.ja.md) | [Español](README.es.md)

# Watugonnado

**适用于 Antigravity、Claude Code 与 Codex 的跨平台工程工作流、持久化 Todo 审计追踪、Fail-Fast 守卫与证据优先验证插件**

> *"欲速则先深耕 — 在每一轮回复中保持 Todo 审计追踪可见，立即拦截破坏性命令与致命失败，并为每条陈述标注依据。"*

受 `pstack` 工程规范启发，**Watugonnado**（`v1.0.0`）在多种 AI 编程代理中强制执行标准化法术卡组（SpellDeck）、透明的任务状态追踪、运行时 Fail-Fast 钩子以及可证伪的验证关卡。

---

## 目录

- [为什么选择 Watugonnado？](#为什么选择-watugonnado)
- [核心功能](#核心功能)
- [五大标准法术卡组（SpellDecks）](#五大标准法术卡组spelldecks)
- [7 种状态的不可变审计追踪](#7-种状态的不可变审计追踪)
- [执行模式：分步确认（Step-by-Step）、连续执行（Continuous）与自动驾驶（Autopilot）](#执行模式分步确认step-by-step连续执行continuous与自动驾驶autopilot)
- [通用快速失败（Universal Action Fail-Fast）与守卫钩子](#通用快速失败universal-action-fail-fast与守卫钩子)
- [证据优先验证（`watugonnado-verify`）](#证据优先验证watugonnado-verify)
- [认知标注与回复规范](#认知标注与回复规范)
- [跨平台架构与文件结构](#跨平台架构与文件结构)

---

## 为什么选择 Watugonnado？

AI 编程代理在执行复杂任务时，常出现跳过规划、悄悄删除失败或繁琐步骤、盲目重试出错工具、或在未运行检查的情况下声称任务完成等问题。Watugonnado 通过**行为规则与技能**配合**确定性钩子（Hook）拦截**来解决这些隐患：

1. **杜绝跳过流程**：任何多步骤任务在修改状态前，都必须匹配标准 SpellDeck 并将顶层步骤逐字复制到可见的 Todo 清单中。
2. **杜绝静默删除**：任务过程中绝不删除或隐去任何步骤，所有条目均保留在清单中并标注 7 种官方状态之一。
3. **杜绝暗中绕过与死循环**：运行时守卫脚本（`watugonnado-guard.mjs`）会立即阻断未授权破坏性命令、显式 `fail-fast` 指令与状态损坏，并对常规工具失败（如 `edit_file` 不匹配）提供无累计上限的单次事件 `N=3` 自愈额度（允许 1–2 次重试，第 3 次中断，成功后归零）。
4. **杜绝无证据完工**：每个 SpellDeck 的最后两步（`Verify & Prove` 与最终清理步骤 `Clean Up & Final Review`、`Clean Up & Final Delivery` 或 `Clean Up & Audit Trail`）均标记为 `(Mandatory: no skip)`，必须提供真实执行证据后方可标记完成。

---

## 核心功能

| 功能 | 说明 |
| :--- | :--- |
| **SpellDeck 路由器（`watugonnado`）** | 将功能开发、缺陷修复、重构、调研文档与自定义多阶段编排任务映射到标准 5 步 SpellDeck。 |
| **持久化 Todo 展示** | 任务激活期间，在每条回复顶部渲染状态栏与完整 Markdown 清单，并与宿主工具（`TodoWrite`、`update_plan`）保持同步。 |
| **7 种状态审计追踪** | 通过 `Completed`、`Skipped`、`Cancelled`、`Revised`、`In progress`、`Pending`、`Blocked` 完整保留执行历史。 |
| **三种执行模式** | 默认采用 `Step-by-Step` 模式（每次变更状态前等待用户确认），并支持按需开启 `Continuous` 模式和面向多代理协作的 `Autopilot`（自动驾驶）模式。 |
| **双层守卫与单次事件 `N=3` 熔断器** | Node.js 钩子脚本（`hooks/watugonnado-guard.mjs`）对未授权破坏性命令、显式 `fail-fast` 指令与状态损坏立即阻断，对常规工具失败在所有模式下提供无累计上限的单次事件 `N=3` 自愈额度（允许 1–2 次自愈重试，第 3 次失败停止，成功后归零）。 |
| **证据优先验证（`watugonnado-verify`）** | 强制执行 4 级验证体系、干净工作区检查以及必填的 `(Verification Proof Report)`。 |
| **严谨表述规范** | 要求每条事实、诊断、预测与结果都标注 `(measured)`、`(inferred)` 或 `(guess)`，禁止把代理能运行的检查推给用户。 |

---

## 五大标准法术卡组（SpellDecks）

在修改文件或执行会改变状态的命令前，代理会先进行只读侦察，匹配对应 SpellDeck，并将顶层步骤逐字写入 Todo 清单。

### SpellDeck A — 功能实现（`feature`）
1. `Context & Deep Comprehension`（上下文与代码深度理解）
2. `Design & Impact Plan`（设计与影响范围规划）
3. `Implementation`（实现）
4. `Verify & Prove`（验证与证据确认 — *Mandatory: no skip*）
5. `Clean Up & Final Review`（清理工作区与最终审查 — *Mandatory: no skip*）

### SpellDeck B — 缺陷修复（`bugfix`）
1. `Reproduce & Isolate Root Cause`（复现问题并定位根因）
2. `Minimal Fix & Regression Plan`（最小化修复与防回归方案）
3. `Apply Fix & Regression Guard`（应用修复并添加防回归保护）
4. `Verify & Prove`（验证与证据确认 — *Mandatory: no skip*）
5. `Clean Up & Final Review`（清理工作区与最终审查 — *Mandatory: no skip*）

### SpellDeck C — 代码重构（`refactor`）
1. `Baseline Behavior & Invariants`（确认基线行为与不变量）
2. `Incremental Refactor Blueprint`（渐进式重构蓝图）
3. `Structural Transformation`（执行结构改造）
4. `Verify & Prove`（验证行为等价性与证据 — *Mandatory: no skip*）
5. `Clean Up & Final Review`（清理工作区与最终审查 — *Mandatory: no skip*）

### SpellDeck D — 调研、研究与文档编写（`investigate`）
1. `Scope & Source Inventory`（确认调查范围与源清单）
2. `Deep Evidence Collection`（深入收集证据与细节上下文）
3. `Structure & Draft Synthesis`（结构设计与正文撰写）
4. `Verify & Prove`（核查事实、遗漏与链接 — *Mandatory: no skip*）
5. `Clean Up & Final Delivery`（最终产出检查与交付 — *Mandatory: no skip*）

### SpellDeck E — 自定义多阶段编排（`custom`）
1. `Frame Goal & Definition of Done`（明确目标与完成标准）
2. `Design Workflow & Phase Breakdown`（设计工作流与阶段拆分）
3. `Execute Phases Sequentially`（按阶段顺序执行）
4. `Verify & Prove`（验证与证据确认 — *Mandatory: no skip*）
5. `Clean Up & Audit Trail`（清理与审计记录收尾 — *Mandatory: no skip*）

---

## 7 种状态的不可变审计追踪

已登记的 SpellDeck 步骤与子步骤绝不会静默删除。同一时间最多只能有 **1 个**顶层步骤（及其下的 1 个子步骤）处于 `In progress` 状态。

| 状态 | 格式 | 适用场景 |
| :--- | :--- | :--- |
| **Completed** | `- [x] ~~1. 步骤名 — Completed~~` | 已完成并通过验证 |
| **Skipped** | `- [ ] ~~2. 步骤名 — Skipped (skip: 原因)~~` | 从一开始就不适用的可选步骤（`Mandatory: no skip` 步骤禁用） |
| **Cancelled** | `- [ ] ~~3. 步骤名 — Cancelled (cancel: 原因)~~` | 任务中途撤回或终止的步骤 |
| **Revised** | `- [ ] ~~4. 原步骤名 — Revised (revised → 4a: 变更与原因)~~` | 范围或策略调整时保留原步骤，并在下方新增 `4a` |
| **In progress** | `- [ ] **5. 步骤名 — In progress**` | 当前正在执行的步骤 |
| **Pending** | `- [ ] 6. 步骤名 — Pending` | 等待执行的步骤 |
| **Blocked** | `- [ ] 7. 步骤名 — Blocked (blocked: 失败操作、报错与解除条件)` | 因失败或前置条件缺失而受阻 |

若新证据表明此前被标记为 `Skipped` 或 `Cancelled` 的步骤重新变为必要，可移除删除线与标签，将其恢复为 `Pending` 或 `In progress`。

### 状态栏示例

```markdown
> **(Watugonnado)** `Mode: Step-by-Step` · `Step: 3/5` · `Status: Awaiting Approval`
```

---

## 执行模式：分步确认（Step-by-Step）、连续执行（Continuous）与自动驾驶（Autopilot）

- **`Step-by-Step`（默认模式）**：
  1. 先执行只读侦察以掌握真实上下文。
  2. 展示完整 Todo 清单并将当前步骤标为 `In progress`。
  3. 说明具体计划操作与预期影响，在每个改变状态的步骤执行前等待用户明确确认。
- **`Continuous`（按需启用）**：
  - 当用户发出 *"run continuously"*、*"auto"*、*"연속 진행"* 或 *"끝까지 해줘"* 等指令时开启。
  - 状态栏切换为 `Mode: Continuous`，在每次阶段切换时更新清单并顺序执行。
  - 仅在遇到 `Blocked`、需要回溯（Backtracking）或出现越界破坏性操作时暂停。
- **`Autopilot`（代理间协作 / 按需启用）**：
  - 当代理之间协同工作（子代理委派、多代理工作流、Swarm 或同级终端）或用户请求 *"autopilot"*、*"agent-to-agent"*、*"자동 주행"*、*"오토파일럿"*、*"에이전트끼리"* 时开启。
  - **有界自愈（不中断）**：可恢复的工具/构建/测试失败、因前提变化导致的 `Revised` 回溯、单个子代理失败（结转失败计数后重新分配）以及 `Verify & Prove` 首次 `FAIL` 均不中断流程，而是按原验收标准修复并重验。
  - **单步拦截与全局中止分离**：执行前先拦截未授权高危操作，若存在安全合规路径则继续推进；用户直接下达的中止/取消指令优先于一切规则。
  - **5 大硬停止条件**：
    1. **越界或未授权破坏性操作**：修改指定范围外文件，或在范围内执行无安全替代方案的破坏性操作（`git reset --hard`、`git push --force` 等；外部变更超时先核查结果）。
    2. **安全、凭据与权限边界**：首次尝试前阻断密钥泄露或鉴权/沙盒绕过；权限不足时先检查合规认证手段，仅在只剩人工授权时停止（绝不索要或记录明文密钥）。
    3. **死循环与死锁熔断器（单次事件 `N=3`）**：同一必需步骤或操作在未恢复成功前连续失败达 `N=3` 次（首次 1 次 + 恢复失败 2 次，或无新假设可试时提前触发；一旦恢复成功即归零且无全局累计上限，未解决计数跨子代理重派与 `Revised` 继承），或确认存在无法解除的循环等待死锁时停止。
    4. **核心目标矛盾或缺少不可替代的必需真值源**：范围检索后仍缺少不可替代的必需输入或需求冲突导致验收标准反转、继续执行将替用户做核心决策时停止。
    5. **审计追踪或共享会话状态损坏**：区分瞬时锁争用（等待重检）与无法判定最新状态、写入所有权或中止标记有效性的真实损坏（`stateCorrupted` 等），后者立即停止所有共享代理的变更且不强行删锁。

---

## 双层守卫（Two-Tier Guard）与单次事件 `N=3` 熔断器

Watugonnado 在规则文件（[`rules/AGENTS.md`](./rules/AGENTS.md)）和钩子脚本（[`hooks/watugonnado-guard.mjs`](./hooks/watugonnado-guard.mjs)）中共同贯彻**禁止静默降级**与**单次事件 `N=3` 自愈上限（无全局累计上限）**原则。

### `watugonnado-guard.mjs` 工作机制

1. **跨平台识别**：根据 CLI 参数（`--host=...`）、负载结构或环境变量（`CLAUDECODE`、`CODEX_HOME` 等）自动识别 `antigravity`、`claude` 或 `codex`。
2. **Tier 1 立即阻断（0 次容错）**：
   - **执行前拦截破坏性命令**：`PreToolUse` 在执行前直接拒绝 `git reset --hard`、`git push --force`/`-f`/`--force-with-lease`、`git clean -f`、`git checkout -- .`、`git restore .`、`git branch -D`、`rm -rf`、`Remove-Item -Recurse`、`Format-Volume`、`mkfs`、`dd if=` 等高危命令，重复 `N=3` 次时中止整轮任务。
   - **显式 `fail-fast` 指令与状态损坏**：当用户明确要求 `fail-fast` / `stop on fail` / `실패 시 중단`（忽略否定表述）时首次失败（`1/1`）即停；会话状态损坏或失去锁所有权时按 Fail-Closed 立即阻断。
3. **Tier 2 单次事件 `N=3` 自愈额度（无全局累计上限）**：
   - `edit_file` 目标不匹配、路径拼写错误、Shell 语法笔误、构建/测试首次失败等常规错误在所有模式下均允许 1–2 次自愈重试且不连坐并行调用，仅当同一事件达到 `3/3` 次失败时才熔断。
   - 一旦对应工具或 Shell 命令成功即清零该事件计数；子代理可通过 `inheritedFailureCount` / `inherited_failure_count` 或 `WATUGONNADO_INITIAL_FAILURES` 继承未解决计数。
4. **无害探测豁免与硬性阻断**：
   - 未串联的单条探测命令（`grep`、`rg`、`findstr`、`select-string`、`test-path`、`where`、`which`、`test -e/-f/-d`、`git diff --quiet`）返回退出码 `1` 时，除非用户要求严格 `fail-fast`，否则不计入失败次数。
   - 触发中止条件时原子写入 `.abort.json`，拦截 **Antigravity**（`PreToolUse` `deny`、`Pre/PostInvocation` `terminate`）与 **Claude Code / Codex**（`PostToolUse`/`PostToolUseFailure` `continue: false`，后续 `PreToolUse` 退出码 `2`），并在下一条用户提示时自动复位。

---

## 证据优先验证（`watugonnado-verify`）

[`skills/watugonnado-verify/SKILL.md`](./skills/watugonnado-verify/SKILL.md) 负责所有 SpellDeck 中不可跳过的 `Verify & Prove` 阶段。

### 4 级验证体系

1. **Level 1 — 自动化行为测试与复现证明**：修复前失败、修复后通过的精确复现命令，单元/集成/端到端测试套件，以及 TDD 循环。
2. **Level 2 — 真实运行时 / 用户场景执行**：向 CLI、钩子脚本或配置传入真实输入，记录标准输出、标准错误、退出码及状态变化。
3. **Level 3 — 静态、结构与 Schema 验证**：运行类型检查器、编译器、Linter、JSON/YAML/TOML 解析器以及路径/符号引用检查。
4. **Level 4 — 文档、认知标签与产物完整性审计**：对照用户需求逐项核验，验证文件路径/链接/编码完整无占位符，并确保没有可运行的检查仍停留在 `(guess)`。

若项目尚未建立测试套件，`watugonnado-verify` 会动态构建 `2–5` 项验证清单（例如**正常路径加载**、**失败/Fail-Fast 契约**、**跨平台与回归检查**、**干净工作区检查**），确认没有遗留临时脚本后，输出带有 `PASS` 或 `FAIL` 结论的 `(Verification Proof Report)`。

---

## 认知标注与回复规范

从中间审批提示到最终交付报告，所有对话回复均需遵循以下 4 项规则：

1. **先讲对用户的影响**：开篇第一句直接说明需要用户做的决策、行为变化或影响范围。
2. **简短陈述句**：除顶部 Watugonnado 状态栏/清单、代码块、文件路径和 URL 外，正文句子不使用长破折号（`—`）或连接冒号（`:`）。
3. **每条陈述均须标注依据**：所有事实断言、根因诊断、影响预测与验证结果都必须使用括号标注 `(measured)`、`(inferred)` 或 `(guess)`。
4. **不把代理能做的检查交给用户**：凡环境内可运行的校验均由代理亲自执行并将 `(guess)` 升级为 `(measured)` 后再报告。

---

## 跨平台架构与文件结构

| 宿主平台 | 清单与规则文件 | 原生 Todo 同步 | Fail-Fast 钩子事件 |
| :--- | :--- | :--- | :--- |
| **Antigravity** | [`plugin.json`](./plugin.json)、[`hooks.json`](./hooks.json)、[`rules/AGENTS.md`](./rules/AGENTS.md) | Markdown 清单 | `PreInvocation`、`PreToolUse`、`PostToolUse`、`PostInvocation` |
| **Claude Code** | [`.claude-plugin/plugin.json`](./.claude-plugin/plugin.json)、[`hooks/hooks.json`](./hooks/hooks.json) | `TodoWrite` + Markdown | `UserPromptSubmit`、`PreToolUse`、`PostToolUse`、`PostToolUseFailure` |
| **Codex** | [`.codex-plugin/plugin.json`](./.codex-plugin/plugin.json)、[`hooks/hooks.json`](./hooks/hooks.json) | `update_plan` + Markdown | `UserPromptSubmit`、`PreToolUse`、`PostToolUse`（`PostToolUseFailure` 为 Claude 专用） |

### 仓库目录结构

```text
Watugonnado/
├── .claude-plugin/
│   └── plugin.json                 # Claude Code 插件清单 (v1.0.0)
├── .codex-plugin/
│   └── plugin.json                 # Codex 插件清单与界面元数据
├── hooks/
│   ├── hooks.json                  # Claude Code 与 Codex 钩子配置
│   └── watugonnado-guard.mjs       # 跨平台 Fail-Fast 守卫脚本 (Node.js)
├── rules/
│   └── AGENTS.md                   # 工作流、审计追踪、Fail-Fast 与回复规范
├── skills/
│   ├── watugonnado/
│   │   └── SKILL.md                # 主 SpellDeck 路由与持久化 Todo 工作流技能
│   └── watugonnado-verify/
│       └── SKILL.md                # 强制 4 级证据优先验证技能
├── hooks.json                      # Antigravity 钩子配置
├── plugin.json                     # 根插件标识文件
├── README.md                       # 英文文档
├── README.ko.md                    # 韩文文档
├── README.zh.md                    # 中文文档
├── README.ja.md                    # 日文文档
└── README.es.md                    # 西班牙文文档
```
