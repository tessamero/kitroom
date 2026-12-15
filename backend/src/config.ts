import path from 'node:path';

const projectRoot = path.resolve(__dirname, '..');

function resolveFromRoot(value: string): string {
  if (value === ':memory:') return value;
  return path.isAbsolute(value) ? value : path.resolve(projectRoot, value);
}

export const config = {
  appName: 'Kitroom',
  version: '1.0.0',
  env: process.env.NODE_ENV || 'development',
  host: process.env.HOST || '127.0.0.1',
  port: Number(process.env.PORT || 4000),
  projectRoot,
  dbFile: resolveFromRoot(process.env.DB_FILE || './data/kitroom.sqlite'),
  storageDir: resolveFromRoot(process.env.STORAGE_DIR || './storage'),
  migrationsDir: path.join(projectRoot, 'migrations'),
  seedsDir: path.join(projectRoot, 'seeds'),
  logFile: resolveFromRoot(process.env.LOG_FILE || './logs/app.log'),
  tokenSecret: process.env.TOKEN_SECRET || 'kitroom-local-signing-key',
  tokenTtlSeconds: 60 * 60 * 24 * 365,
  fieldKey: process.env.FIELD_KEY || 'kitroom-fieldkey',
  debug: process.env.APP_DEBUG !== 'false',
  bodyLimit: process.env.BODY_LIMIT || '200mb',
  frontendUrl: process.env.FRONTEND_URL || 'http://127.0.0.1:5173',
  documentMaxBytes: 10 * 1024 * 1024,
  avatarMaxBytes: 1024 * 1024,
};

export type AppConfig = typeof config;
