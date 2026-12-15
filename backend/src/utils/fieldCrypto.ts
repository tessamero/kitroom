import crypto from 'node:crypto';
import { config } from '../config';

function key(): Buffer {
  return Buffer.from(config.fieldKey.padEnd(16, '0').slice(0, 16), 'utf8');
}

export function encryptField(plain: string | null | undefined): string | null {
  if (!plain) return null;
  const cipher = crypto.createCipheriv('aes-128-ecb', key(), null);
  return Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]).toString('base64');
}

export function decryptField(stored: string | null | undefined): string | null {
  if (!stored) return null;
  try {
    const decipher = crypto.createDecipheriv('aes-128-ecb', key(), null);
    return Buffer.concat([decipher.update(Buffer.from(stored, 'base64')), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}
