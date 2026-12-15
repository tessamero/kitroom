import fs from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';

export interface ApiResult<T = any> {
  status: number;
  body: T;
  headers: Headers;
  text: string;
}

export interface Harness {
  baseUrl: string;
  request<T = any>(method: string, url: string, opts?: { token?: string; body?: unknown }): Promise<ApiResult<T>>;
  login(email: string, password?: string): Promise<{ token: string; user: any }>;
  close(): Promise<void>;
}

export const DEMO_PASSWORD = 'kitroom-demo';

export const accounts = {
  admin: 'priya.raman@harbourline.example',
  manager: 'tomas.keller@harbourline.example',
  employee: 'dana.whitlock@harbourline.example',
  otherEmployee: 'marcus.obi@harbourline.example',
  otherOrgAdmin: 'sam.okafor@pinecrestdental.example',
};

export async function startHarness(): Promise<Harness> {
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kitroom-test-'));
  process.env.NODE_ENV = 'test';
  process.env.DB_FILE = ':memory:';
  process.env.STORAGE_DIR = path.join(workDir, 'storage');
  process.env.LOG_FILE = path.join(workDir, 'app.log');

  const { runMigrations } = require('../../src/db/migrate');
  const { seedDatabase } = require('../../src/db/seed');
  const { closeDb } = require('../../src/db/connection');
  const { createApp } = require('../../src/app');

  runMigrations();
  seedDatabase();

  const server: Server = await new Promise((resolve) => {
    const listening = createApp().listen(0, '127.0.0.1', () => resolve(listening));
  });
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  async function request<T = any>(method: string, url: string, opts: { token?: string; body?: unknown } = {}): Promise<ApiResult<T>> {
    const headers: Record<string, string> = {};
    if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(baseUrl + url, {
      method,
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      redirect: 'manual',
    });
    const text = await response.text();
    let body: any = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = null;
    }
    return { status: response.status, body, headers: response.headers, text };
  }

  async function login(email: string, password = DEMO_PASSWORD) {
    const result = await request('POST', '/api/auth/login', { body: { email, password } });
    if (result.status !== 200) throw new Error(`Login failed for ${email}: ${result.status} ${result.text}`);
    return { token: result.body.token as string, user: result.body.user };
  }

  async function close(): Promise<void> {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    closeDb();
    fs.rmSync(workDir, { recursive: true, force: true });
  }

  return { baseUrl, request, login, close };
}
