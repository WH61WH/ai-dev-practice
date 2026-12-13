import path from 'node:path';
import { pathToFileURL } from 'node:url';
import express from 'express';
import session from 'express-session';
import { db } from './db.js';

const PORT = Number(process.env.PORT) || 3001;

export const app = express();

app.use(express.json());
app.use(
  session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
    },
  })
);

// 稼働確認
app.get('/api/health', (req, res) => {
  db.prepare('SELECT 1').get();
  res.status(200).json({ status: 'ok' });
});

// カテゴリ一覧
app.get('/api/categories', (req, res) => {
  const categories = db.prepare('SELECT id, name FROM categories ORDER BY id ASC').all();
  res.status(200).json({ categories });
});

// 共通エラーハンドラ（500 応答）
app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  console.error(err);
  return res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'サーバーでエラーが発生しました',
    },
  });
});

const isEntryPoint =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isEntryPoint) {
  app.listen(PORT, () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}
