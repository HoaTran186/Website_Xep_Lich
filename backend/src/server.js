import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDatabase } from './db/database.js';
import { seedDatabaseIfEmpty } from './db/seed-data.js';
import { ScheduleRepository } from './db/repository.js';
import { createApp } from './app.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 4000);
const host = process.env.HOST || (process.env.RENDER || process.env.PORT ? '0.0.0.0' : '127.0.0.1');
const dbPath = process.env.DB_PATH || path.resolve(__dirname, '../data/schedule.db');

const db = createDatabase(dbPath);
seedDatabaseIfEmpty(db);
const repository = new ScheduleRepository(db);
const app = createApp({ repository });

app.listen(port, host, () => {
  console.log(`Website Xep Lich Tuan running at http://${host}:${port} (SQLite: ${dbPath})`);
});
