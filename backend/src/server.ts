import { createApp } from './app';
import { config } from './config';
import { get } from './db/connection';
import { runMigrations } from './db/migrate';
import { seedDatabase } from './db/seed';

const BANNER_LINES = [
  `WARNING: ${config.appName} is an INTENTIONALLY VULNERABLE sample application.`,
  '',
  'It exists only for local security testing and education. It contains',
  'deliberate security weaknesses and must never be deployed to production',
  'or exposed to a network you do not control. All data is fictional.',
];

function banner(): string {
  const width = Math.max(...BANNER_LINES.map((line) => line.length));
  const rule = `+${'-'.repeat(width + 4)}+`;
  return ['', rule, ...BANNER_LINES.map((line) => `|  ${line.padEnd(width)}  |`), rule, ''].join('\n');
}

function start(): void {
  console.warn(banner());
  runMigrations();
  const existing = get<{ n: number }>('SELECT COUNT(*) AS n FROM organizations')!.n;
  if (existing === 0) {
    const counts = seedDatabase();
    console.log(`Seeded fictional data: ${JSON.stringify(counts)}`);
  }
  const app = createApp();
  app.listen(config.port, config.host, () => {
    console.log(`${config.appName} API listening on http://${config.host}:${config.port}`);
    if (config.host !== '127.0.0.1' && config.host !== 'localhost') {
      console.warn('This application is bound to a non-loopback address. Do not expose it beyond an isolated test network.');
    }
  });
}

start();
