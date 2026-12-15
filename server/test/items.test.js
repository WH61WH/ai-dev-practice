import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';

process.env.SESSION_SECRET ??= 'test-only-secret';
process.env.DB_PATH ??= ':memory:';

const { app } = await import('../index.js');
const { db } = await import('../db.js');

describe('備品 API（POST /api/items, DELETE /api/items/:id）', () => {
  let server;
  let baseUrl;
  let categoryId;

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

  beforeEach(() => {
    db.exec('DELETE FROM loans; DELETE FROM items; DELETE FROM categories;');
    const result = db.prepare('INSERT INTO categories (name) VALUES (?)').run('PC');
    categoryId = Number(result.lastInsertRowid);
  });

  it('No.1 POST /api/items: 必須項目をすべて指定すると 201 を返す（正常系）', async () => {
    const res = await fetch(`${baseUrl}/api/items`, {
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
    const res = await fetch(`${baseUrl}/api/items`, {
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
    const res50 = await fetch(`${baseUrl}/api/items`, {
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
    const res51 = await fetch(`${baseUrl}/api/items`, {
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

    const res = await fetch(`${baseUrl}/api/items`, {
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

    const res = await fetch(`${baseUrl}/api/items/${itemId}`, {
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

    const res = await fetch(`${baseUrl}/api/items`);
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.items.length, 2);
    assert.deepEqual(
      body.items.map((item) => item.code),
      ['PC-0007', 'PC-0008']
    );
  });

  it('No.7 POST /api/items: 必須項目の未指定・空、または存在しない category_id で 400 を返す（異常系）', async () => {
    const resMissing = await fetch(`${baseUrl}/api/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    const bodyMissing = await resMissing.json();

    assert.equal(resMissing.status, 400);
    assert.equal(bodyMissing.error.code, 'VALIDATION_ERROR');
    assert.equal(bodyMissing.error.details.length, 3);

    const resInvalidCategory = await fetch(`${baseUrl}/api/items`, {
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
});
