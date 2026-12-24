import path from 'node:path';
import { pathToFileURL } from 'node:url';
import express from 'express';
import session from 'express-session';
import healthRouter from './routes/health.js';
import categoriesRouter from './routes/categories.js';
import itemsRouter from './routes/items.js';
import loansRouter from './routes/loans.js';
import authRouter from './routes/auth.js';
import meRouter from './routes/me.js';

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

app.use('/api/health', healthRouter);
app.use('/api/categories', categoriesRouter);
app.use('/api/items', itemsRouter);
app.use('/api/loans', loansRouter);
app.use('/api/auth', authRouter);
app.use('/api/me', meRouter);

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
