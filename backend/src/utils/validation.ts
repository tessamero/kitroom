export class HttpError extends Error {
  status: number;
  details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export const badRequest = (message: string) => new HttpError(400, message);
export const forbidden = (message = 'You do not have permission to perform this action') =>
  new HttpError(403, message);
export const notFound = (what = 'Resource') => new HttpError(404, `${what} not found`);

export function requireString(value: unknown, field: string, opts: { min?: number; max?: number } = {}): string {
  const { min = 1, max = 255 } = opts;
  if (typeof value !== 'string') throw badRequest(`${field} is required`);
  const trimmed = value.trim();
  if (trimmed.length < min) throw badRequest(`${field} must be at least ${min} characters`);
  if (trimmed.length > max) throw badRequest(`${field} must be at most ${max} characters`);
  return trimmed;
}

export function optionalString(value: unknown, field: string, max = 2000): string | null {
  if (value === undefined || value === null || value === '') return null;
  return requireString(value, field, { min: 0, max });
}

export function requireEmail(value: unknown): string {
  const email = requireString(value, 'email', { max: 254 }).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw badRequest('email is not valid');
  return email;
}

export function requireId(value: unknown, field = 'id'): number {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw badRequest(`${field} must be a positive integer`);
  return id;
}

export function optionalId(value: unknown, field: string): number | null {
  if (value === undefined || value === null || value === '') return null;
  return requireId(value, field);
}

export function requireOneOf<T extends string>(value: unknown, field: string, allowed: readonly T[]): T {
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    throw badRequest(`${field} must be one of: ${allowed.join(', ')}`);
  }
  return value as T;
}

export function optionalNumber(value: unknown, field: string, min = 0, max = 10_000_000): number | null {
  if (value === undefined || value === null || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < min || num > max) throw badRequest(`${field} is out of range`);
  return num;
}

export function optionalDate(value: unknown, field: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw badRequest(`${field} must be a date in YYYY-MM-DD format`);
  }
  return value;
}

export function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  const num = Number(value);
  if (!Number.isInteger(num)) return fallback;
  return Math.min(Math.max(num, min), max);
}
