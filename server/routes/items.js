import { Router } from 'express';
import { db } from '../db.js';
import { requireLogin, requireAdmin } from '../middleware/auth.js';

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

function validateItemInput(body, { requireCode = false } = {}) {
  const details = [];
  const data = body && typeof body === 'object' ? body : {};

  let code;
  if (requireCode) {
    code = typeof data.code === 'string' ? data.code : '';
    if (!/^[A-Z]{2,4}-[0-9]{4}$/.test(code)) {
      details.push({
        field: 'code',
        message: '備品コードは「英大文字2〜4文字-数字4桁」で入力してください',
      });
    }
  }

  const trimmedName = typeof data.name === 'string' ? data.name.trim() : '';
  if (trimmedName.length < 1 || trimmedName.length > 50) {
    details.push({
      field: 'name',
      message: '備品名は1〜50文字で入力してください',
    });
  }

  const categoryId = parsePositiveInt(data.category_id);
  const categoryExists =
    categoryId !== null &&
    Boolean(db.prepare('SELECT 1 FROM categories WHERE id = ?').get(categoryId));
  if (!categoryExists) {
    details.push({
      field: 'category_id',
      message: 'カテゴリを選択してください',
    });
  }

  let location = null;
  if (data.location !== undefined && data.location !== null) {
    if (typeof data.location !== 'string' || data.location.length > 50) {
      details.push({
        field: 'location',
        message: '保管場所は50文字以内で入力してください',
      });
    } else {
      location = data.location;
    }
  }

  let note = null;
  if (data.note !== undefined && data.note !== null) {
    if (typeof data.note !== 'string' || data.note.length > 200) {
      details.push({
        field: 'note',
        message: '備考は200文字以内で入力してください',
      });
    } else {
      note = data.note;
    }
  }

  return {
    details,
    values: {
      code,
      name: trimmedName,
      category_id: categoryId,
      location,
      note,
    },
  };
}

function escapeLike(value) {
  return value.replace(/[\\%_]/g, '\\$&');
}

const VALID_STATUSES = new Set(['available', 'lent', 'retired']);

// 備品一覧（検索・ページング対応）
router.get('/', requireLogin, (req, res) => {
  const details = [];
  const conditions = [];
  const params = [];

  const rawKeyword = typeof req.query.keyword === 'string' ? req.query.keyword.trim() : '';
  if (rawKeyword.length > 0) {
    const pattern = `%${escapeLike(rawKeyword)}%`;
    conditions.push("(i.name LIKE ? ESCAPE '\\' OR i.code LIKE ? ESCAPE '\\' OR COALESCE(i.location, '') LIKE ? ESCAPE '\\')");
    params.push(pattern, pattern, pattern);
  }

  if (req.query.category_id !== undefined && req.query.category_id !== '') {
    const categoryId = parsePositiveInt(req.query.category_id);
    if (categoryId === null) {
      details.push({
        field: 'category_id',
        message: 'カテゴリIDは正の整数で指定してください',
      });
    } else {
      conditions.push('i.category_id = ?');
      params.push(categoryId);
    }
  }

  if (req.query.status !== undefined && req.query.status !== '') {
    const status = String(req.query.status);
    if (!VALID_STATUSES.has(status)) {
      details.push({
        field: 'status',
        message: '状態は available, lent, retired のいずれかを指定してください',
      });
    } else {
      conditions.push('i.status = ?');
      params.push(status);
    }
  } else {
    conditions.push("i.status != 'retired'");
  }

  let page = 1;
  if (req.query.page !== undefined && req.query.page !== '') {
    const parsedPage = parsePositiveInt(req.query.page);
    if (parsedPage === null) {
      details.push({
        field: 'page',
        message: 'ページ番号は1以上の整数で指定してください',
      });
    } else {
      page = parsedPage;
    }
  }

  let perPage = 20;
  if (req.query.per_page !== undefined && req.query.per_page !== '') {
    const parsedPerPage = parsePositiveInt(req.query.per_page);
    if (parsedPerPage === null) {
      details.push({
        field: 'per_page',
        message: '1ページあたりの件数は1以上の整数で指定してください',
      });
    } else {
      perPage = Math.min(parsedPerPage, 50);
    }
  }

  if (details.length > 0) {
    return sendError(res, 400, 'VALIDATION_ERROR', '入力内容に誤りがあります', details);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const countRow = db
    .prepare(`SELECT COUNT(*) AS total FROM items i ${whereClause}`)
    .get(...params);
  const total = countRow ? countRow.total : 0;
  const totalPages = total === 0 ? 0 : Math.ceil(total / perPage);
  const offset = (page - 1) * perPage;

  const items = db
    .prepare(
      `SELECT i.id, i.code, i.name, i.category_id, c.name AS category_name, i.status, i.location, i.note
       FROM items i
       JOIN categories c ON i.category_id = c.id
       ${whereClause}
       ORDER BY i.id ASC
       LIMIT ? OFFSET ?`
    )
    .all(...params, perPage, offset);

  res.status(200).json({
    items,
    total,
    page,
    total_pages: totalPages,
  });
});

// 備品詳細
router.get('/:id', requireLogin, (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (id === null) {
    return sendError(res, 404, 'NOT_FOUND', '指定された備品は存在しません');
  }

  const item = db
    .prepare(
      `SELECT i.id, i.code, i.name, i.category_id, c.name AS category_name, i.status, i.location, i.note
       FROM items i
       JOIN categories c ON i.category_id = c.id
       WHERE i.id = ?`
    )
    .get(id);

  if (!item) {
    return sendError(res, 404, 'NOT_FOUND', '指定された備品は存在しません');
  }

  if (item.status === 'lent') {
    const loan = db
      .prepare(
        `SELECT l.id AS loan_id, u.name AS borrower_name, l.due_date
         FROM loans l
         JOIN users u ON l.user_id = u.id
         WHERE l.item_id = ? AND l.returned_at IS NULL
         ORDER BY l.id DESC
         LIMIT 1`
      )
      .get(id);
    if (loan) {
      item.loan_id = loan.loan_id;
      item.borrower_name = loan.borrower_name;
      item.due_date = loan.due_date;
    }
  }

  return res.status(200).json({ item });
});

// 備品登録
router.post('/', requireLogin, requireAdmin, (req, res) => {
  const { details, values } = validateItemInput(req.body, { requireCode: true });
  if (details.length > 0) {
    return sendError(res, 400, 'VALIDATION_ERROR', '入力内容に誤りがあります', details);
  }

  const existing = db.prepare('SELECT 1 FROM items WHERE code = ?').get(values.code);
  if (existing) {
    return sendError(res, 409, 'CONFLICT', 'この備品コードはすでに使われています');
  }

  const result = db
    .prepare(
      `INSERT INTO items (code, name, category_id, location, note)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(values.code, values.name, values.category_id, values.location, values.note);

  const item = db
    .prepare(
      `SELECT i.id, i.code, i.name, i.category_id, c.name AS category_name, i.status, i.location, i.note
       FROM items i
       JOIN categories c ON i.category_id = c.id
       WHERE i.id = ?`
    )
    .get(result.lastInsertRowid);

  return res.status(201).json({ item });
});

// 備品更新
router.put('/:id', requireLogin, requireAdmin, (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (id === null) {
    return sendError(res, 404, 'NOT_FOUND', '指定された備品は存在しません');
  }

  const existing = db.prepare('SELECT id FROM items WHERE id = ?').get(id);
  if (!existing) {
    return sendError(res, 404, 'NOT_FOUND', '指定された備品は存在しません');
  }

  const { details, values } = validateItemInput(req.body, { requireCode: false });
  if (details.length > 0) {
    return sendError(res, 400, 'VALIDATION_ERROR', '入力内容に誤りがあります', details);
  }

  db.prepare(
    `UPDATE items
     SET name = ?, category_id = ?, location = ?, note = ?
     WHERE id = ?`
  ).run(values.name, values.category_id, values.location, values.note, id);

  const item = db
    .prepare(
      `SELECT i.id, i.code, i.name, i.category_id, c.name AS category_name, i.status, i.location, i.note
       FROM items i
       JOIN categories c ON i.category_id = c.id
       WHERE i.id = ?`
    )
    .get(id);

  return res.status(200).json({ item });
});

// 備品廃棄
router.delete('/:id', requireLogin, requireAdmin, (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (id === null) {
    return sendError(res, 404, 'NOT_FOUND', '指定された備品は存在しません');
  }

  const existing = db.prepare('SELECT id, status FROM items WHERE id = ?').get(id);
  if (!existing) {
    return sendError(res, 404, 'NOT_FOUND', '指定された備品は存在しません');
  }

  if (existing.status === 'lent') {
    return sendError(res, 409, 'CONFLICT', '貸出中の備品は廃棄できません');
  }

  db.prepare("UPDATE items SET status = 'retired' WHERE id = ?").run(id);
  return res.status(204).send();
});

export default router;
