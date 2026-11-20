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
- [Universal Action Fail-Fast とガードフック](#universal-action-fail-fast-とガードフック)
- [証拠優先の検証 (`watugonnado-verify`)](#証拠優先の検証-watugonnado-verify)
- [認識論的レポート規則](#認識論的レポート規則)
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

- **`Step-by-Step`（デフォルト）**:
  1. まず読み取り専用の偵察を行います。
  2. 現在のステップを `In progress` とした完全な Todo チェックリストを提示します。
  3. 予定している具体的な操作と影響範囲を説明し、状態を変更する各ステップの前にユーザーの明示的な承認を待ちます。
- **`Continuous`（オプトイン）**:
  - ユーザーが *"run continuously"*、*"auto"*、*"연속 진행"*、*"끝까지 해줘"* などを指示すると有効になります。
  - ヘッダーを `Mode: Continuous` に切り替え、フェーズ遷移ごとに更新したチェックリストを表示しながら順次実行します。
  - `Blocked` の発生、バックトラックが必要な状況、またはスコープ外の破壊的操作に直面した場合のみ停止します。
- **`Autopilot`（エージェント間協調 / オプトイン）**:
  - エージェント同士の協調作業（サブエージェント委譲、マルチエージェントワークフロー、スワーム、ピアターミナル）またはユーザーの *"autopilot"*、*"agent-to-agent"*、*"자동 주행"*、*"오토파일럿"*、*"에이전트끼리"* 指示で有効になります。
  - **範囲内の自己修復（停止しない）**: 回復可能なツール/ビルド/テスト失敗、`Revised` による自己バックトラック、単一サブエージェント失敗（失敗回数を引き継いで再割り当て）、`Verify & Prove` の初回 `FAIL` では停止せず、元の合格基準のまま修正・再検証します。
  - **操作単位の遮断と全体停止の分離**: 未承認の危険操作のみ実行前に遮断し、安全な認可済み代替経路があれば継続します。ユーザーからの直接停止・中止指示は最優先です。
  - **5 つのハードストップ条件**:
    1. **スコープ外・未承認の破壊的操作**: 指定範囲外の変更や、安全な代替経路がない範囲内の破壊的操作（`git reset --hard`、`git push --force` 等。外部変更のタイムアウト時は反映確認を優先）。
    2. **セキュリティ・認証情報・権限境界**: シークレット露出や認証/サンドボックス回避は初回試行前に遮断し、権限不足は認可済み手段で解決できず人間の承認のみが残った場合に停止（生シークレットの要求・記録は禁止）。
    3. **無限ループ・デッドロック遮断器（事象あたり `N=3`）**: 同一必須ステップ・操作で成功しないまま事象あたり `N=3` 回失敗（初回 1 回 + 修復失敗 2 回、または新しい仮説がない場合。成功時は `0` にリセットされ累積上限なし、未解決回数は再割り当て・`Revised` でも引継ぎ）、あるいは解消不能な循環待機デッドロック時に停止。
    4. **核心目標の矛盾・代替不能な必須原本の欠如**: 範囲探索後も代替不能な必須ソースが欠如しているか、要件衝突により合格基準が反転してユーザー判断を代行せざるを得ない場合に停止。
    5. **監査証跡・共有セッション状態の破損**: 一時的なロック競合（待機再確認）と、最新状態・書き込み権限・中断マーカー有効性を判定できない実破損（`stateCorrupted` 等）を分離し、実破損時は共有する全エージェントの変更を停止（ロック強制削除は禁止）。

---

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
4. **無害なプローブ除外と実行の強制停止**:
   - 非連結の単一プローブコマンド（`grep`、`rg`、`findstr`、`select-string`、`test-path`、`where`、`which`、`test -e/-f/-d`、`git diff --quiet`）の終了コード `1` は厳格な `fail-fast` 指定がない限り失敗回数に含めません。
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
│   └── watugonnado-guard.mjs       # クロスハーネス Fail-Fast ガードスクリプト (Node.js)
├── rules/
│   └── AGENTS.md                   # ワークフロー・監査証跡・Fail-Fast・応答規則
├── skills/
│   ├── watugonnado/
│   │   └── SKILL.md                # メインスペルデッキルーターおよび永続 Todo スキル
│   └── watugonnado-verify/
│       └── SKILL.md                # 必須 4 段階証拠優先検証スキル
├── hooks.json                      # Antigravity 用フック定義
├── plugin.json                     # ルートプラグイン識別子
├── README.md                       # 英語ドキュメント
├── README.ko.md                    # 韓国語ドキュメント
├── README.zh.md                    # 中国語ドキュメント
├── README.ja.md                    # 日本語ドキュメント
└── README.es.md                    # スペイン語ドキュメント
```
