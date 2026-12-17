[English](README.md) | [한국어](README.ko.md) | [中文](README.zh.md) | [日本語](README.ja.md) | [Español](README.es.md)

# Watugonnado

**Antigravity・Claude Code・Codex 向けのクロスハーネス・エンジニアリング・ワークフロー、永続 Todo 監査証跡、Fail-Fast ガード、証拠優先検証プラグイン**

> *"急がばまず深く潜れ — 毎ターン Todo 監査証跡を可視化し、破壊的操作と致命的失敗は即座に遮断し、すべての主張に根拠ラベルを付けよ。"*

`pstack` スタイルのエンジニアリング規律に着想を得た **Watugonnado**（`v1.0.0`）は、複数の AI コーディングエージェント環境で標準化されたスペルデッキ（SpellDeck）、透明な進捗追跡、ランタイム Fail-Fast フック、反証可能な検証ゲートを強制します。

---

## 目次

- [なぜ Watugonnado なのか](#なぜ-watugonnado-なのか)
- [主な機能](#主な機能)
- [5 つの標準スペルデッキ (SpellDeck)](#5-つの標準スペルデッキ-spelldeck)
- [7 ステータスによる不変の監査証跡](#7-ステータスによる不変の監査証跡)
- [実行モード: Step-by-Step と Continuous と Autopilot](#実行モード-step-by-step-と-continuous-と-autopilot)
- [2 階層ガード（Two-Tier Guard）と事象あたり `N=3` サーキットブレーカー](#2-階層ガードtwo-tier-guardと事象あたり-n3-サーキットブレーカー)
- [証拠優先の検証 (`watugonnado-verify`)](#証拠優先の検証-watugonnado-verify)
- [認識論的レポート規則](#認識論的レポート規則)
- [インストール](#インストール)
- [クロスハーネス構成とファイル一覧](#クロスハーネス構成とファイル一覧)

---

## なぜ Watugonnado なのか

AI コーディングエージェントは、計画を飛ばしたり、失敗した手順や面倒な手順を黙って削除したり、失敗するツールを盲目的に再試行したり、検証を実行せずに完了と報告したりしがちです。Watugonnado は**行動ルール・スキル**と**決定論的なフック制御**の両面からこれらを防ぎます。

1. **手順の省略を防止**: すべての複数ステップ作業は、まず標準スペルデッキ（SpellDeck）のいずれかに割り当て、最上位ステップを原文どおり Todo チェックリストへコピーして開始します。
2. **暗黙の削除を禁止**: 作業途中で項目を削除することはできません。すべての項目は 7 つの公式ステータスのいずれかで履歴に残ります。
3. **無断フォールバックと無限ループを遮断**: ランタイムガードフック（`watugonnado-guard.mjs`）が未承認の破壊的コマンド・明示的 `fail-fast` 指示・状態破損を即時遮断し、通常のツール失敗（`edit_file` 不一致等）には累積上限なしの事象あたり `N=3`（1〜2 回の自己修復許可、3 回目停止、成功時 `0` リセット）を適用します。
4. **根拠なき完了宣言を禁止**: 各スペルデッキの最後にある 2 つのステップ（`Verify & Prove` と最終整理ステップ `Clean Up & Final Review`・`Clean Up & Final Delivery`・`Clean Up & Audit Trail`）は `(Mandatory: no skip)` であり、実行証拠なしには完了にできません。

---

## 主な機能

| 機能 | 説明 |
| :--- | :--- |
| **スペルデッキルーター (`watugonnado`)** | 機能実装、バグ修正、リファクタリング、調査・ドキュメント作成、カスタム多段階オーケストレーションを標準 5 ステップへ振り分けます。 |
| **永続 Todo 表示** | 作業中は毎回の応答先頭にステータスヘッダーと完全な Markdown チェックリストを出力し、ホスト側トラッカー（`TodoWrite`、`update_plan`）とも同期します。 |
| **7 ステータス監査証跡** | `Completed`、`Skipped`、`Cancelled`、`Revised`、`In progress`、`Pending`、`Blocked` により履歴を失わずに追跡します。 |
| **3 種類の実行モード** | デフォルトの `Step-by-Step`（状態変更ステップごとにユーザー承認を待機）、`Continuous`、エージェント間協調向けの `Autopilot`（自動走行）モードを備えています。 |
| **2 階層ガードと事象あたり `N=3` サーキットブレーカー** | Node.js スクリプト（`hooks/watugonnado-guard.mjs`）が未承認の破壊的コマンド・明示的 `fail-fast` 指示・状態破損を即時遮断し、通常のツール失敗には全モード共通で累積上限なしの事象あたり `N=3`（1〜2 回の自己修復を許可、3 回目失敗で停止、成功時 `0` リセット）を適用します。 |
| **証拠優先検証 (`watugonnado-verify`)** | 4 段階の検証階層、クリーンワークスペース検査、必須の `(Verification Proof Report)` を強制します。 |
| **認識論的規律** | すべての主張・診断・予測・結果に `(measured)`、`(inferred)`、`(guess)` のラベルを付与し、エージェントが実行可能な確認をユーザーへ委ねません。 |

---

## 5 つの標準スペルデッキ (SpellDeck)

ファイルを変更したり状態を変えるコマンドを実行したりする前に、エージェントはまず読み取り専用の偵察を行い、該当するスペルデッキを選んで最上位ステップを原文どおり Todo リストへ登録します。

### スペルデッキ A — 機能実装 (`feature`)
1. `Context & Deep Comprehension`（コンテキストとコードの深層理解）
2. `Design & Impact Plan`（設計と影響範囲の計画）
3. `Implementation`（実装）
4. `Verify & Prove`（検証と証拠確認 — *Mandatory: no skip*）
5. `Clean Up & Final Review`（整理と最終レビュー — *Mandatory: no skip*）

### スペルデッキ B — バグ修正 (`bugfix`)
1. `Reproduce & Isolate Root Cause`（問題の再現と根本原因の切り分け）
2. `Minimal Fix & Regression Plan`（最小修正と回帰防止計画）
3. `Apply Fix & Regression Guard`（修正適用と回帰防止ガードの追加）
4. `Verify & Prove`（検証と証拠確認 — *Mandatory: no skip*）
5. `Clean Up & Final Review`（整理と最終レビュー — *Mandatory: no skip*）

### スペルデッキ C — リファクタリング (`refactor`)
1. `Baseline Behavior & Invariants`（ベースライン動作と不変条件の確認）
2. `Incremental Refactor Blueprint`（段階的リファクタリング設計）
3. `Structural Transformation`（構造変換の実行）
4. `Verify & Prove`（動作等価性の検証と証拠確認 — *Mandatory: no skip*）
5. `Clean Up & Final Review`（整理と最終レビュー — *Mandatory: no skip*）

### スペルデッキ D — 調査・リサーチ・ドキュメント作成 (`investigate`)
1. `Scope & Source Inventory`（調査範囲とソース一覧の確認）
2. `Deep Evidence Collection`（根拠データと詳細コンテキストの収集）
3. `Structure & Draft Synthesis`（構造設計と本文作成）
4. `Verify & Prove`（事実関係・漏れ・リンクの検証 — *Mandatory: no skip*）
5. `Clean Up & Final Delivery`（最終成果物の点検と納品 — *Mandatory: no skip*）

### スペルデッキ E — カスタム多段階オーケストレーション (`custom`)
1. `Frame Goal & Definition of Done`（目標と完了条件の定義）
2. `Design Workflow & Phase Breakdown`（ワークフローとフェーズ分割の設計）
3. `Execute Phases Sequentially`（フェーズごとの順次実行）
4. `Verify & Prove`（検証と証拠確認 — *Mandatory: no skip*）
5. `Clean Up & Audit Trail`（整理と監査記録の完了 — *Mandatory: no skip*）

---

## 7 ステータスによる不変の監査証跡

一度登録されたスペルデッキ項目やサブステップは決して黙って削除されません。同時に `In progress` にできるのは、最上位ステップ 1 つ（およびその配下のサブステップ 1 つ）のみです。

| ステータス | 表記形式 | 用途 |
| :--- | :--- | :--- |
| **Completed** | `- [x] ~~1. ステップ名 — Completed~~` | 実行および検証が完了した項目 |
| **Skipped** | `- [ ] ~~2. ステップ名 — Skipped (skip: 理由)~~` | 当初から不要な任意ステップ（`Mandatory: no skip` には使用不可） |
| **Cancelled** | `- [ ] ~~3. ステップ名 — Cancelled (cancel: 理由)~~` | 作業途中で取り下げまたは中断された項目 |
| **Revised** | `- [ ] ~~4. 旧ステップ名 — Revised (revised → 4a: 変更点と理由)~~` | 範囲や方針変更時に旧項目を残し、直下に置換ステップ `4a` を追加 |
| **In progress** | `- [ ] **5. ステップ名 — In progress**` | 現在実行中のステップ |
| **Pending** | `- [ ] 6. ステップ名 — Pending` | これから実行する待機ステップ |
| **Blocked** | `- [ ] 7. ステップ名 — Blocked (blocked: 失敗操作・エラー・解除条件)` | 失敗または前提不足により停止中のステップ |

新たな根拠や要件変更によって `Skipped` または `Cancelled` の項目が再び必要になった場合は、取り消し線とタグを外して `Pending` または `In progress` へ戻します。

### ステータスヘッダーの例

```markdown
> **(Watugonnado)** `Mode: Step-by-Step` · `Step: 3/5` · `Status: Awaiting Approval`
```

---

## 実行モード: Step-by-Step と Continuous と Autopilot

フックは保存されたセッションモードをアシスタントに伝えます。人が始めた会話は Step-by-Step で始まります。モードを変えるには Continuous を明示的に依頼します。他のエージェントからのメッセージ、委任、再開では、人のセッションのモードは変わりません。

検証済みの新しいワーカーセッションは Autopilot で始まります。失敗が繰り返された操作は一時停止され、独立した作業は続行されます。引き渡し・報告・復旧のコマンドは[ワークフロー規則](rules/AGENTS.md)を参照してください。

**エージェントへの作業の引き渡し。** セッションが Autopilot に入るのは、最初のプロンプトに検証済みの割り当てが含まれている場合だけです。`/clear` で空にしたターミナルも同じです。証拠はメッセージの形ではなく、送信側がディスクに書いた受領記録です。そのため、エンベロープの変化、改行が空白に変わった場合、分解されたハングルでも一致します。証明できないものはすべて Step-by-Step のままとなり、受信側はその理由を受領記録の隣に残します。

| 送信者 | 方法 | 送信側が読める結果 |
| :--- | :--- | :--- |
| Herdr のエージェントターミナル | `node hooks/handoff.mjs assign <アドレスまたは名前> --file task.md` | 判定を表示します。`accepted`、`not accepted (<理由>)`、`not yet acknowledged` のいずれかです。受信側の入力欄にタスクが残っている場合に限り、Enter を一度だけ押します。 |
| Herdr の親から子へ | リテラルの `hc send`（引用符で囲んだ本文または PowerShell のヒアストリング） | ガードが登録します。シェルが組み立てた本文には警告を出します。 |
| Herdr 外の新しいプロセス | `node hooks/handoff.mjs token --file task.md` を実行し、表示された `WATUGONNADO_ASSIGNMENT=<id>` と同じタスクでプロセスを起動します | `node hooks/handoff.mjs status <id>` |
| それ以外 | 入力または貼り付けたテキスト | 人として扱い、Step-by-Step になります。 |

主な理由は `not-first-message`（受信側をクリアして再送）、`expired`、`body-mismatch`、`mixed-with-typed-text`、`already-claimed` です。Autopilot セッションでも、人が `Step-by-Step` または `fail-fast` と入力すれば、より厳しいモードにできます。`Continuous` はそこでは無視されます。

## 2 階層ガード（Two-Tier Guard）と事象あたり `N=3` サーキットブレーカー

Watugonnado は、ルール定義（[`rules/AGENTS.md`](./rules/AGENTS.md)）とフックスクリプト（[`hooks/watugonnado-guard.mjs`](./hooks/watugonnado-guard.mjs)）の双方で **無断フォールバック禁止** と **事象あたり `N=3` 自己修復上限（累積上限なし）** を徹底します。

### `watugonnado-guard.mjs` の仕組み

1. **クロスハーネス自動判定**: CLI フラグ（`--host=...`）、ペイロード形式、環境変数（`CLAUDECODE`、`CODEX_HOME` など）から `antigravity`・`claude`・`codex` を自動判別します。
2. **Tier 1 即時遮断（猶予 0 回）**:
   - **破壊的コマンドの実行前遮断**: `PreToolUse` で `git reset --hard`、`git push --force`/`-f`/`--force-with-lease`、`git clean -f`、`git checkout -- .`、`git restore .`、`git branch -D`、`rm -rf`、`Remove-Item -Recurse`、`Format-Volume`、`mkfs`、`dd if=` を実行前に拒否し、`N=3` 回反復でターン全体を停止します。
   - **明示的 `fail-fast` と状態破損**: ユーザーが `fail-fast` / `stop on fail` / `실패 시 중단` を指示した場合（否定表現除外）は初回失敗（`1/1`）で即停止し、セッション状態破損・ロック所有権喪失時も Fail-Closed で即遮断します。
3. **Tier 2 事象あたり `N=3` 自己修復許可（累積上限なし）**:
   - `edit_file` 不一致、パス誤字、シェル構文ミス、初回ビルド/テスト失敗などの通常エラーは全モードで 1〜2 回の自己修復を許可して並列呼び出しの連鎖停止を防ぎ、同一事象が `3/3` 回失敗した時点でのみ停止します。
   - 当該ツールやコマンドが成功するとカウンタは `0` にリセットされ、サブエージェントへは `inheritedFailureCount` / `inherited_failure_count` や `WATUGONNADO_INITIAL_FAILURES` で未解決回数を引き継げます。
   - Autopilot のワーカーは失敗が合計 `9` 回に達すると停止します。失敗した操作が成功するか、成功が `10` 回続くと、この合計は消去されます。一時停止された個別の操作はそのままです。
4. **無害なプローブ除外と実行の強制停止**:
   - 非連結の単一プローブコマンド（`grep`、`rg`、`findstr`、`select-string`、`test-path`、`where`、`which`、`test -e/-f/-d`、`git diff --quiet`）の終了コード `1` と、ファイル読み取りツールの「ファイルなし」は、厳格な `fail-fast` 指定がない限り失敗回数に含めません。
   - 停止条件到達時は `.abort.json` をアトミックに記録して **Antigravity**（`PreToolUse` `deny`、`Pre/PostInvocation` `terminate`）と **Claude Code・Codex**（`PostToolUse`/`PostToolUseFailure` `continue: false`、後続 `PreToolUse` 終了コード `2`）を遮断し、新規プロンプトで自動リセットします。

---

## 証拠優先の検証 (`watugonnado-verify`)

[`skills/watugonnado-verify/SKILL.md`](./skills/watugonnado-verify/SKILL.md) は、すべてのスペルデッキでスキップ不可の `Verify & Prove` フェーズを統括します。

### 4 段階の検証階層

1. **Level 1 — 自動動作テストと再現証明**: 修正前に失敗し修正後に通る再現コマンド、単体・結合・E2E テストスイート、TDD ループ
2. **Level 2 — 実ランタイム / ユーザーシナリオ実行**: CLI・フック・設定ファイルへ実データを入力し、stdout・stderr・終了コード・状態変化を観測
3. **Level 3 — 静的・構造・スキーマ検証**: 型チェッカー、コンパイラ、リンター、JSON/YAML/TOML パーサー、ファイルパスやシンボル参照の整合性確認
4. **Level 4 — ドキュメント・認識ラベル・成果物完全性監査**: 要件網羅、リンクとエンコーディングの正常性、プレースホルダー不在、検証可能な項目が `(guess)` のまま残っていないかの確認

既存のテストスイートがない場合でも `2–5` 個の動的チェック（例 **正常系ロード**、**失敗/Fail-Fast 契約**、**クロスハーネスと回帰確認**、**クリーンワークスペース確認**）を組み立てて実行し、一時スクリプトが残っていないことを確認したうえで、`PASS` または `FAIL` 判定を含む `(Verification Proof Report)` を出力します。

---

## 認識論的レポート規則

中間の承認依頼から最終報告まで、すべての会話応答は以下の 4 原則に従います。

1. **ユーザーへの影響を先頭に書く**: エージェントの作業経過ではなく、必要な判断や動作の変化・影響から書き始めます。
2. **短い平叙文を使う**: 上部の Watugonnado ヘッダー/チェックリスト、コードブロック、ファイルパス、URL を除き、本文の文脈接続に長ダッシュ（`—`）やコロン（`:`）を使いません。
3. **すべての主張に根拠ラベルを付ける**: 事実、原因診断、影響予測、検証結果のすべてに `(measured)`、`(inferred)`、または `(guess)` を括弧付きで付記します。
4. **エージェントが実行できる確認をユーザーに丸投げしない**: 環境内で実行可能な確認はすべて自ら実行し、`(guess)` を `(measured)` へ昇格させてから報告します。

---

## インストール

**必要なもの。** `PATH` 上の Node.js 18 以降（開発とテストは Node 24 で行いました）。Herdr（`hc`）は任意です。ターミナル間で作業を引き渡す場合にだけ必要です。

1. このフォルダを任意の場所にクローンまたはダウンロードします。
2. `node scripts/install.mjs` を実行します。先に計画だけ見たい場合は `--dry-run` を付けます。スクリプトは次のことを行います。
   - プラグインを `~/.agents/plugins/Watugonnado` にコピーし、そこのローカルマーケットプレイスに登録します。
   - Antigravity のプラグインフォルダ（`~/.gemini/config/plugins/Watugonnado`）にコピーします。
   - Claude Code や Codex がすでにキャッシュしているコピーを更新します。
   - 常時適用の規則を入れます。`~/.claude/rules/watugonnado.md` と、`~/.codex/AGENTS.md` 内の目印付きブロックです。

   ファイルを削除することはなく、自分のブロックの外の文章も変更しません。
3. 各ホストで仕上げます。スクリプトが実際のパスを使って手順を表示します。

| ホスト | 初回インストール | 更新のたびに |
| :--- | :--- | :--- |
| Claude Code | `/plugin marketplace add ~/.agents/plugins` の後に `/plugin install Watugonnado@local-agents` | セッションを再起動 |
| Codex | `~/.codex/config.toml` に `[marketplaces.local-agents]`（`source_type = "local"`、`source = '<home>/.agents/plugins'`）と `[plugins."Watugonnado@local-agents"]`（`enabled = true`）を追加 | `/hooks` でフックを承認。Codex はプラグインのファイルが変わるたびに再度確認します |
| Antigravity | 新しい会話を開始 | 新しい会話を開始 |

4. `node scripts/doctor.mjs` でインストールを確認します。ホストと同じ方法でフックを実行し、ランチャー、破壊的コマンドの遮断、検証済みの割り当て、規則について `PASS` または `FAIL` を表示します。

5. Claude Code では `/wtgd`、Codex では `$wtgd` で短く呼び出せます。`watugonnado` スキル全体をそのまま読み込む別名です。

テストは `node --test "tests/*.test.mjs"` で実行します（Node 22 以降）。

フックのランチャーは、マーケットプレイス名やバージョンフォルダが何であってもプラグインを見つけます。そのため、マーケットプレイス名の変更やバージョンの引き上げでフックが壊れることはありません。`scripts/build-hooks.mjs` のランチャーを編集した後は、`node scripts/build-hooks.mjs` を実行して `hooks/hooks.json` を書き直してください。

---

## クロスハーネス構成とファイル一覧

| ホストハーネス | マニフェスト / ルール | ネイティブ Todo 同期 | Fail-Fast フックイベント |
| :--- | :--- | :--- | :--- |
| **Antigravity** | [`plugin.json`](./plugin.json), [`hooks.json`](./hooks.json), [`rules/AGENTS.md`](./rules/AGENTS.md) | Markdown チェックリスト | `PreInvocation`, `PreToolUse`, `PostToolUse`, `PostInvocation` |
| **Claude Code** | [`.claude-plugin/plugin.json`](./.claude-plugin/plugin.json), [`hooks/hooks.json`](./hooks/hooks.json) | `TodoWrite` + Markdown | `UserPromptSubmit`, `PreToolUse`, `PostToolUse`, `PostToolUseFailure` |
| **Codex** | [`.codex-plugin/plugin.json`](./.codex-plugin/plugin.json), [`hooks/hooks.json`](./hooks/hooks.json) | `update_plan` + Markdown | `UserPromptSubmit`, `PreToolUse`, `PostToolUse`（`PostToolUseFailure` は Claude 専用） |

### リポジトリ構成

```text
Watugonnado/
├── .claude-plugin/
│   └── plugin.json                 # Claude Code プラグインマニフェスト (v1.0.0)
├── .codex-plugin/
│   └── plugin.json                 # Codex プラグインマニフェストおよび UI メタデータ
├── hooks/
│   ├── hooks.json                  # Claude Code・Codex 用フック定義
│   ├── watugonnado-guard.mjs       # クロスハーネス Fail-Fast ガードスクリプト (Node.js)
│   ├── session-policy.mjs          # セッションの起点とモードの判定
│   └── handoff.mjs                 # 引き渡しの受領記録と assign / report / token / status CLI
├── rules/
│   └── AGENTS.md                   # ワークフロー・監査証跡・Fail-Fast・応答規則
├── skills/
│   ├── watugonnado/
│   │   └── SKILL.md                # メインスペルデッキルーターおよび永続 Todo スキル
│   ├── watugonnado-verify/
│   │   └── SKILL.md                # 必須 4 段階証拠優先検証スキル
│   └── wtgd/
│       └── SKILL.md                # 短い別名: watugonnado スキルを読み込む
├── scripts/
│   ├── install.mjs                 # 3 ホスト向けインストーラー
│   ├── doctor.mjs                  # インストール確認
│   └── build-hooks.mjs             # ランチャーを hooks/hooks.json に書き込む
├── tests/                          # node --test のテスト群
├── hooks.json                      # Antigravity 用フック定義
├── plugin.json                     # ルートプラグイン識別子
├── README.md                       # 英語ドキュメント
├── README.ko.md                    # 韓国語ドキュメント
├── README.zh.md                    # 中国語ドキュメント
├── README.ja.md                    # 日本語ドキュメント
└── README.es.md                    # スペイン語ドキュメント
```
