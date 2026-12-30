import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';

process.env.SESSION_SECRET ??= 'test-only-secret';
process.env.DB_PATH ??= ':memory:';

const { app } = await import('../index.js');
const { db } = await import('../db.js');
const { hashPassword } = await import('../password.js');

describe('備品 API（POST /api/items, DELETE /api/items/:id）', () => {
  let server;
  let baseUrl;
  let categoryId;
  let adminCookie;

  function authFetch(url, options = {}) {
    const headers = { ...options.headers, Cookie: adminCookie };
    return fetch(url, { ...options, headers });
  }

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
    await new Promise((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  beforeEach(async () => {
    db.exec('DELETE FROM loans; DELETE FROM items; DELETE FROM users; DELETE FROM categories;');
    const result = db.prepare('INSERT INTO categories (name) VALUES (?)').run('PC');
    categoryId = Number(result.lastInsertRowid);
    const hash = await hashPassword('adminpass');
    db.prepare('INSERT INTO users (name, email, department, role, password_hash) VALUES (?, ?, ?, ?, ?)')
      .run('管理者', 'admin@example.com', '総務部', 'admin', hash);
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@example.com', password: 'adminpass' }),
    });
    adminCookie = loginRes.headers.get('set-cookie').split(';')[0];
  });

  it('No.1 POST /api/items: 必須項目をすべて指定すると 201 を返す（正常系）', async () => {
    const res = await authFetch(`${baseUrl}/api/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: 'PC-0001',
        name: 'ThinkPad X1 Carbon',
        category_id: categoryId,
      }),
    });
    const body = await res.json();

    assert.equal(res.status, 201);
    assert.equal(body.item.code, 'PC-0001');
    assert.equal(body.item.name, 'ThinkPad X1 Carbon');
    assert.equal(body.item.category_id, categoryId);
    assert.equal(body.item.status, 'available');
  });

  it('No.2 POST /api/items: name が空の場合は 400 と所定のエラーメッセージを返す（異常系）', async () => {
    const res = await authFetch(`${baseUrl}/api/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: 'PC-0002',
        name: '   ',
        category_id: categoryId,
      }),
    });
    const body = await res.json();

    assert.equal(res.status, 400);
    assert.deepEqual(body, {
      error: {
        code: 'VALIDATION_ERROR',
        message: '入力内容に誤りがあります',
        details: [
          {
            field: 'name',
            message: '備品名は1〜50文字で入力してください',
          },
        ],
      },
    });
  });

  it('No.3 POST /api/items: name が 50 文字なら 201、51 文字なら 400 を返す（境界値）', async () => {
    const name50 = 'あ'.repeat(50);
    const res50 = await authFetch(`${baseUrl}/api/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: 'PC-0003',
        name: name50,
        category_id: categoryId,
      }),
    });
    assert.equal(res50.status, 201);

    const name51 = 'あ'.repeat(51);
    const res51 = await authFetch(`${baseUrl}/api/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: 'PC-0004',
        name: name51,
        category_id: categoryId,
      }),
    });
    const body51 = await res51.json();

    assert.equal(res51.status, 400);
    assert.equal(body51.error.code, 'VALIDATION_ERROR');
    assert.deepEqual(body51.error.details, [
      {
        field: 'name',
        message: '備品名は1〜50文字で入力してください',
      },
    ]);
  });

  it('No.4 POST /api/items: 同じ code を登録すると 409 を返す（異常系）', async () => {
    db.prepare('INSERT INTO items (code, name, category_id) VALUES (?, ?, ?)').run(
      'PC-0005',
      '既存PC',
      categoryId
    );

    const res = await authFetch(`${baseUrl}/api/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: 'PC-0005',
        name: '重複PC',
        category_id: categoryId,
      }),
    });
    const body = await res.json();

    assert.equal(res.status, 409);
    assert.deepEqual(body, {
      error: {
        code: 'CONFLICT',
        message: 'この備品コードはすでに使われています',
      },
    });
  });

  it('No.5 DELETE /api/items/:id: 貸出中の備品を廃棄しようとすると 409 を返す（異常系）', async () => {
    const itemResult = db
      .prepare("INSERT INTO items (code, name, category_id, status) VALUES (?, ?, ?, 'lent')")
      .run('PC-0006', '貸出中PC', categoryId);
    const itemId = Number(itemResult.lastInsertRowid);

    const res = await authFetch(`${baseUrl}/api/items/${itemId}`, {
      method: 'DELETE',
    });
    const body = await res.json();

    assert.equal(res.status, 409);
    assert.deepEqual(body, {
      error: {
        code: 'CONFLICT',
        message: '貸出中の備品は廃棄できません',
      },
    });
  });

  it('No.6 GET /api/items: retired（廃棄済み）が除外され、残りの備品が返る（正常系）', async () => {
    db.prepare("INSERT INTO items (code, name, category_id, status) VALUES (?, ?, ?, 'available')").run(
      'PC-0007',
      '利用可能PC',
      categoryId
    );
    db.prepare("INSERT INTO items (code, name, category_id, status) VALUES (?, ?, ?, 'lent')").run(
      'PC-0008',
      '貸出中PC',
      categoryId
    );
    db.prepare("INSERT INTO items (code, name, category_id, status) VALUES (?, ?, ?, 'retired')").run(
      'PC-0009',
      '廃棄済みPC',
      categoryId
    );

    const res = await authFetch(`${baseUrl}/api/items`);
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.items.length, 2);
    assert.deepEqual(
      body.items.map((item) => item.code),
      ['PC-0007', 'PC-0008']
    );
  });

  it('No.7 POST /api/items: 必須項目の未指定・空、または存在しない category_id で 400 を返す（異常系）', async () => {
    const resMissing = await authFetch(`${baseUrl}/api/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    const bodyMissing = await resMissing.json();

    assert.equal(resMissing.status, 400);
    assert.equal(bodyMissing.error.code, 'VALIDATION_ERROR');
    assert.equal(bodyMissing.error.details.length, 3);

    const resInvalidCategory = await authFetch(`${baseUrl}/api/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: 'PC-0010',
        name: 'カテゴリ不正PC',
        category_id: 99999,
      }),
    });
    const bodyInvalidCategory = await resInvalidCategory.json();

    assert.equal(resInvalidCategory.status, 400);
    assert.deepEqual(bodyInvalidCategory, {
      error: {
        code: 'VALIDATION_ERROR',
        message: '入力内容に誤りがあります',
        details: [
          {
            field: 'category_id',
            message: 'カテゴリを選択してください',
          },
        ],
      },
    });
  });

  it('No.8 GET /api/items: keyword・category_id・status で検索でき、% と _ も文字として扱われる', async () => {
    const categoryId2 = Number(
      db.prepare('INSERT INTO categories (name) VALUES (?)').run('モニター').lastInsertRowid
    );
    db.prepare("INSERT INTO items (code, name, category_id, status) VALUES (?, ?, ?, 'available')").run(
      'PC-0101',
      '100%テストPC',
      categoryId
    );
    db.prepare("INSERT INTO items (code, name, category_id, status) VALUES (?, ?, ?, 'lent')").run(
      'PC-0102',
      '通常_テストPC',
      categoryId
    );
    db.prepare("INSERT INTO items (code, name, category_id, status) VALUES (?, ?, ?, 'retired')").run(
      'MN-0103',
      '廃棄モニター',
      categoryId2
    );

    const resKeyword = await authFetch(`${baseUrl}/api/items?keyword=${encodeURIComponent('  100%  ')}`);
    const bodyKeyword = await resKeyword.json();
    assert.equal(resKeyword.status, 200);
    assert.equal(bodyKeyword.total, 1);
    assert.deepEqual(bodyKeyword.items.map((i) => i.code), ['PC-0101']);

    const resUnderscore = await authFetch(`${baseUrl}/api/items?keyword=${encodeURIComponent('_テスト')}`);
    const bodyUnderscore = await resUnderscore.json();
    assert.equal(resUnderscore.status, 200);
    assert.deepEqual(bodyUnderscore.items.map((i) => i.code), ['PC-0102']);

    const resRetired = await authFetch(
      `${baseUrl}/api/items?category_id=${categoryId2}&status=retired`
    );
    const bodyRetired = await resRetired.json();
    assert.equal(resRetired.status, 200);
    assert.equal(bodyRetired.total, 1);
    assert.deepEqual(bodyRetired.items.map((i) => i.code), ['MN-0103']);
  });

  it('No.9 GET /api/items: page / per_page によるページングと不正パラメータの 400 を返す', async () => {
    for (let i = 1; i <= 5; i += 1) {
      db.prepare("INSERT INTO items (code, name, category_id, status) VALUES (?, ?, ?, 'available')").run(
        `PC-020${i}`,
        `ページングPC${i}`,
        categoryId
      );
    }

    const resPage2 = await authFetch(`${baseUrl}/api/items?page=2&per_page=2`);
    const bodyPage2 = await resPage2.json();
    assert.equal(resPage2.status, 200);
    assert.equal(bodyPage2.total, 5);
    assert.equal(bodyPage2.page, 2);
    assert.equal(bodyPage2.total_pages, 3);
    assert.deepEqual(bodyPage2.items.map((i) => i.code), ['PC-0203', 'PC-0204']);

    const resBad = await authFetch(`${baseUrl}/api/items?category_id=abc&status=invalid`);
    const bodyBad = await resBad.json();
    assert.equal(resBad.status, 400);
    assert.equal(bodyBad.error.code, 'VALIDATION_ERROR');
    assert.equal(bodyBad.error.details.length, 2);
  });

  it('CR-01: location の登録・編集・50文字境界値・キーワード検索ができる', async () => {
    const loc50 = 'あ'.repeat(50);
    const resCreate = await authFetch(`${baseUrl}/api/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: 'PC-0301',
        name: '保管場所テストPC',
        category_id: categoryId,
        location: loc50,
      }),
    });
    assert.equal(resCreate.status, 201);
    const created = await resCreate.json();
    assert.equal(created.item.location, loc50);

    const resOver = await authFetch(`${baseUrl}/api/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: 'PC-0302',
        name: '保管場所超過PC',
        category_id: categoryId,
        location: 'あ'.repeat(51),
      }),
    });
    assert.equal(resOver.status, 400);

    const resUpdate = await authFetch(`${baseUrl}/api/items/${created.item.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: '保管場所テストPC',
        category_id: categoryId,
        location: '本社3F キャビネットA',
      }),
    });
    assert.equal(resUpdate.status, 200);
    const updated = await resUpdate.json();
    assert.equal(updated.item.location, '本社3F キャビネットA');

    const resSearch = await authFetch(
      `${baseUrl}/api/items?keyword=${encodeURIComponent('キャビネットA')}`
    );
    const bodySearch = await resSearch.json();
    assert.equal(resSearch.status, 200);
    assert.equal(bodySearch.total, 1);
    assert.equal(bodySearch.items[0].code, 'PC-0301');
  });
});
