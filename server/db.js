import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const dbPath = process.env.DB_PATH || path.join(import.meta.dirname, 'database.db');

export const db = new DatabaseSync(dbPath);

// SQLite ではデフォルトで外部キー制約が無効のため有効化する
db.exec('PRAGMA foreign_keys = ON;');

// テーブル作成（基本設計書 2章）
db.exec(`
  CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE
  );

  CREATE TABLE IF NOT EXISTS items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    category_id INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'lent', 'retired')),
    location TEXT,
    note TEXT,
    FOREIGN KEY (category_id) REFERENCES categories(id)
  );

  CREATE TABLE IF NOT EXISTS departments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    max_loans INTEGER NOT NULL DEFAULT 3
  );

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    department TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
    password_hash TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS loans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    item_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    lent_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    due_date TEXT NOT NULL,
    returned_at TEXT,
    FOREIGN KEY (item_id) REFERENCES items(id),
    FOREIGN KEY (user_id) REFERENCES users(id)
  );
`);

// 既存DB向けマイグレーション: items.location カラムが無ければ追加
const itemColumns = db.prepare('PRAGMA table_info(items)').all();
if (!itemColumns.some((col) => col.name === 'location')) {
  db.exec('ALTER TABLE items ADD COLUMN location TEXT;');
}

// 既存DB向けマイグレーション: 総務部の貸出上限（5点）が未登録なら追加
db.prepare('INSERT OR IGNORE INTO departments (name, max_loans) VALUES (?, ?)').run('総務部', 5);

export default db;
