import { Router } from 'express';
import { db } from '../db.js';
import { verifyPassword } from '../password.js';
import { requireLogin } from '../middleware/auth.js';

const router = Router();

const LOGIN_FAILED_ERROR = {
  error: {
    code: 'UNAUTHORIZED',
    message: 'メールアドレスまたはパスワードが正しくありません',
  },
};

// 未登録メール時も scrypt 照合を行い、応答時間差によるアカウント有無の推測を防ぐ
const DUMMY_HASH =
  'scrypt$00000000000000000000000000000000$' + '00'.repeat(64);

router.post('/login', async (req, res, next) => {
  try {
    const data = req.body && typeof req.body === 'object' ? req.body : {};
    const email = typeof data.email === 'string' ? data.email.trim() : '';
    const password = typeof data.password === 'string' ? data.password : '';

    if (!email || !password) {
      return res.status(401).json(LOGIN_FAILED_ERROR);
    }

    const user = db
      .prepare('SELECT id, name, email, department, role, password_hash FROM users WHERE email = ?')
      .get(email);

    const targetHash = user ? user.password_hash : DUMMY_HASH;
    const ok = await verifyPassword(password, targetHash);
    if (!user || !ok) {
      return res.status(401).json(LOGIN_FAILED_ERROR);
    }

    req.session.regenerate((err) => {
      if (err) {
        return next(err);
      }
      req.session.userId = user.id;
      req.session.role = user.role;
      return res.status(200).json({
        id: user.id,
        name: user.name,
        email: user.email,
        department: user.department,
        role: user.role,
      });
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/logout', requireLogin, (req, res, next) => {
  req.session.destroy((err) => {
    if (err) {
      return next(err);
    }
    res.clearCookie('connect.sid');
    return res.status(204).end();
  });
});

router.get('/me', requireLogin, (req, res) => {
  const user = db
    .prepare('SELECT id, name, email, department, role FROM users WHERE id = ?')
    .get(req.session.userId);

  if (!user) {
    return res.status(401).json({
      error: {
        code: 'UNAUTHORIZED',
        message: 'ログインが必要です',
      },
    });
  }

  return res.status(200).json(user);
});

export default router;
