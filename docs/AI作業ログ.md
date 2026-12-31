# AI 作業ログ

設計書の書式（`docs/design/サンプルデータ・結合テスト・提出物の書式.md`）に沿って、AI とのやり取りおよび確認結果を記録します。

---

### A-1 ルール・設計方針の確認（DB アクセス・bcrypt 可否）
- 渡したコンテキスト：`PROJECT_RULES.md`、`docs/design/基本設計書.md`、`docs/design/詳細設計書.md`、`docs/design/AI利用ガイドライン.md`
- プロンプト（要約）：「このプロジェクトで DB にアクセスするには？」「パスワードのハッシュ化に bcrypt を使ってもいい？」
- 自分で確認したこと：
  - DB アクセスは `node:sqlite` のみを使用し、`server/db.js` からエクスポートされた `db` を使うこと（ORM・外部 SQLite ライブラリ禁止、SQL はプレースホルダ必須） → OK
  - `bcrypt` は使用不可であり、`node:crypto` の `scrypt` + `timingSafeEqual` を用いること（指定外 npm パッケージ追加禁止） → OK
- 採用／修正／不採用：そのまま採用（実装前の仕様・制約確認）
- 学んだこと：開発着手前に `PROJECT_RULES.md` と設計書の禁止事項・標準モジュール指定を確認しておくことで、設計違反の実装を未然に防げる。

---

### A-2 課題の整理（設計書読込チェックシートの起票）
- 渡したコンテキスト：`docs/A_設計書読込チェックシート.md`、`docs/課題管理表.md`、`docs/design/詳細設計書.md`、`docs/design/サンプルデータ・結合テスト・提出物の書式.md`、`PROJECT_RULES.md`
- プロンプト（要約）：`docs/A_設計書読込チェックシート.md` の 6 で挙げた不明確点（2件）を `docs/課題管理表.md` に起票し、判断内容を記録する。
- 自分で確認したこと：
  - No.1（R-04 延滞の判定基準：翌日 0:00 JST 以降）が詳細設計書 6章および結合テスト IT-06 と整合しているか → OK
  - No.2（NF-01 パスワード保存方式：`node:crypto` の `scrypt` + `timingSafeEqual`）が詳細設計書 5章および `PROJECT_RULES.md` と整合しているか → OK
- 採用／修正／不採用：そのまま採用
- 学んだこと：要件定義書で曖昧な箇所も、詳細設計書や結合テスト項目・プロジェクトルールと照合して課題管理表に根拠付きで残すことで判断が明確になる。

---

### B-0 バックエンド土台作成（server/package.json・db.js・index.js）
- 渡したコンテキスト：`PROJECT_RULES.md`、`docs/design/基本設計書.md`、`docs/design/詳細設計書.md`、`server/package.json`
- プロンプト（要約）：`server/package.json` に `"type": "module"` を設定し、`server/db.js`（`node:sqlite` の `DatabaseSync` で接続・テーブル初期化・`db` を export）と `server/index.js`（基本ミドルウェア・`/api/health`・詳細設計書 2章に沿ったエラーハンドリング）の骨組みを作成する。
- 自分で確認したこと：
  - `node --check` で `server/db.js`・`server/index.js` の構文エラーがないこと → OK
  - `server/db.js` 読み込み時に `categories`・`items`・`users`・`loans` テーブルが作成され、`PRAGMA foreign_keys` が `1` であること → OK
  - `SESSION_SECRET` 未設定時に `node server/index.js` が終了コード `1` で起動停止すること → OK
  - HTTP 実通信テストはサンドボックス制約により未実施（ローカル起動時に確認予定）
- 採用／修正／不採用：そのまま採用
- 学んだこと：SQLite は初期状態で外部キー制約が無効のため、`db.js` で明示的に `PRAGMA foreign_keys = ON;` を設定する必要がある。

---

### B-0 / F-0 開発スクリプト・API クライアント・画面ルーティング土台作成
- 渡したコンテキスト：`PROJECT_RULES.md`、`docs/design/基本設計書.md`、`docs/design/詳細設計書.md`、`server/`、`client/`
- プロンプト（要約）：`server/package.json` の `dev` / `test` スクリプト整備、`server/.env.example` の作成、`client/vite.config.js` の `/api` プロキシ設定、`client/src/api/client.js`（エラー時に詳細設計書 2章の `error` を投げる `fetch` ラッパー）および `client/src/App.jsx`・`Layout.jsx`（画面一覧のルーティングと共通ヘッダー）を作成する。
- 自分で確認したこと：
  - `client` の `lint`（`oxlint`：0 warnings / 0 errors）および `build`（`vite build` 成功） → OK
  - `server` の `test`（`node --test`：終了コード 0） → OK
  - `client/src/api/client.js` についてモック `fetch` で 400 エラー時の `ApiError` スローおよび 204 応答時の `null` 返却を確認 → OK
- 採用／修正／不採用：そのまま採用
- 学んだこと：API クライアントで 204 No Content の空レスポンスや通信エラー・JSON エラーを共通処理にまとめておくことで、各画面コンポーネントの実装がシンプルになる。

---

### 起動確認（npm run dev のエラー原因調査と .env 作成）
- 渡したコンテキスト：`server/package.json`、`server/.env.example`、`server/index.js`、`PROJECT_RULES.md`
- プロンプト（要約）：`server` で `npm run dev` できない理由を確認し、`server/.env` を作成する。
- 自分で確認したこと：
  - `npm run dev`（`node --env-file=.env --watch index.js`）は `server/.env` が未作成だと `node: .env: not found` で失敗することを確認 → OK
  - `server/.env` を作成してランダム生成した `SESSION_SECRET` を設定し、`.gitignore` 対象であること（`git check-ignore`）および `.env` の中身を出力しないことを確認 → OK
  - `npm.cmd --prefix server run dev` で `Server listening on http://localhost:3001` まで起動することを確認（PowerShell の実行ポリシーで `npm.ps1` が制限される場合は `npm.cmd` を使用） → OK
- 採用／修正／不採用：そのまま採用
- 学んだこと：`--env-file=.env` を利用するスクリプトは `.env` の存在が必須であり、`.env` や `SESSION_SECRET` の値は Git やチャットログに含めず管理する必要がある。

---

### B-1 テーブル作成（db.js）とサンプルデータ投入（seed.js）
- 渡したコンテキスト：`PROJECT_RULES.md`、`docs/design/基本設計書.md` 2章、`docs/design/サンプルデータ・結合テスト・提出物の書式.md` 1章、`server/db.js`
- プロンプト（要約）：先回り実装を整理したうえで、基本設計書 2章をもとに `server/db.js` の `CREATE TABLE IF NOT EXISTS` を作成して生成 DDL と設計書の照合表を作成し、続けて「サンプルデータ・結合テスト・書式」1章に従って `server/seed.js` を作成・実行確認する。
- 自分で確認したこと：
  - `server/db.js` により生成された DDL（`sqlite_master`）と基本設計書 2章（4テーブル・20カラム）を照合し、すべて一致（`PRAGMA foreign_keys = 1`） → OK
  - `server/seed.js` でサンプルデータに記載のない項目を勝手に補完していた点およびハッシュ化の先回り実装を指摘・削除 → 修正を指示して OK
  - `node seed.js` を2回連続実行し、`categories: 4件`・`items: 12件`・`users: 4件`・`loans: 5件` で毎回同じ件数になることを確認 → OK
- 採用／修正／不採用：修正して採用
- 学んだこと：現在の課題段階を超える先回り実装（`db.js` の事前テーブル定義や `seed.js` の創作データ・E-1 のハッシュ化）を含めないよう範囲を限定し、生成された DDL や実行件数を毎回照合して確かめることが重要。

---

### B-2 カテゴリ・備品 CRUD API の実装と単体テスト（server/routes/・server/test/）
- 渡したコンテキスト：`PROJECT_RULES.md`、`docs/design/基本設計書.md`、`docs/design/詳細設計書.md`、`server/index.js`、`server/db.js`、`server/test/categories.test.js`
- プロンプト（要約）：`GET /api/categories`、`GET /api/items`（検索なし・`retired` を除く全件）、`GET /api/items/:id`、`POST /api/items`、`PUT /api/items/:id`、`DELETE /api/items/:id` を実装し、環境変数 `DB_PATH=:memory:` でテスト用 DB を分離したうえで `server/test/items.test.js`（7ケース）を作成し、ルートコードを `server/routes/` 配下へ分割する。
- 自分で確認したこと：
  - `node --check server/index.js` で構文エラーがないこと → OK
  - `node --test server/test/items.test.js` で 7/7 件すべてパスすること（正常系・`name` 空文字・50/51文字境界値・`code` 重複 409・貸出中廃棄 409・`retired` 除外・必須項目未指定/存在しない `category_id` 400） → OK
  - 設計書との照合：主要なステータスコード・エラーコード・エラーメッセージは設計書通りだが、`SESSION_SECRET` 未設定時の起動停止チェック（詳細設計書 5章）が未実装である点を確認 → 確認済み
- 採用／修正／不採用：修正して採用（ルートを `server/routes/health.js`・`categories.js`・`items.js` に分割し、テストケースを2件追加）
- 学んだこと：テスト用 DB を `DB_PATH=:memory:` で本番用 DB と分離することで毎回クリーンな状態でテストを実行でき、ルートファイルを `server/routes/` に分割することで見通しが良くなる。

---

### B-3 備品管理フロントエンド画面の実装（client/src/pages/・client/src/components/）
- 渡したコンテキスト：`docs/design/詳細設計書.md`（2章）、`server/routes/items.js`、`server/routes/categories.js`、`client/src/App.jsx`、`client/src/api/client.js`
- プロンプト（要約）：備品一覧・詳細・登録・編集・廃棄の画面を実装し、詳細設計書 2章のエラー表示仕様（400項目別エラー・入力値保持、404専用表示、401ログイン遷移、403/409/500/通信エラー表示）とローディング表示、廃棄時の確認ダイアログを実装する。
- 自分で確認したこと：
  - `client/src/pages/ItemsPage.jsx`（一覧）、`ItemDetailPage.jsx`（詳細・廃棄）、`ItemNewPage.jsx`（登録）、`ItemEditPage.jsx`（編集）、および共通フォーム `client/src/components/ItemForm.jsx` を実装し、`App.jsx` のルーティングに接続 → OK
  - `cd client; npm.cmd run lint`（`oxlint`）で 0 warnings / 0 errors を確認 → OK
  - `cd client; npm.cmd run build`（`vite build`）でビルド成功を確認 → OK
- 採用／修正／不採用：そのまま採用
- 学んだこと：登録・編集で共通フォーム（`ItemForm.jsx`）を切り出し、`useState` で入力値と項目別エラーを分離して管理することで、400 バリデーションエラー発生時にも入力値を消さずにエラー表示ができる。


---

### C-1 貸出・返却 API と画面の実装（server/routes/loans.js・ItemDetailPage.jsx・MyPage.jsx）
- 渡したコンテキスト：`docs/design/詳細設計書.md`（1章・2章・3章）、`server/db.js`、`server/index.js`、`server/routes/items.js`、`server/test/items.test.js`、`client/src/pages/ItemDetailPage.jsx`、`client/src/App.jsx`
- プロンプト（要約）：フェーズを「2. 実装（API とテスト）」と「3. 画面」に分けて、`POST /api/loans` と `POST /api/loans/:id/return`（`node:sqlite` の明示的 `BEGIN` / `COMMIT` / `ROLLBACK`・JST 基準の返却予定日チェック）および単体テストを作成し、続けて備品詳細画面の貸出・返却 UI とマイページ仮実装（`?userId=...`）を追加する。
- 自分で確認したこと：
  - `server/routes/loans.js` で `db.exec('BEGIN')` / `COMMIT` / `ROLLBACK` を生 SQL で明示的に実行し、例外時は必ず `ROLLBACK` して 500（`INTERNAL_ERROR`）を返すこと → OK
  - `getJstTodayYmd()` で UTC に +9時間加算して JST の「今日」を求め、サーバーのタイムゾーンに依存せず翌日（+1日）〜14日後（+14日）を判定できること → OK
  - `npm.cmd --prefix server test` で全 13 件（既存 7 件 + 貸出・返却 6 件：正常系 201、二重貸出 409、上限 2点→201/3点→409、返却予定日境界値、返却 200/再返却 409、トリガーを用いたロールバック確認）がパスすること → OK
  - `npm.cmd --prefix client run lint`（0 warnings / 0 errors）および `npm.cmd --prefix client run build`（成功） → OK
  - ロジック整理メモとの照合：`POST /api/loans/:id/return` の `id` 不正時はメモ上「400」だが、既存 `items.js`（`GET /api/items/:id`）の規約に合わせて「404」で実装している点を確認 → 確認済み
- 採用／修正／不採用：そのまま採用（`GET /api/items/:id` に `loan_id` を追加して返却ボタンと連携）
- 学んだこと：`toISOString()` は常に UTC で文字列化されるため、+9時間加算してから日付部分を取り出すことでタイムゾーン非依存の JST 判定ができ、また SQLite のトリガーを使えばアプリコードを書き換えずにトランザクションのロールバックを安全に検証できる。

---

### D-1 検索・ページングと延滞一覧の実装（server/routes/items.js・loans.js・ItemsPage.jsx・OverduePage.jsx）
- 渡したコンテキスト：`docs/design/詳細設計書.md`（4章・6章）、`server/routes/items.js`、`server/routes/loans.js`、`server/test/items.test.js`、`server/test/loans.test.js`、`client/src/pages/ItemsPage.jsx`、`client/src/App.jsx`
- プロンプト（要約）：`GET /api/items` に詳細設計書 4章の検索条件（`keyword`・`category_id`・`status`）とページング（`page`・`per_page`）を追加し、備品一覧画面に検索フォームとページ切り替えを実装する。続けて `GET /api/loans/overdue`（詳細設計書 6章）と延滞一覧画面（`OverduePage.jsx`）を実装する。
- 自分で確認したこと：
  - `GET /api/items` で条件に応じた `WHERE` 句の形のみを組み立て、すべての検索値・`LIMIT`・`OFFSET` をプレースホルダ（`?`）で渡していること、`LIKE` 検索で `\`・`%`・`_` を `ESCAPE '\'` でエスケープしていること → OK
  - `status=unknown` や不正な `category_id` で 400（`VALIDATION_ERROR`）、`per_page=1000` で上限 50件に丸められること → OK
  - `GET /api/loans/overdue` で `returned_at IS NULL AND due_date < 今日(JST)` を条件にし、期限日当日（今日）や返却済みが除外され、昨日以前の延滞のみが延滞日数の多い順で返ること → OK
  - `node --test server/test/loans.test.js server/test/items.test.js` で全 16 件がパス、`npm.cmd --prefix client run build` が成功すること → OK
- 採用／修正／不採用：そのまま採用
- 学んだこと：`LIKE` 検索では `%` や `_` をエスケープして `ESCAPE '\'` を指定することでワイルドカード解釈を防げ、またプレースホルダを使うことで `' OR '1'='1` のような入力も単なる検索文字列として安全に扱える。

---

### E-1 認証・権限管理とマイページの実装（server/password.js・middleware/auth.js・routes/auth.js・routes/me.js・client/src/pages/LoginPage.jsx・MyPage.jsx）
- 渡したコンテキスト：`docs/design/詳細設計書.md`（5章）、`docs/design/基本設計書.md`（3章・4章）、`server/seed.js`、`server/index.js`、`server/routes/*.js`、`client/src/App.jsx`、`client/src/Layout.jsx`、`client/src/pages/ItemDetailPage.jsx`、`client/src/pages/MyPage.jsx`
- プロンプト（要約）：詳細設計書 5章の方式でパスワードのハッシュ化・照合関数と単体テストを作成し、`seed.js` を修正する。続けて `/api/auth/login`・`logout`・`me` と `/api/me/loans`、および `requireLogin`・`requireAdmin` ミドルウェアを実装して全 API に適用し、フロントエンドのログイン画面・未ログイン時リダイレクト・権限制御・マイページを実装する。
- 自分で確認したこと：
  - `server/password.js` で `node:crypto` の `scrypt`（ソルト 16 バイト・鍵長 64 バイト、`scrypt$<ソルト16進>$<ハッシュ16進>`）と `crypto.timingSafeEqual` による照合を実装し、`server/test/password.test.js` の 6 件がパスすること → OK
  - `POST /api/auth/login` でメール未存在・パスワード不一致のいずれも 401「メールアドレスまたはパスワードが正しくありません」を返し、成功時は `req.session.regenerate` でセッション ID を再生成し、`password_hash` をレスポンスに含めないこと → OK
  - `requireLogin`（401）・`requireAdmin`（403）を基本設計書 3章の権限表どおり全 API に適用し、`node --test` で全 28 件（`auth.test.js` 6件、`password.test.js` 6件、`items.test.js` 9件、`loans.test.js` 7件）がパスすること → OK
  - `auth.test.js` に `DB_PATH ??= ':memory:'` が抜けていたためテスト実行で `database.db` が上書きされた事象を修正し、`node seed.js` を再実行して復旧したこと → OK
  - `client` で `vite build` がエラーなく完了すること → OK
- 採用／修正／不採用：そのまま採用（テスト用 DB 分離のため `auth.test.js` に `DB_PATH ??= ':memory:'` を追記）
- 学んだこと：テストファイルで `app` や `db` をインポートする前に `process.env.DB_PATH ??= ':memory:'` を設定しておかないと、テスト実行のたびに開発用 `database.db` が上書きされてログインできなくなる。
---
### F-1 セキュリティレビューを行う（docs/コードレビュー記録.md・server/index.js）
- 渡したコンテキスト：`docs/コードレビュー記録.md`、`server/index.js`、`server/routes/*.js`、`client/src/`
- プロンプト（要約）：`docs/コードレビュー記録.md` の 8 項目（入力チェック・SQL インジェクション・XSS・認証・認可・情報漏えい・秘密情報・npm audit）について、`Select-String` による全件検索や `npm audit` の結果をもとにレビューを行い、不足しているセキュリティ対策があれば修正して全テストを再実行する。
- 自分で確認したこと：
  - 入力チェック・SQL インジェクション（`?` プレースホルダ使用）・XSS（危険な HTML 埋め込みなし）・認証（`scrypt`、`req.session.regenerate`、`httpOnly: true, sameSite: 'lax'`）・認可（`requireLogin` / `requireAdmin`）・情報漏えい（`password_hash` 除外、スタックトレース非返却）・秘密情報（`.env` 管理、`Git` 除外）・`npm audit`（0 vulnerabilities）の 8 項目がすべて OK であること → OK
  - `server/index.js` に `app.disable('x-powered-by')`、`X-Content-Type-Options: nosniff`、`X-Frame-Options: DENY`、`cookie.secure: process.env.NODE_ENV === 'production'` を追加 → OK
  - `npm.cmd --prefix server test` で全 31 件（5 スイート）がパスすること（失敗 0 件） → OK
- 採用／修正／不採用：そのまま採用
- 学んだこと：機能実装後のセキュリティレビューで `Select-String` 等による網羅的な確認とセキュリティヘッダ・Cookie 属性の補強を行うことで、見落としを防げる。
---
### F-2 変更依頼（CR-01 / CR-02）の影響調査・設計・実装・テスト
- 渡したコンテキスト：`docs/変更設計書.md`、`docs/design/詳細設計書.md`、`server/`、`client/src/`
- プロンプト（要約）：CR-01（備品に「保管場所」0〜50文字・任意を追加し、一覧・詳細・登録・編集・キーワード検索に対応）および CR-02（同時貸出上限を部署ごとに変更：総務部5点、それ以外3点）について、影響範囲調査・設計案の比較検討（`departments` テーブル新設の案Bを採用）を行い、バックエンド・フロントエンド・テストを実装する。
- 自分で確認したこと：
  - `server/db.js` に `items.location`（既存DB向け `ALTER TABLE` マイグレーション含む）および `departments` テーブルを追加し、`server/seed.js` に初期部署データ（`総務部: 5`）を投入 → OK
  - `server/routes/items.js` に `location` のバリデーション（0〜50文字）・CRUD・キーワード検索を追加、`server/routes/loans.js` で `departments` テーブル参照による上限判定（未登録部署はデフォルト3点）を実装 → OK
  - `client/src/components/ItemForm.jsx`・`ItemsPage.jsx`・`ItemDetailPage.jsx` に「保管場所」の入力・表示・検索プレースホルダーを追加 → OK
  - `server/test/items.test.js`（CR-01）および `server/test/loans.test.js`（CR-02）にテストを追加し、`node --test test/*.test.js` で全 33件（5スイート）がパスすることを確認 → OK
- 採用／修正／不採用：そのまま採用（CR-02 は拡張性・管理性を考慮し `departments` テーブル新設の案Bを採用）
- 学んだこと：新仕様の追加時は、影響範囲調査表（テーブル・API・画面・テスト・設計書）を先に整理し、既存のテスト（例：デフォルト上限3点のテスト）が壊れないことも含めて回帰テストで確認することが重要。
---
### F-3 結合テスト・障害検証・修正（server/seed.js・client/src/App.jsx・server/test/loans.test.js・docs/）
- 渡したコンテキスト：`server/seed.js`、`client/src/App.jsx`、`client/src/pages/OverduePage.jsx`、`client/src/components/ItemForm.jsx`、`server/routes/items.js`、`server/routes/loans.js`、`docs/結合テスト結果.md`、`docs/障害管理表.md`
- プロンプト（要約）：`node seed.js` 実行時に `.env` から `SEED_INITIAL_PASSWORD` を読み込むように修正。結合テスト IT-07（一般社員が管理者用画面を開いた際のリダイレクト問題）および他の管理者用画面の 403/409 エラー表示を修正。障害管理表（BR-01〜BR-04）の検証とテスト追加を行い、すべて「再現せず」でクローズする。
- 自分で確認したこと：
  - `server/seed.js` に `process.loadEnvFile()` を追加し、`.env` から `SEED_INITIAL_PASSWORD` を読み込んでシードできること → OK
  - `client/src/App.jsx` の `/overdue`・`/items/new`・`/items/:id/edit` から `isAdmin` によるリダイレクトを外し、一般社員が開いた際に各画面で API の 403/409 メッセージが画面上部に表示されること（`npm.cmd run build` 成功） → OK
  - `server/test/loans.test.js` に BR-02（JST 朝8時＝UTC 前日23時での延滞抽出）のテストを追加し、`node --test` で全 34件がパスすること → OK
  - `docs/障害管理表.md` に BR-01〜BR-04 の検証結果と根拠を記載し、`docs/結合テスト結果.md` に IT-07 が単体テストで再現しなかった理由を追記 → OK
- 採用／修正／不採用：そのまま採用
- 学んだこと：API 単体テストが通っていても、フロントエンドのルーティングガード（リダイレクト）によって API が呼ばれず結合テストで初めて露見する不具合があるため、画面と API を通した結合テストが重要。
