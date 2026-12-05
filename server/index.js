import express from 'express';
import session from 'express-session';
import { db } from './db.js';

const PORT = Number(process.env.PORT) || 3001;
const sessionSecret = process.env.SESSION_SECRET;

// 詳細設計書 5章: SESSION_SECRET が未設定ならサーバーを起動しない
if (!sessionSecret) {
  console.error('環境変数 SESSION_SECRET が設定されていないため、サーバーを起動できません。');
  process.exit(1);
}

/**
 * 設計書（詳細設計書 2章）のエラー形式に対応する業務エラークラス
 */
export class AppError extends Error {
  /**
   * @param {number} status HTTP ステータスコード
   * @param {string} code エラーコード
   * @param {string} message エラーメッセージ
   * @param {Array<{ field: string, message: string }>} [details] バリデーションエラー詳細
   */
  constructor(status, code, message, details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    if (details !== undefined) {
      this.details = details;
    }
  }
}

export const app = express();

// 基本ミドルウェア
app.use(express.json());
app.use(
  session({
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
    },
  })
);

// 稼働確認（基本設計書 3章）
app.get('/api/health', (req, res) => {
  db.prepare('SELECT 1').get();
  res.status(200).json({ status: 'ok' });
});

// TODO: 認証・備品・貸出・マイページ等のルートをここに追加する
// 例: app.use('/api/auth', authRouter);

// 未定義の /api/* ルートに対する 404 ハンドラ
app.use('/api', (req, res, next) => {
  next(new AppError(404, 'NOT_FOUND', '指定されたエンドポイントは存在しません'));
});

// 共通エラーハンドリングミドルウェア（詳細設計書 2章に準拠）
app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  // 不正な JSON リクエストボディのハンドリング
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: '入力内容に誤りがあります',
        details: [],
      },
    });
  }

  if (err instanceof AppError) {
    const body = {
      error: {
        code: err.code,
        message: err.message,
      },
    };
    if (err.code === 'VALIDATION_ERROR' || err.details !== undefined) {
      body.error.details = err.details ?? [];
    }
    return res.status(err.status).json(body);
  }

  // 想定外のエラーは詳細をサーバーのコンソールにのみ出力し、クライアントには固定文言を返す
  console.error(err);
  return res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'サーバーでエラーが発生しました',
    },
  });
});

app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});
