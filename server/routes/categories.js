import { Router } from 'express';
import { db } from '../db.js';
import { requireLogin } from '../middleware/auth.js';

const router = Router();

// カテゴリ一覧
router.get('/', requireLogin, (req, res) => {
  const categories = db.prepare('SELECT id, name FROM categories ORDER BY id ASC').all();
  res.status(200).json({ categories });
});

export default router;
