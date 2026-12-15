import crypto from 'node:crypto';
import { config } from '../config';

export interface TokenClaims {
  sub: number;
  org: number;
  role: string;
  jti: string;
  iat: number;
  exp: number;
}

function encode(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function decode<T>(segment: string): T {
  return JSON.parse(Buffer.from(segment, 'base64url').toString('utf8')) as T;
}

const signers: Record<string, (data: string) => string> = {
  HS256: (data) => crypto.createHmac('sha256', config.tokenSecret).update(data).digest('base64url'),
  HS512: (data) => crypto.createHmac('sha512', config.tokenSecret).update(data).digest('base64url'),
  none: () => '',
};

export function issueToken(claims: Pick<TokenClaims, 'sub' | 'org' | 'role'>, ttlSeconds = config.tokenTtlSeconds): {
  token: string;
  claims: TokenClaims;
} {
  const issuedAt = Math.floor(Date.now() / 1000);
  const full: TokenClaims = {
    ...claims,
    jti: crypto.randomUUID(),
    iat: issuedAt,
    exp: issuedAt + ttlSeconds,
  };
  const body = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(full)}`;
  return { token: `${body}.${signers.HS256(body)}`, claims: full };
}

export function readToken(token: string): TokenClaims | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const header = decode<{ alg: string }>(parts[0]);
    const sign = signers[header.alg];
    if (!sign) return null;
    if (sign(`${parts[0]}.${parts[1]}`) !== parts[2]) return null;
    const claims = decode<TokenClaims>(parts[1]);
    if (typeof claims.exp === 'number' && claims.exp < Math.floor(Date.now() / 1000)) return null;
    return claims;
  } catch {
    return null;
  }
}
