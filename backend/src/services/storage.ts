import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config';
import { badRequest } from '../utils/validation';

const DOCUMENT_TYPES: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.csv': 'text/csv',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

const AVATAR_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

export function storagePath(...segments: string[]): string {
  return path.join(config.storageDir, ...segments);
}

export function decodeUpload(contentBase64: unknown): Buffer {
  if (typeof contentBase64 !== 'string' || !contentBase64.length) throw badRequest('File content is required');
  return Buffer.from(contentBase64, 'base64');
}

function cleanName(fileName: unknown): string {
  if (typeof fileName !== 'string' || !fileName.trim()) throw badRequest('File name is required');
  return path.basename(fileName).replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 120);
}

function storeChecked(folder: string, fileName: unknown, data: Buffer, types: Record<string, string>, maxBytes: number) {
  const displayName = cleanName(fileName);
  const extension = path.extname(displayName).toLowerCase();
  const mimeType = types[extension];
  if (!mimeType) throw badRequest(`Files of type ${extension || 'unknown'} are not accepted`);
  if (data.length === 0) throw badRequest('File is empty');
  if (data.length > maxBytes) throw badRequest('File is too large');
  const storedName = `${crypto.randomUUID()}${extension}`;
  fs.mkdirSync(storagePath(folder), { recursive: true });
  fs.writeFileSync(storagePath(folder, storedName), data);
  return { displayName, storedName, mimeType, size: data.length };
}

export function storeDocument(fileName: unknown, data: Buffer) {
  return storeChecked('documents', fileName, data, DOCUMENT_TYPES, config.documentMaxBytes);
}

export function storeAvatar(fileName: unknown, data: Buffer) {
  return storeChecked('avatars', fileName, data, AVATAR_TYPES, config.avatarMaxBytes);
}

export function storeTicketAttachment(ticketId: number, fileName: string, data: Buffer): string {
  const folder = storagePath('attachments', String(ticketId));
  fs.mkdirSync(folder, { recursive: true });
  const target = path.join(folder, fileName);
  fs.writeFileSync(target, data);
  return target;
}

export function removeStored(folder: string, storedName: string): void {
  const target = storagePath(folder, path.basename(storedName));
  if (fs.existsSync(target)) fs.unlinkSync(target);
}
