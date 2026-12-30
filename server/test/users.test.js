import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

process.env.SESSION_SECRET ??= 'test-secret';

const { app } = await import('../index.js');
import { db } from '../db.js';
import { hashPassword } from '../password.js';

let server;
let baseUrl;

function extractCookie(res) {
  const raw = res.headers.get('set-cookie');
  return raw ? raw.split(';')[0] : null;
}

describe('GET /api/users', () => {
  before(async () => {
    await new Promise((resolve) => {
      server = http.createServer(app);
      server.listen(0, () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  beforeEach(async () => {
    db.exec('DELETE FROM loans; DELETE FROM items; DELETE FROM categories; DELETE FROM users;');
    const userHash = await hashPassword('userpass');
    const adminHash = await hashPassword('adminpass');
    db.prepare(
      'INSERT INTO users (name, email, department, role, password_hash) VALUES (?, ?, ?, ?, ?)'
    ).run('一般社員', 'user@example.com', '開発部', 'user', userHash);
    db.prepare(
      'INSERT INTO users (name, email, department, role, password_hash) VALUES (?, ?, ?, ?, ?)'
    ).run('管理者', 'admin@example.com', '総務部', 'admin', adminHash);
  });

  it('未ログインの場合は 401 を返す', async () => {
    const res = await fetch(`${baseUrl}/api/users`);
    assert.equal(res.status, 401);
  });

  it('一般ユーザーの場合は 403 を返す', async () => {
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'user@example.com', password: 'userpass' }),
    });
    const cookie = extractCookie(loginRes);

    const res = await fetch(`${baseUrl}/api/users`, {
      headers: { Cookie: cookie },
    });
    assert.equal(res.status, 403);
  });

  it('管理者の場合は 200 と社員一覧を返し、password_hash を含まない', async () => {
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@example.com', password: 'adminpass' }),
    });
    const cookie = extractCookie(loginRes);

    const res = await fetch(`${baseUrl}/api/users`, {
      headers: { Cookie: cookie },
    });
    assert.equal(res.status, 200);

    const body = await res.json();
    assert.equal(body.length, 2);
    for (const u of body) {
      assert.equal('password_hash' in u, false);
      assert.ok(u.id);
      assert.ok(u.name);
      assert.ok(u.email);
      assert.ok(u.department);
      assert.ok(u.role);
    }
  });
});
