import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDatabase } from './db/database.js';
import { seedDatabaseIfEmpty } from './db/seed-data.js';
import { ScheduleRepository } from './db/repository.js';
import { createSupabaseSync } from './db/supabase-sync.js';
import { createApp } from './app.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 4000);
const host = process.env.HOST || (process.env.RENDER || process.env.PORT ? '0.0.0.0' : '127.0.0.1');
const dbPath = process.env.DB_PATH || path.resolve(__dirname, '../data/schedule.db');

const db = createDatabase(dbPath);
seedDatabaseIfEmpty(db);
const repository = new ScheduleRepository(db);
const supabaseSync = createSupabaseSync(process.env.DATABASE_URL);

// Hydrate from Supabase PostgreSQL before accepting traffic (when DATABASE_URL is configured)
await supabaseSync.init(repository);

const app = createApp({ repository, supabaseSync, requireAdminAuth: true });

const server = app.listen(port, host, () => {
  const mode = supabaseSync.enabled ? 'Supabase PostgreSQL (auto-sync)' : `SQLite: ${dbPath}`;
  console.log(`Website Xep Lich Tuan running at http://${host}:${port} (${mode})`);
});

async function shutdown() {
  await supabaseSync.close().catch(() => {});
  server.close(() => process.exit(0));
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
