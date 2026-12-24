import { Router } from 'express';
import { db } from '../db.js';
import { requireLogin } from '../middleware/auth.js';

const router = Router();

router.get('/loans', requireLogin, (req, res) => {
  const loans = db
    .prepare(
      `
      SELECT
        l.id,
        l.item_id,
        i.code AS item_code,
        i.name AS item_name,
        c.name AS category_name,
        l.lent_at,
        l.due_date,
        l.returned_at
      FROM loans l
      JOIN items i ON i.id = l.item_id
      JOIN categories c ON c.id = i.category_id
      WHERE l.user_id = ? AND l.returned_at IS NULL
      ORDER BY l.due_date ASC, l.id ASC
      `
    )
    .all(req.session.userId);

  return res.status(200).json(loans);
});

export default router;
