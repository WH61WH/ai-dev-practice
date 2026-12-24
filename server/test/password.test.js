import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword } from '../password.js';

describe('パスワードハッシュ化・照合（password.js）', () => {
  it('scrypt$<ソルト16進(32文字)>$<ハッシュ16進(128文字)> 形式でハッシュ化される', async () => {
    const hash = await hashPassword('secret123');
    const parts = hash.split('$');
    assert.equal(parts.length, 3);
    assert.equal(parts[0], 'scrypt');
    assert.match(parts[1], /^[0-9a-f]{32}$/);
    assert.match(parts[2], /^[0-9a-f]{128}$/);
  });

  it('同じパスワードでも毎回異なるソルトで異なるハッシュになる', async () => {
    const hash1 = await hashPassword('same-password');
    const hash2 = await hashPassword('same-password');
    assert.notEqual(hash1, hash2);
  });

  it('正しいパスワードで照合すると true を返す', async () => {
    const hash = await hashPassword('correct-horse-battery-staple');
    const ok = await verifyPassword('correct-horse-battery-staple', hash);
    assert.equal(ok, true);
  });

  it('誤ったパスワードで照合すると false を返す', async () => {
    const hash = await hashPassword('correct-password');
    const ok = await verifyPassword('wrong-password', hash);
    assert.equal(ok, false);
  });

  it('不正なフォーマットや空文字のハッシュでは false を返す', async () => {
    assert.equal(await verifyPassword('password', 'dummy'), false);
    assert.equal(await verifyPassword('password', 'bcrypt$abc$def'), false);
    assert.equal(await verifyPassword('password', 'scrypt$onlytwo'), false);
    assert.equal(await verifyPassword('password', 'scrypt$00$11'), false);
    assert.equal(await verifyPassword('', 'scrypt$00$11'), false);
  });

  it('空文字や文字列以外を hashPassword に渡すとエラーになる', async () => {
    await assert.rejects(() => hashPassword(''), TypeError);
    await assert.rejects(() => hashPassword(null), TypeError);
  });
});
