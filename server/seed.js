import { existsSync } from 'node:fs';
import { db } from './db.js';
import { hashPassword } from './password.js';

const envPath = new URL('./.env', import.meta.url);
if (existsSync(envPath)) {
  process.loadEnvFile(envPath);
}

/**
 * 日本時間（JST）の日付文字列（YYYY-MM-DD）を返す
 * @param {number} daysOffset 実行日からの日数差
 * @returns {string}
 */
function jstDate(daysOffset = 0) {
  const jstMs = Date.now() + 9 * 60 * 60 * 1000 + daysOffset * 24 * 60 * 60 * 1000;
  return new Date(jstMs).toISOString().slice(0, 10);
}

/**
 * 日本時間（JST）の日時文字列（YYYY-MM-DD HH:MM:SS）を返す
 * @param {number} daysOffset 実行日からの日数差
 * @returns {string}
 */
function jstDateTime(daysOffset = 0) {
  const jstMs = Date.now() + 9 * 60 * 60 * 1000 + daysOffset * 24 * 60 * 60 * 1000;
  return new Date(jstMs).toISOString().slice(0, 19).replace('T', ' ');
}

const categories = ['ノートPC', 'モニター', 'プロジェクター', 'その他'];

// 各カテゴリ3件ずつ計12件（lent: 3件, retired: 1件, available: 8件）
const items = [
  { code: 'PC-0001', category: 'ノートPC', status: 'lent' },
  { code: 'PC-0002', category: 'ノートPC', status: 'available' },
  { code: 'PC-0003', category: 'ノートPC', status: 'available' },
  { code: 'MN-0001', category: 'モニター', status: 'lent' },
  { code: 'MN-0002', category: 'モニター', status: 'available' },
  { code: 'MN-0003', category: 'モニター', status: 'available' },
  { code: 'PJ-0001', category: 'プロジェクター', status: 'lent' },
  { code: 'PJ-0002', category: 'プロジェクター', status: 'available' },
  { code: 'PJ-0003', category: 'プロジェクター', status: 'available' },
  { code: 'OT-0001', category: 'その他', status: 'available' },
  { code: 'OT-0002', category: 'その他', status: 'available' },
  { code: 'OT-0003', category: 'その他', status: 'retired' },
];

// 管理者1名・一般社員3名
const users = [
  { name: '管理者', email: 'admin@example.com', department: '総務部', role: 'admin' },
  { name: '社員1', email: 'user1@example.com', department: '総務部', role: 'user' },
  { name: '社員2', email: 'user2@example.com', department: '開発部', role: 'user' },
  { name: '社員3', email: 'user3@example.com', department: '営業部', role: 'user' },
];

// 貸出中3件（昨日=延滞1件、今日1件、未来1件）、返却済み2件
const loans = [
  { itemCode: 'PC-0001', userEmail: 'user1@example.com', lentAt: jstDateTime(-7), dueDate: jstDate(-1), returnedAt: null },
  { itemCode: 'MN-0001', userEmail: 'user1@example.com', lentAt: jstDateTime(-3), dueDate: jstDate(0), returnedAt: null },
  { itemCode: 'PJ-0001', userEmail: 'user2@example.com', lentAt: jstDateTime(0), dueDate: jstDate(7), returnedAt: null },
  { itemCode: 'PC-0002', userEmail: 'user3@example.com', lentAt: jstDateTime(-10), dueDate: jstDate(-3), returnedAt: jstDateTime(-3) },
  { itemCode: 'MN-0002', userEmail: 'user2@example.com', lentAt: jstDateTime(-14), dueDate: jstDate(-7), returnedAt: jstDateTime(-7) },
];

const initialPassword = process.env.SEED_INITIAL_PASSWORD;
if (!initialPassword) {
  throw new Error('SEED_INITIAL_PASSWORD 環境変数が設定されていません');
}

db.exec('BEGIN;');
try {
  db.exec('DELETE FROM loans;');
  db.exec('DELETE FROM items;');
  db.exec('DELETE FROM users;');
  db.exec('DELETE FROM categories;');
  db.exec('DELETE FROM departments;');

  const hasSequence = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'sqlite_sequence'")
    .get();
  if (hasSequence) {
    db.prepare('DELETE FROM sqlite_sequence WHERE name IN (?, ?, ?, ?, ?)').run(
      'loans',
      'items',
      'users',
      'categories',
      'departments'
    );
  }

  const insertDepartment = db.prepare('INSERT INTO departments (name, max_loans) VALUES (?, ?)');
  insertDepartment.run('総務部', 5);

  const insertCategory = db.prepare('INSERT INTO categories (name) VALUES (?)');
  const categoryIds = new Map();
  for (const name of categories) {
    const res = insertCategory.run(name);
    categoryIds.set(name, Number(res.lastInsertRowid));
  }

  const insertItem = db.prepare(
    'INSERT INTO items (code, name, category_id, status, location, note) VALUES (?, ?, ?, ?, ?, ?)'
  );
  const itemIds = new Map();
  for (const item of items) {
    const res = insertItem.run(item.code, '', categoryIds.get(item.category), item.status, null, null);
    itemIds.set(item.code, Number(res.lastInsertRowid));
  }

  const insertUser = db.prepare(
    'INSERT INTO users (name, email, department, role, password_hash) VALUES (?, ?, ?, ?, ?)'
  );
  const userIds = new Map();
  for (const user of users) {
    const passwordHash = await hashPassword(initialPassword);
    const res = insertUser.run(user.name, user.email, user.department, user.role, passwordHash);
    userIds.set(user.email, Number(res.lastInsertRowid));
  }

  const insertLoan = db.prepare(
    'INSERT INTO loans (item_id, user_id, lent_at, due_date, returned_at) VALUES (?, ?, ?, ?, ?)'
  );
  for (const loan of loans) {
    insertLoan.run(
      itemIds.get(loan.itemCode),
      userIds.get(loan.userEmail),
      loan.lentAt,
      loan.dueDate,
      loan.returnedAt
    );
  }

  db.exec('COMMIT;');
  console.log('サンプルデータの投入が完了しました。');
  console.log(`categories: ${db.prepare('SELECT COUNT(*) AS count FROM categories').get().count}件`);
  console.log(`items: ${db.prepare('SELECT COUNT(*) AS count FROM items').get().count}件`);
  console.log(`users: ${db.prepare('SELECT COUNT(*) AS count FROM users').get().count}件`);
  console.log(`loans: ${db.prepare('SELECT COUNT(*) AS count FROM loans').get().count}件`);
} catch (err) {
  db.exec('ROLLBACK;');
  throw err;
}
