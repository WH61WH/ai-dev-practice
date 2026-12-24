import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(crypto.scrypt);
const SALT_BYTES = 16;
const KEY_BYTES = 64;
const PREFIX = 'scrypt';

/**
 * パスワードを scrypt でハッシュ化し、`scrypt$<ソルト16進>$<ハッシュ16進>` 形式で返す
 * @param {string} password
 * @returns {Promise<string>}
 */
export async function hashPassword(password) {
  if (typeof password !== 'string' || password.length === 0) {
    throw new TypeError('password must be a non-empty string');
  }
  const salt = crypto.randomBytes(SALT_BYTES).toString('hex');
  const derivedKey = await scryptAsync(password, salt, KEY_BYTES);
  return `${PREFIX}$${salt}$${derivedKey.toString('hex')}`;
}

/**
 * 平文パスワードと保存されたハッシュ文字列を timingSafeEqual で照合する
 * @param {string} password
 * @param {string} storedHash
 * @returns {Promise<boolean>}
 */
export async function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') {
    return false;
  }

  const parts = storedHash.split('$');
  if (parts.length !== 3) {
    return false;
  }

  const [prefix, salt, hashHex] = parts;
  if (prefix !== PREFIX || !salt || !hashHex) {
    return false;
  }

  const expectedBuf = Buffer.from(hashHex, 'hex');
  if (expectedBuf.length !== KEY_BYTES) {
    return false;
  }

  const actualBuf = await scryptAsync(password, salt, KEY_BYTES);
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}
