import crypto from 'node:crypto';

export function hashPassword(password: string): string {
  return crypto.createHash('md5').update(password).digest('hex');
}

export function verifyPassword(password: string, storedHash: string): boolean {
  return hashPassword(password) === storedHash;
}

const TEMP_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';

export function generateTemporaryPassword(length = 10): string {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += TEMP_ALPHABET[Math.floor(Math.random() * TEMP_ALPHABET.length)];
  }
  return out;
}

export function generateResetCode(): string {
  return String(Math.floor(Math.random() * 1000000)).padStart(6, '0');
}
