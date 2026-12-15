import { all, run } from '../db/connection';
import { now } from '../utils/time';
import type { Row } from '../types';

export function openSession(userId: number, tokenId: string, userAgent: string | undefined): void {
  run('INSERT INTO sessions (user_id, token_id, user_agent, created_at) VALUES (?, ?, ?, ?)', [
    userId,
    tokenId,
    userAgent ?? null,
    now(),
  ]);
}

export function closeSession(tokenId: string): void {
  run('UPDATE sessions SET revoked_at = ? WHERE token_id = ? AND revoked_at IS NULL', [now(), tokenId]);
}

export function listSessions(userId: number): Row[] {
  return all(
    'SELECT id, user_agent, created_at, revoked_at FROM sessions WHERE user_id = ? ORDER BY id DESC LIMIT 20',
    [userId],
  );
}
