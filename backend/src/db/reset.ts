import fs from 'node:fs';
import { config } from '../config';
import { closeDb } from './connection';
import { runMigrations } from './migrate';
import { seedDatabase } from './seed';

closeDb();
if (config.dbFile !== ':memory:') {
  for (const suffix of ['', '-journal', '-wal', '-shm']) {
    if (fs.existsSync(config.dbFile + suffix)) fs.unlinkSync(config.dbFile + suffix);
  }
}
for (const folder of ['documents', 'attachments', 'avatars']) {
  fs.rmSync(`${config.storageDir}/${folder}`, { recursive: true, force: true });
}
runMigrations();
console.log('Database recreated with fictional seed data:', seedDatabase());
