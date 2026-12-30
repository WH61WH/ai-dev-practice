import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';

process.env.SESSION_SECRET ??= 'test-only-secret';
process.env.DB_PATH ??= ':memory:';

const { app } = await import('../index.js');
const { db } = await import('../db.js');
const { hashPassword } = await import('../password.js');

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

describe('貸出・返却 API（POST /api/loans, POST /api/loans/:id/return）', () => {
  let server;
  let baseUrl;
  let categoryId;
  let userId;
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
    const hash = await hashPassword('adminpass');
    db.prepare('INSERT INTO users (name, email, department, role, password_hash) VALUES (?, ?, ?, ?, ?)')
      .run('管理者', 'admin@example.com', '総務部', 'admin', hash);
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@example.com', password: 'adminpass' }),
    });
    adminCookie = loginRes.headers.get('set-cookie').split(';')[0];
    const catRes = db.prepare('INSERT INTO categories (name) VALUES (?)').run('PC');
    categoryId = Number(catRes.lastInsertRowid);

    const userRes = db
      .prepare(
        'INSERT INTO users (name, email, department, role, password_hash) VALUES (?, ?, ?, ?, ?)'
      )
      .run('山田太郎', 'yamada@example.com', '開発部', 'user', 'scrypt$salt$hash');
    userId = Number(userRes.lastInsertRowid);
  });

  function createItem(code, status = 'available') {
    const res = db
      .prepare('INSERT INTO items (code, name, category_id, status) VALUES (?, ?, ?, ?)')
      .run(code, `備品-${code}`, categoryId, status);
    return Number(res.lastInsertRowid);
  }

  it('POST /api/loans: 正常系 201 で貸出が登録され、備品ステータスが lent になる', async () => {
    const itemId = createItem('PC-0001');
    const dueDate = addDaysYmd(getJstTodayYmd(), 7);

    const res = await authFetch(`${baseUrl}/api/loans`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ item_id: itemId, user_id: userId, due_date: dueDate }),
    });
    const body = await res.json();

    assert.equal(res.status, 201);
    assert.equal(body.loan.item_id, itemId);
    assert.equal(body.loan.user_id, userId);
    assert.equal(body.loan.due_date, dueDate);
    assert.equal(body.loan.returned_at, null);

    const item = db.prepare('SELECT status FROM items WHERE id = ?').get(itemId);
    assert.equal(item.status, 'lent');
  });

  it('POST /api/loans: 貸出中の備品への二重貸出は 409 を返す', async () => {
    const itemId = createItem('PC-0002', 'lent');
    const dueDate = addDaysYmd(getJstTodayYmd(), 3);

    const res = await authFetch(`${baseUrl}/api/loans`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ item_id: itemId, user_id: userId, due_date: dueDate }),
    });
    const body = await res.json();

    assert.equal(res.status, 409);
    assert.equal(body.error.code, 'CONFLICT');
    assert.equal(body.error.message, 'この備品は現在貸し出しできません');
  });

  it('POST /api/loans: 貸出上限 2点なら 201、3点に達していると 409 を返す', async () => {
    const dueDate = addDaysYmd(getJstTodayYmd(), 5);
    const item1 = createItem('PC-0011');
    const item2 = createItem('PC-0012');
    const item3 = createItem('PC-0013');
    const item4 = createItem('PC-0014');

    // 1点目・2点目
    for (const id of [item1, item2]) {
      const r = await authFetch(`${baseUrl}/api/loans`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_id: id, user_id: userId, due_date: dueDate }),
      });
      assert.equal(r.status, 201);
    }

    // 3点目（貸出中2点 → 201）
    const res3 = await authFetch(`${baseUrl}/api/loans`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ item_id: item3, user_id: userId, due_date: dueDate }),
    });
    assert.equal(res3.status, 201);

    // 4点目（貸出中3点 → 409）
    const res4 = await authFetch(`${baseUrl}/api/loans`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ item_id: item4, user_id: userId, due_date: dueDate }),
    });
    const body4 = await res4.json();
    assert.equal(res4.status, 409);
    assert.equal(body4.error.code, 'CONFLICT');
    assert.equal(body4.error.message, '貸出上限（3点）に達しています');
  });

  it('CR-02 POST /api/loans: 総務部は5点まで貸出可能、6点目で 409 を返す', async () => {
    db.prepare('INSERT OR REPLACE INTO departments (name, max_loans) VALUES (?, ?)').run('総務部', 5);
    const somuRes = db
      .prepare('INSERT INTO users (name, email, department, role, password_hash) VALUES (?, ?, ?, ?, ?)')
      .run('総務太郎', 'somu@example.com', '総務部', 'user', 'dummy');
    const somuUserId = Number(somuRes.lastInsertRowid);

    const dueDate = addDaysYmd(getJstTodayYmd(), 5);
    const itemIds = [];
    for (let i = 1; i <= 6; i += 1) {
      itemIds.push(createItem(`PC-090${i}`));
    }

    for (let i = 0; i < 5; i += 1) {
      const r = await authFetch(`${baseUrl}/api/loans`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_id: itemIds[i], user_id: somuUserId, due_date: dueDate }),
      });
      assert.equal(r.status, 201);
    }

    const res6 = await authFetch(`${baseUrl}/api/loans`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ item_id: itemIds[5], user_id: somuUserId, due_date: dueDate }),
    });
    const body6 = await res6.json();
    assert.equal(res6.status, 409);
    assert.equal(body6.error.code, 'CONFLICT');
    assert.equal(body6.error.message, '貸出上限（5点）に達しています');
  });

  it('POST /api/loans: 返却予定日の境界値（今日・15日後→400、翌日・14日後→201）', async () => {
    const today = getJstTodayYmd();
    const tomorrow = addDaysYmd(today, 1);
    const day14 = addDaysYmd(today, 14);
    const day15 = addDaysYmd(today, 15);

    const item1 = createItem('PC-0021');
    const item2 = createItem('PC-0022');

    // 今日 → 400
    const resToday = await authFetch(`${baseUrl}/api/loans`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ item_id: item1, user_id: userId, due_date: today }),
    });
    assert.equal(resToday.status, 400);
    const bodyToday = await resToday.json();
    assert.equal(bodyToday.error.code, 'VALIDATION_ERROR');
    assert.equal(
      bodyToday.error.details[0].message,
      '返却予定日は翌日から14日後までの日付を指定してください'
    );

    // 15日後 → 400
    const res15 = await authFetch(`${baseUrl}/api/loans`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ item_id: item1, user_id: userId, due_date: day15 }),
    });
    assert.equal(res15.status, 400);

    // 翌日 → 201
    const resTomorrow = await authFetch(`${baseUrl}/api/loans`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ item_id: item1, user_id: userId, due_date: tomorrow }),
    });
    assert.equal(resTomorrow.status, 201);

    // 14日後 → 201
    const res14 = await authFetch(`${baseUrl}/api/loans`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ item_id: item2, user_id: userId, due_date: day14 }),
    });
    assert.equal(res14.status, 201);
  });

  it('POST /api/loans/:id/return: 返却 200 と再返却 409', async () => {
    const itemId = createItem('PC-0031');
    const dueDate = addDaysYmd(getJstTodayYmd(), 7);

    const lendRes = await authFetch(`${baseUrl}/api/loans`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ item_id: itemId, user_id: userId, due_date: dueDate }),
    });
    const { loan } = await lendRes.json();

    // 返却 200
    const returnRes = await authFetch(`${baseUrl}/api/loans/${loan.id}/return`, {
      method: 'POST',
    });
    const returnBody = await returnRes.json();
    assert.equal(returnRes.status, 200);
    assert.notEqual(returnBody.loan.returned_at, null);

    const item = db.prepare('SELECT status FROM items WHERE id = ?').get(itemId);
    assert.equal(item.status, 'available');

    // 再返却 409
    const reReturnRes = await authFetch(`${baseUrl}/api/loans/${loan.id}/return`, {
      method: 'POST',
    });
    const reReturnBody = await reReturnRes.json();
    assert.equal(reReturnRes.status, 409);
    assert.equal(reReturnBody.error.code, 'CONFLICT');
    assert.equal(reReturnBody.error.message, 'この貸出はすでに返却されています');
  });

  it('POST /api/loans: トランザクション途中でエラーが発生した場合は ROLLBACK され 500 を返す', async () => {
    const itemId = createItem('PC-0041');
    const dueDate = addDaysYmd(getJstTodayYmd(), 7);

    // items の UPDATE 時に意図的にエラーを発生させるトリガーを作成
    db.exec(`
      CREATE TRIGGER test_fail_item_update
      BEFORE UPDATE ON items
      WHEN NEW.id = ${itemId}
      BEGIN
        SELECT RAISE(ABORT, 'simulated failure');
      END;
    `);

    try {
      const res = await authFetch(`${baseUrl}/api/loans`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_id: itemId, user_id: userId, due_date: dueDate }),
      });
      const body = await res.json();

      assert.equal(res.status, 500);
      assert.equal(body.error.code, 'INTERNAL_ERROR');
      assert.equal(body.error.message, 'サーバーでエラーが発生しました');

      // ROLLBACK されているため loans にレコードが残っていないこと
      const loanCount = db.prepare('SELECT COUNT(*) AS count FROM loans').get().count;
      assert.equal(loanCount, 0);

      // items.status も available のままであること
      const item = db.prepare('SELECT status FROM items WHERE id = ?').get(itemId);
      assert.equal(item.status, 'available');
    } finally {
      db.exec('DROP TRIGGER IF EXISTS test_fail_item_update;');
    }
  });

  it('GET /api/loans/overdue: 未返却かつ返却予定日が今日（JST）より前の貸出を延滞日数の多い順で返す', async () => {
    const today = getJstTodayYmd();
    const item1 = createItem('PC-0051');
    const item2 = createItem('PC-0052');
    const item3 = createItem('PC-0053');
    const item4 = createItem('PC-0054');

    // 延滞5日（未返却）
    db.prepare('INSERT INTO loans (item_id, user_id, due_date) VALUES (?, ?, ?)').run(
      item1,
      userId,
      addDaysYmd(today, -5)
    );
    // 延滞2日（未返却）
    db.prepare('INSERT INTO loans (item_id, user_id, due_date) VALUES (?, ?, ?)').run(
      item2,
      userId,
      addDaysYmd(today, -2)
    );
    // 今日が返却予定日（延滞ではない）
    db.prepare('INSERT INTO loans (item_id, user_id, due_date) VALUES (?, ?, ?)').run(
      item3,
      userId,
      today
    );
    // 返却予定日が過去だが返却済み（除外）
    db.prepare(
      "INSERT INTO loans (item_id, user_id, due_date, returned_at) VALUES (?, ?, ?, datetime('now'))"
    ).run(item4, userId, addDaysYmd(today, -10));

    const res = await authFetch(`${baseUrl}/api/loans/overdue`);
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.loans.length, 2);
    assert.deepEqual(
      body.loans.map((l) => ({ item_code: l.item_code, overdue_days: l.overdue_days })),
      [
        { item_code: 'PC-0051', overdue_days: 5 },
        { item_code: 'PC-0052', overdue_days: 2 },
      ]
    );
  });

  it('BR-02 GET /api/loans/overdue: JST朝8時（UTC前日23時）でも昨日が期限の延滞が抽出される', async (t) => {
    // 2026-06-15 08:00:00 JST (= 2026-06-14 23:00:00 UTC)
    t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-06-14T23:00:00Z') });

    const item1 = createItem('PC-0061');
    // 昨日（2026-06-14）が返却予定日の未返却貸出
    db.prepare('INSERT INTO loans (item_id, user_id, due_date) VALUES (?, ?, ?)').run(
      item1,
      userId,
      '2026-06-14'
    );

    const res = await authFetch(`${baseUrl}/api/loans/overdue`);
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.deepEqual(
      body.loans.map((l) => ({ item_code: l.item_code, overdue_days: l.overdue_days })),
      [{ item_code: 'PC-0061', overdue_days: 1 }]
    );
  });
});
