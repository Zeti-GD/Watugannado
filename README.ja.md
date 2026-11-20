[English](README.md) | [한국어](README.ko.md) | [中文](README.zh.md) | [日本語](README.ja.md) | [Español](README.es.md)

# Watugonnado

**Antigravity・Claude Code・Codex 向けのクロスハーネス・エンジニアリング・ワークフロー、永続 Todo 監査証跡、Fail-Fast ガード、証拠優先検証プラグイン**

> *"急がばまず深く潜れ — 毎ターン Todo 監査証跡を可視化し、重要な操作が失敗したら即座に停止し、すべての主張に根拠ラベルを付けよ。"*

`pstack` スタイルのエンジニアリング規律に着想を得た **Watugonnado**（`v1.0.0`）は、複数の AI コーディングエージェント環境で標準化されたスペルデッキ（SpellDeck）、透明な進捗追跡、ランタイム Fail-Fast フック、反証可能な検証ゲートを強制します。

---

## 目次

- [なぜ Watugonnado なのか](#なぜ-watugonnado-なのか)
- [主な機能](#主な機能)
- [5 つの標準スペルデッキ (SpellDeck)](#5-つの標準スペルデッキ-spelldeck)
- [7 ステータスによる不変の監査証跡](#7-ステータスによる不変の監査証跡)
- [実行モード: Step-by-Step と Continuous](#実行モード-step-by-step-と-continuous)
- [Universal Action Fail-Fast とガードフック](#universal-action-fail-fast-とガードフック)
- [証拠優先の検証 (`watugonnado-verify`)](#証拠優先の検証-watugonnado-verify)
- [認識論的レポート規則](#認識論的レポート規則)
- [クロスハーネス構成とファイル一覧](#クロスハーネス構成とファイル一覧)

---

## なぜ Watugonnado なのか

AI コーディングエージェントは、計画を飛ばしたり、失敗した手順や面倒な手順を黙って削除したり、失敗するツールを盲目的に再試行したり、検証を実行せずに完了と報告したりしがちです。Watugonnado は**行動ルール・スキル**と**決定論的なフック制御**の両面からこれらを防ぎます。

1. **手順の省略を防止**: すべての複数ステップ作業は、まず標準スペルデッキ（SpellDeck）のいずれかに割り当て、最上位ステップを原文どおり Todo チェックリストへコピーして開始します。
2. **暗黙の削除を禁止**: 作業途中で項目を削除することはできません。すべての項目は 7 つの公式ステータスのいずれかで履歴に残ります。
3. **無断フォールバックを遮断**: 重要なツール、モデル呼び出し、サブエージェント委譲、コマンドが失敗した場合、ランタイムガードフック（`watugonnado-guard.mjs`）が後続処理を即座に停止させ、エージェントによる勝手な回避を防ぎます。
4. **根拠なき完了宣言を禁止**: 各スペルデッキの最後にある 2 つのステップ（`Verify & Prove` と最終整理ステップ `Clean Up & Final Review`・`Clean Up & Final Delivery`・`Clean Up & Audit Trail`）は `(Mandatory: no skip)` であり、実行証拠なしには完了にできません。

---

## 主な機能

| 機能 | 説明 |
| :--- | :--- |
| **スペルデッキルーター (`watugonnado`)** | 機能実装、バグ修正、リファクタリング、調査・ドキュメント作成、カスタム多段階オーケストレーションを標準 5 ステップへ振り分けます。 |
| **永続 Todo 表示** | 作業中は毎回の応答先頭にステータスヘッダーと完全な Markdown チェックリストを出力し、ホスト側トラッカー（`TodoWrite`、`update_plan`）とも同期します。 |
| **7 ステータス監査証跡** | `Completed`、`Skipped`、`Cancelled`、`Revised`、`In progress`、`Pending`、`Blocked` により履歴を失わずに追跡します。 |
| **デュアル実行モード** | デフォルトの `Step-by-Step`（状態変更ステップごとにユーザー承認を待機）と、オプトインの `Continuous` モードを備えています。 |
| **ランタイム Fail-Fast ガード** | Node.js スクリプト（`hooks/watugonnado-guard.mjs`）が Antigravity・Claude Code・Codex 上の失敗を検知し、次のユーザー入力までツール呼び出しを遮断します。 |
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

## 実行モード: Step-by-Step と Continuous

- **`Step-by-Step`（デフォルト）**:
  1. まず読み取り専用の偵察を行います。
  2. 現在のステップを `In progress` とした完全な Todo チェックリストを提示します。
  3. 予定している具体的な操作と影響範囲を説明し、状態を変更する各ステップの前にユーザーの明示的な承認を待ちます。
- **`Continuous`（オプトイン）**:
  - ユーザーが *"run continuously"*、*"auto"*、*"연속 진행"*、*"끝까지 해줘"* などを指示すると有効になります。
  - ヘッダーを `Mode: Continuous` に切り替え、フェーズ遷移ごとに更新したチェックリストを表示しながら順次実行します。
  - `Blocked` の発生、バックトラックが必要な状況、またはスコープ外の破壊的操作に直面した場合のみ停止します。

---

## Universal Action Fail-Fast とガードフック

Watugonnado は、ルール定義（[`rules/AGENTS.md`](./rules/AGENTS.md)）とフックスクリプト（[`hooks/watugonnado-guard.mjs`](./hooks/watugonnado-guard.mjs)）の双方で **無断フォールバック禁止 / 盲目的リトライ禁止** を徹底します。

### `watugonnado-guard.mjs` の仕組み

1. **クロスハーネス自動判定**: CLI フラグ（`--host=...`）、ペイロード形式、環境変数（`CLAUDECODE`、`CODEX_HOME` など）から `antigravity`・`claude`・`codex` を自動判別します。
2. **失敗シグナル検知**:
   - 例外対象を除くすべてのツール失敗で即座に停止（`payload.error`、`is_error`、0 以外の終了コード、構造化エラーフラグ、明示的失敗イベント）
   - ホストペイロードからのシェル終了コード判定（Codex rollout JSONL のチャンク逆方向検索による `CommandExecution` 参照を含む）およびシェルツール限定の `code`・テキストヒューリスティック
   - 権威ある終了コード `0` を伴わないシェル実行のテスト失敗出力（`N tests failed`）
   - ユーザーが明示した即停止プロンプト（`fail-fast`、`stop on fail`、`실패 시 중단` など、否定表現は除外）
3. **無害なプローブコマンドの除外**: パイプ等で連結されておらず権威ある終了コード `1` が「該当なし・不在」を意味する単一シェルコマンド（`grep`、`rg`、`findstr`、`select-string`、`test-path`、`where`、`which`、`test -e/-f/-d`、`git diff --quiet`）は、ユーザーが厳格な Fail-Fast を明示しない限り誤検知しません。純粋な出力コマンド（`echo`、`printf`、`write-output`、`write-host`）はテキストヒューリスティックのみを抑制し、実際の非ゼロ終了コードは無視しません。
4. **実行の強制停止と自動リセット**:
   - `PLUGIN_DATA`、`CLAUDE_PLUGIN_DATA`、または `os.tmpdir()/watugonnado-guard` にホスト・セッション単位で名前空間化された `.abort.json` をアトミックに記録し、`turn_id` とプロンプトハッシュ（`promptHash`）でターンを分離します。
   - **Antigravity**: `PreToolUse` で `{ decision: "deny", reason }` を返して同一ターン内の後続ツール呼び出しを即座に遮断し、`PreInvocation` / `PostInvocation` で `terminationBehavior: "terminate"` によりターンを終了させます。
   - **Claude Code・Codex**: `PostToolUse`（および Claude Code の `PostToolUseFailure`）で `{ continue: false, stopReason }` を返し、後続の `PreToolUse` を終了コード `2` でブロックします。
   - **新規ターンでの自動解除**: 次のユーザープロンプトが入力されると（`UserPromptSubmit`、または新規プロンプト / `invocationNum === 0` の `PreInvocation`）、過去ターンの遅延イベントを無視しつつ中断状態を自動的にクリアし、入力言語（英語または韓国語）に応じた停止メッセージを表示します。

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
