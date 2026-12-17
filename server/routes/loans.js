import { Router } from 'express';
import { db } from '../db.js';

const router = Router();

function parsePositiveInt(value) {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function sendError(res, status, code, message, details) {
  const error = { code, message };
  if (details !== undefined) {
    error.details = details;
  }
  return res.status(status).json({ error });
}

function getJstTodayYmd() {
  const now = new Date();
  const jst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  return jst.toISOString().slice(0, 10);
}

function addDaysYmd(ymd, days) {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function isValidYmd(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() + 1 === m &&
    dt.getUTCDate() === d
  );
}

// 貸出登録
router.post('/', (req, res) => {
  const data = req.body && typeof req.body === 'object' ? req.body : {};
  const details = [];

  const itemId = parsePositiveInt(data.item_id);
  const userId = parsePositiveInt(data.user_id);
  if (itemId === null || userId === null) {
    details.push({
      field: itemId === null ? 'item_id' : 'user_id',
      message: '備品と社員を指定してください',
    });
  }

  const todayJst = getJstTodayYmd();
  const minDueDate = addDaysYmd(todayJst, 1);
  const maxDueDate = addDaysYmd(todayJst, 14);
  const dueDate = data.due_date;

  if (!isValidYmd(dueDate) || dueDate < minDueDate || dueDate > maxDueDate) {
    details.push({
      field: 'due_date',
      message: '返却予定日は翌日から14日後までの日付を指定してください',
    });
  }

  if (details.length > 0) {
    return sendError(
      res,
      400,
      'VALIDATION_ERROR',
      '入力内容に誤りがあります',
      details
    );
  }

  const item = db
    .prepare('SELECT id, status FROM items WHERE id = ?')
    .get(itemId);
  if (!item) {
    return sendError(res, 404, 'NOT_FOUND', '指定された備品は存在しません');
  }

  const user = db.prepare('SELECT id FROM users WHERE id = ?').get(userId);
  if (!user) {
    return sendError(res, 404, 'NOT_FOUND', '指定された社員は存在しません');
  }

  if (item.status !== 'available') {
    return sendError(
      res,
      409,
      'CONFLICT',
      'この備品は現在貸し出しできません'
    );
  }

  const activeLoans = db
    .prepare(
      'SELECT COUNT(*) AS count FROM loans WHERE user_id = ? AND returned_at IS NULL'
    )
    .get(userId);
  if (activeLoans.count >= 3) {
    return sendError(
      res,
      409,
      'CONFLICT',
      '貸出上限（3点）に達しています'
    );
  }

  try {
    db.exec('BEGIN');
    const insertResult = db
      .prepare('INSERT INTO loans (item_id, user_id, due_date) VALUES (?, ?, ?)')
      .run(itemId, userId, dueDate);
    db.prepare("UPDATE items SET status = 'lent' WHERE id = ?").run(itemId);
    db.exec('COMMIT');

    const loan = db
      .prepare(
        'SELECT id, item_id, user_id, lent_at, due_date, returned_at FROM loans WHERE id = ?'
      )
      .get(Number(insertResult.lastInsertRowid));

    return res.status(201).json({ loan });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback error
    }
    console.error(err);
    return sendError(
      res,
      500,
      'INTERNAL_ERROR',
      'サーバーでエラーが発生しました'
    );
  }
});

// 返却登録
router.post('/:id/return', (req, res) => {
  const loanId = parsePositiveInt(req.params.id);
  if (loanId === null) {
    return sendError(res, 404, 'NOT_FOUND', '指定された貸出は存在しません');
  }

  const loan = db
    .prepare('SELECT id, item_id, returned_at FROM loans WHERE id = ?')
    .get(loanId);
  if (!loan) {
    return sendError(res, 404, 'NOT_FOUND', '指定された貸出は存在しません');
  }

  if (loan.returned_at !== null) {
    return sendError(
      res,
      409,
      'CONFLICT',
      'この貸出はすでに返却されています'
    );
  }

  try {
    db.exec('BEGIN');
    db.prepare(
      "UPDATE loans SET returned_at = datetime('now', 'localtime') WHERE id = ?"
    ).run(loanId);
    db.prepare("UPDATE items SET status = 'available' WHERE id = ?").run(
      loan.item_id
    );
    db.exec('COMMIT');

    const updatedLoan = db
      .prepare(
        'SELECT id, item_id, user_id, lent_at, due_date, returned_at FROM loans WHERE id = ?'
      )
      .get(loanId);

    return res.status(200).json({ loan: updatedLoan });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback error
    }
    console.error(err);
    return sendError(
      res,
      500,
      'INTERNAL_ERROR',
      'サーバーでエラーが発生しました'
    );
  }
});

export default router;
