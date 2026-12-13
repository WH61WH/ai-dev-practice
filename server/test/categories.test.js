import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

process.env.SESSION_SECRET ??= 'test-only-secret';

const { app } = await import('./index.js');
const { db } = await import('./db.js');

describe('GET /api/categories', () => {
    let server;
    let baseUrl;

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

    it('カテゴリ一覧を id 昇順で取得し 200 を返す（正常系）', async () => {
        const expected = db
            .prepare('SELECT id, name FROM categories ORDER BY id ASC')
            .all()
            .map((row) => ({ id: row.id, name: row.name }));

        const res = await fetch(`${baseUrl}/api/categories`);
        const body = await res.json();

        assert.equal(res.status, 200);
        assert.deepEqual(body, { categories: expected });
    });

    it('カテゴリが 0 件の場合も空配列で 200 を返す（境界値）', async (t) => {
        t.mock.method(db, 'prepare', () => ({
            all: () => [],
        }));

        const res = await fetch(`${baseUrl}/api/categories`);
        const body = await res.json();

        assert.equal(res.status, 200);
        assert.deepEqual(body, { categories: [] });
    });

    it('DB エラー時は共通エラー形式で 500 INTERNAL_ERROR を返す（異常系）', async (t) => {
        const consoleErrorMock = t.mock.method(console, 'error', () => { });
        t.mock.method(db, 'prepare', () => {
            throw new Error('DB connection failed');
        });

        const res = await fetch(`${baseUrl}/api/categories`);
        const body = await res.json();

        assert.equal(res.status, 500);
        assert.deepEqual(body, {
            error: {
                code: 'INTERNAL_ERROR',
                message: 'サーバーでエラーが発生しました',
            },
        });
        assert.equal(consoleErrorMock.mock.callCount(), 1);
    });
});