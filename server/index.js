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

app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});
