import { Router } from 'express';
import { db } from '../db.js';
import { requireLogin, requireAdmin } from '../middleware/auth.js';

const router = Router();

router.get('/', requireLogin, requireAdmin, (_req, res) => {
  const users = db
    .prepare(
      'SELECT id, name, email, department, role FROM users ORDER BY id ASC'
    )
    .all();

  return res.status(200).json(users);
});

export default router;
