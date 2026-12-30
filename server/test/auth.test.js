import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.SESSION_SECRET ??= 'test-session-secret';
process.env.DB_PATH ??= ':memory:';

const { app } = await import('../index.js');
const { db } = await import('../db.js');
const { hashPassword } = await import('../password.js');

let server;
let baseUrl;

function extractCookie(res) {
  const setCookie = res.headers.get('set-cookie');
  return setCookie ? setCookie.split(';')[0] : '';
}

describe('認証・マイページ API（/api/auth/*, /api/me/loans）', () => {
  let user1Id;
  let user2Id;
  let catId;

  before(async () => {
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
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
    db.exec('DELETE FROM loans;');
    db.exec('DELETE FROM items;');
    db.exec('DELETE FROM users;');
    db.exec('DELETE FROM categories;');

    const catRes = db.prepare('INSERT INTO categories (name) VALUES (?)').run('ノートPC');
    catId = Number(catRes.lastInsertRowid);

    const hash1 = await hashPassword('pass1234');
    const hash2 = await hashPassword('pass5678');

    user1Id = Number(
      db
        .prepare('INSERT INTO users (name, email, department, role, password_hash) VALUES (?, ?, ?, ?, ?)')
        .run('社員1', 'user1@example.com', '開発部', 'user', hash1).lastInsertRowid
    );
    user2Id = Number(
      db
        .prepare('INSERT INTO users (name, email, department, role, password_hash) VALUES (?, ?, ?, ?, ?)')
        .run('社員2', 'user2@example.com', '総務部', 'admin', hash2).lastInsertRowid
    );

    const item1Id = Number(
      db
        .prepare('INSERT INTO items (code, name, category_id, status) VALUES (?, ?, ?, ?)')
        .run('PC-0001', 'ThinkPad', catId, 'lent').lastInsertRowid
    );
    const item2Id = Number(
      db
        .prepare('INSERT INTO items (code, name, category_id, status) VALUES (?, ?, ?, ?)')
        .run('PC-0002', 'MacBook', catId, 'lent').lastInsertRowid
    );
    const item3Id = Number(
      db
        .prepare('INSERT INTO items (code, name, category_id, status) VALUES (?, ?, ?, ?)')
        .run('PC-0003', 'Surface', catId, 'available').lastInsertRowid
    );

    // user1: 貸出中1件、返却済み1件
    db.prepare('INSERT INTO loans (item_id, user_id, lent_at, due_date, returned_at) VALUES (?, ?, ?, ?, ?)')
      .run(item1Id, user1Id, '2026-12-20 10:00:00', '2026-12-27', null);
    db.prepare('INSERT INTO loans (item_id, user_id, lent_at, due_date, returned_at) VALUES (?, ?, ?, ?, ?)')
      .run(item3Id, user1Id, '2026-12-10 10:00:00', '2026-12-17', '2026-12-15 12:00:00');
    // user2: 貸出中1件
    db.prepare('INSERT INTO loans (item_id, user_id, lent_at, due_date, returned_at) VALUES (?, ?, ?, ?, ?)')
      .run(item2Id, user2Id, '2026-12-21 10:00:00', '2026-12-28', null);
  });

  it('POST /api/auth/login: 正しい認証情報で 200 とユーザー情報（password_hash なし）を返す', async () => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'user1@example.com', password: 'pass1234' }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.id, user1Id);
    assert.equal(body.email, 'user1@example.com');
    assert.equal(body.role, 'user');
    assert.equal('password_hash' in body, false);
    assert.ok(extractCookie(res));
  });

  it('POST /api/auth/login: 存在しないメール・誤ったパスワードはどちらも 401 を返す', async () => {
    const res1 = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'nobody@example.com', password: 'pass1234' }),
    });
    assert.equal(res1.status, 401);
    const body1 = await res1.json();
    assert.equal(body1.error.message, 'メールアドレスまたはパスワードが正しくありません');

    const res2 = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'user1@example.com', password: 'wrong' }),
    });
    assert.equal(res2.status, 401);
    const body2 = await res2.json();
    assert.equal(body2.error.message, 'メールアドレスまたはパスワードが正しくありません');
  });

  it('GET /api/auth/me: 未ログインは 401、ログイン中は 200 で自分の情報を返す', async () => {
    const unauth = await fetch(`${baseUrl}/api/auth/me`);
    assert.equal(unauth.status, 401);

    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'user1@example.com', password: 'pass1234' }),
    });
    const cookie = extractCookie(loginRes);

    const meRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: cookie },
    });
    assert.equal(meRes.status, 200);
    const me = await meRes.json();
    assert.equal(me.id, user1Id);
    assert.equal(me.email, 'user1@example.com');
    assert.equal('password_hash' in me, false);
  });

  it('GET /api/me/loans: 未ログインは 401、ログイン中は自分の貸出中のみ返す', async () => {
    const unauth = await fetch(`${baseUrl}/api/me/loans`);
    assert.equal(unauth.status, 401);

    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'user1@example.com', password: 'pass1234' }),
    });
    const cookie = extractCookie(loginRes);

    const loansRes = await fetch(`${baseUrl}/api/me/loans`, {
      headers: { Cookie: cookie },
    });
    assert.equal(loansRes.status, 200);
    const loans = await loansRes.json();
    assert.equal(loans.length, 1);
    assert.equal(loans[0].item_code, 'PC-0001');
    assert.equal(loans[0].returned_at, null);
  });

  it('POST /api/auth/logout: 未ログインは 401、ログイン中は 204 を返しセッションを破棄する', async () => {
    const unauth = await fetch(`${baseUrl}/api/auth/logout`, { method: 'POST' });
    assert.equal(unauth.status, 401);

    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'user1@example.com', password: 'pass1234' }),
    });
    const cookie = extractCookie(loginRes);

    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Cookie: cookie },
    });
    assert.equal(logoutRes.status, 204);

    const meAfter = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: cookie },
    });
    assert.equal(meAfter.status, 401);
  });

  it('権限チェック: 未ログインは 401、一般社員は管理者 API で 403、/api/health は認証不要', async () => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);

    // 未ログインは 401
    assert.equal((await fetch(`${baseUrl}/api/categories`)).status, 401);
    assert.equal((await fetch(`${baseUrl}/api/items`)).status, 401);
    assert.equal((await fetch(`${baseUrl}/api/loans/overdue`)).status, 401);

    // 一般社員 (user1) でログイン
    const userLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'user1@example.com', password: 'pass1234' }),
    });
    const userCookie = extractCookie(userLogin);

    // 全員向け API は 200
    assert.equal((await fetch(`${baseUrl}/api/categories`, { headers: { Cookie: userCookie } })).status, 200);
    assert.equal((await fetch(`${baseUrl}/api/items`, { headers: { Cookie: userCookie } })).status, 200);

    // 管理者向け API は 403
    assert.equal(
      (await fetch(`${baseUrl}/api/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: userCookie },
        body: JSON.stringify({ code: 'X-1', name: 'Test', category_id: catId }),
      })).status,
      403
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/items/1`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: userCookie },
        body: JSON.stringify({ name: 'Test', category_id: catId }),
      })).status,
      403
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/items/1`, {
        method: 'DELETE',
        headers: { Cookie: userCookie },
      })).status,
      403
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/loans`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: userCookie },
        body: JSON.stringify({ item_id: 1, user_id: user1Id, due_date: '2026-12-30' }),
      })).status,
      403
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/loans/1/return`, {
        method: 'POST',
        headers: { Cookie: userCookie },
      })).status,
      403
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/loans/overdue`, {
        headers: { Cookie: userCookie },
      })).status,
      403
    );

    // 管理者 (user2) でログインすると管理者向け API にアクセス可能（200 / 201）
    const adminLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'user2@example.com', password: 'pass5678' }),
    });
    const adminCookie = extractCookie(adminLogin);
    assert.equal(
      (await fetch(`${baseUrl}/api/loans/overdue`, {
        headers: { Cookie: adminCookie },
      })).status,
      200
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ code: 'PC-9999', name: 'Admin Item', category_id: catId }),
      })).status,
      201
    );
  });
});
