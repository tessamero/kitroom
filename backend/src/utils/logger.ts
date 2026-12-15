import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config';

type Level = 'debug' | 'info' | 'warn' | 'error';

let stream: fs.WriteStream | null = null;

function sink(): fs.WriteStream {
  if (!stream) {
    fs.mkdirSync(path.dirname(config.logFile), { recursive: true });
    stream = fs.createWriteStream(config.logFile, { flags: 'a' });
  }
  return stream;
}

function write(level: Level, message: string, meta?: unknown): void {
  const suffix = meta === undefined ? '' : ` ${meta instanceof Error ? meta.stack : JSON.stringify(meta)}`;
  const line = `${new Date().toISOString()} [${level.toUpperCase()}] ${message}${suffix}`;
  sink().write(line + '\n');
  if (config.env !== 'test') {
    (level === 'error' ? console.error : console.log)(line);
  }
}

export const log = {
  debug: (message: string, meta?: unknown) => {
    if (config.debug) write('debug', message, meta);
  },
  info: (message: string, meta?: unknown) => write('info', message, meta),
  warn: (message: string, meta?: unknown) => write('warn', message, meta),
  error: (message: string, meta?: unknown) => write('error', message, meta),
};
