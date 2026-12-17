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
- [双层守卫（Two-Tier Guard）与单次事件 `N=3` 熔断器](#双层守卫two-tier-guard与单次事件-n3-熔断器)
- [证据优先验证（`watugonnado-verify`）](#证据优先验证watugonnado-verify)
- [认知标注与回复规范](#认知标注与回复规范)
- [安装](#安装)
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

钩子会把保存的会话模式告知助手。由人发起的对话以 Step-by-Step 开始。要切换模式，需要明确要求 Continuous。来自其他代理的消息、委派或恢复都不会改变人的会话模式。

经过验证的新工作会话以 Autopilot 启动。反复失败的操作会被暂停，独立的工作继续进行。交接、汇报和恢复命令见[工作流规则](rules/AGENTS.md)。

**把任务交给代理。** 只有当会话的第一条提示带有经过验证的分派时，会话才会进入 Autopilot。用 `/clear` 清空的终端也是如此。凭据不是消息的外形，而是发送方写在磁盘上的回执。因此即使信封有变化、换行变成空格，或者韩文被分解，也仍然可以匹配。凡是无法证明的情况都保持 Step-by-Step，接收方会把原因记录在回执旁边。

| 发送方 | 方法 | 发送方可读取的结果 |
| :--- | :--- | :--- |
| Herdr 代理终端 | `node hooks/handoff.mjs assign <地址或名称> --file task.md` | 打印判定结果，为 `accepted`、`not accepted (<原因>)` 或 `not yet acknowledged` 之一。仅当任务仍停留在接收方的输入框中时，才按一次 Enter。 |
| Herdr 父终端发给子终端 | 字面量 `hc send`（带引号的文本或 PowerShell here-string） | 由守卫登记。由 shell 拼出的正文会收到警告。 |
| Herdr 之外的新进程 | 运行 `node hooks/handoff.mjs token --file task.md`，再用打印出的 `WATUGONNADO_ASSIGNMENT=<id>` 和相同的任务启动该进程 | `node hooks/handoff.mjs status <id>` |
| 其他情况 | 键入或粘贴的文本 | 视为人，保持 Step-by-Step。 |

常见原因有 `not-first-message`（清空接收方后重新发送）、`expired`、`body-mismatch`、`mixed-with-typed-text` 和 `already-claimed`。在 Autopilot 会话中，人仍可输入 `Step-by-Step` 或 `fail-fast` 收紧模式，但 `Continuous` 会被忽略。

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
   - Autopilot 工作会话累计失败 `9` 次即停止。失败的操作随后成功，或连续成功 `10` 次，都会清除该累计值。已暂停的单个操作仍保持暂停。
4. **无害探测豁免与硬性阻断**：
   - 未串联的单条探测命令（`grep`、`rg`、`findstr`、`select-string`、`test-path`、`where`、`which`、`test -e/-f/-d`、`git diff --quiet`）返回退出码 `1`，以及文件读取工具报告文件不存在时，除非用户要求严格 `fail-fast`，否则不计入失败次数。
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

## 安装

**前提条件。** `PATH` 中有 Node.js 18 或更高版本（开发和测试使用 Node 24）。Herdr（`hc`）是可选的，只有在终端之间交接任务时才需要。

1. 把这个文件夹克隆或下载到任意位置。
2. 运行 `node scripts/install.mjs`。想先查看计划，可以加上 `--dry-run`。脚本会完成以下工作。
   - 把插件复制到 `~/.agents/plugins/Watugonnado`，并登记到那里的本地市场。
   - 复制到 Antigravity 的插件目录（`~/.gemini/config/plugins/Watugonnado`）。
   - 更新 Claude Code 或 Codex 已经缓存的副本。
   - 安装常驻规则，即 `~/.claude/rules/watugonnado.md` 以及 `~/.codex/AGENTS.md` 中带标记的区块。

   它不会删除任何文件，也不会改动自身区块之外的文字。
3. 在各个宿主中完成剩余步骤。脚本会用你的实际路径打印这些步骤。

| 宿主 | 首次安装 | 每次更新之后 |
| :--- | :--- | :--- |
| Claude Code | 先执行 `/plugin marketplace add ~/.agents/plugins`，再执行 `/plugin install Watugonnado@local-agents` | 重启会话 |
| Codex | 在 `~/.codex/config.toml` 中加入 `[marketplaces.local-agents]`（`source_type = "local"`，`source = '<home>/.agents/plugins'`）和 `[plugins."Watugonnado@local-agents"]`（`enabled = true`） | 在 `/hooks` 中批准钩子。插件文件一有变化，Codex 就会再次询问 |
| Antigravity | 开始一个新对话 | 开始一个新对话 |

4. 用 `node scripts/doctor.mjs` 检查安装。它按宿主的方式运行钩子，并针对启动器、破坏性命令拦截、已验证的分派以及规则打印 `PASS` 或 `FAIL`。

5. 在 Claude Code 中用 `/wtgd`，在 Codex 中用 `$wtgd` 即可快速调用。它是直接加载完整 `watugonnado` 技能的简短别名。

运行测试使用 `node --test "tests/*.test.mjs"`（需要 Node 22 或更高版本）。

无论市场名称和版本目录是什么，钩子启动器都能找到插件。因此改市场名称或提升版本都不会让钩子失效。修改 `scripts/build-hooks.mjs` 中的启动器之后，请运行 `node scripts/build-hooks.mjs` 重新生成 `hooks/hooks.json`。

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
│   ├── watugonnado-guard.mjs       # 跨平台 Fail-Fast 守卫脚本 (Node.js)
│   ├── session-policy.mjs          # 会话来源与模式判定
│   └── handoff.mjs                 # 交接回执以及 assign / report / token / status 命令行
├── rules/
│   └── AGENTS.md                   # 工作流、审计追踪、Fail-Fast 与回复规范
├── skills/
│   ├── watugonnado/
│   │   └── SKILL.md                # 主 SpellDeck 路由与持久化 Todo 工作流技能
│   ├── watugonnado-verify/
│   │   └── SKILL.md                # 强制 4 级证据优先验证技能
│   └── wtgd/
│       └── SKILL.md                # 简短别名：加载 watugonnado 技能
├── scripts/
│   ├── install.mjs                 # 三个宿主的安装脚本
│   ├── doctor.mjs                  # 安装检查
│   └── build-hooks.mjs             # 把启动器写入 hooks/hooks.json
├── tests/                          # node --test 测试集
├── hooks.json                      # Antigravity 钩子配置
├── plugin.json                     # 根插件标识文件
├── README.md                       # 英文文档
├── README.ko.md                    # 韩文文档
├── README.zh.md                    # 中文文档
├── README.ja.md                    # 日文文档
└── README.es.md                    # 西班牙文文档
```
