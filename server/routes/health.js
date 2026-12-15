import { Router } from 'express';
import { db } from '../db.js';

const router = Router();

// 稼働確認
router.get('/', (req, res) => {
  db.prepare('SELECT 1').get();
  res.status(200).json({ status: 'ok' });
});

export default router;
