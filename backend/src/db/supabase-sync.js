import pg from 'pg';

const { Pool } = pg;

const STATE_ROW_ID = 'primary';

/**
 * Automatic Supabase PostgreSQL persistence adapter.
 *
 * When `DATABASE_URL` (Supabase PostgreSQL connection string) is provided:
 * - Ensures `app_state_backups` exists in Supabase Postgres on startup.
 * - Hydrates the local SQLite engine from Supabase if a saved snapshot exists
 *   (or uploads the initial seeded state on first run).
 * - Automatically persists the full state snapshot to Supabase after every
 *   mutating API request (`POST`, `PUT`, `PATCH`, `DELETE`), serialized cleanly
 *   so Render Free redeploys / container restarts NEVER lose data.
 */
export function createSupabaseSync(connectionString = process.env.DATABASE_URL || '') {
  const trimmed = typeof connectionString === 'string' ? connectionString.trim() : '';
  if (!trimmed) {
    return {
      enabled: false,
      storageMode: 'local-sqlite',
      getStatus() {
        return {
          storage: 'local-sqlite',
          supabaseConnected: false,
          lastSyncedAt: null,
          lastError: null
        };
      },
      async init() {
        return { hydrated: false };
      },
      scheduleSave() {},
      async flush() {},
      async close() {}
    };
  }

  const pool = new Pool({
    connectionString: trimmed,
    ssl: { rejectUnauthorized: false },
    max: 3,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 15000
  });

  let connected = false;
  let lastSyncedAt = null;
  let lastError = null;
  let inFlight = Promise.resolve();
  let pendingRepo = null;

  async function ensureTable() {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS app_state_backups (
        id TEXT PRIMARY KEY,
        payload JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
  }

  async function saveSnapshotNow(repository) {
    const backup = repository.exportFullBackup();
    const now = new Date().toISOString();
    await pool.query(
      `INSERT INTO app_state_backups (id, payload, updated_at)
       VALUES ($1, $2::jsonb, $3::timestamptz)
       ON CONFLICT (id)
       DO UPDATE SET payload = EXCLUDED.payload, updated_at = EXCLUDED.updated_at`,
      [STATE_ROW_ID, JSON.stringify(backup), now]
    );
    connected = true;
    lastSyncedAt = now;
    lastError = null;
  }

  function scheduleSave(repository) {
    pendingRepo = repository;
    inFlight = inFlight
      .then(async () => {
        if (!pendingRepo) return;
        const repoToSave = pendingRepo;
        pendingRepo = null;
        try {
          await saveSnapshotNow(repoToSave);
        } catch (err) {
          lastError = err.message;
          console.error('[SupabaseSync] Failed to persist state:', err.message);
        }
      })
      .catch(() => {});
    return inFlight;
  }

  return {
    enabled: true,
    storageMode: 'supabase-postgres',

    getStatus() {
      return {
        storage: 'supabase-postgres',
        supabaseConnected: connected,
        lastSyncedAt,
        lastError
      };
    },

    async init(repository) {
      try {
        await ensureTable();
        const res = await pool.query(
          'SELECT payload, updated_at FROM app_state_backups WHERE id = $1',
          [STATE_ROW_ID]
        );
        if (res.rows.length > 0 && res.rows[0].payload?.data) {
          repository.importFullBackup(res.rows[0].payload);
          connected = true;
          lastSyncedAt = res.rows[0].updated_at
            ? new Date(res.rows[0].updated_at).toISOString()
            : new Date().toISOString();
          lastError = null;
          console.log(`[SupabaseSync] Hydrated database from Supabase (last synced: ${lastSyncedAt})`);
          return { hydrated: true };
        }

        // First boot on an empty Supabase database: upload initial state immediately
        await saveSnapshotNow(repository);
        console.log('[SupabaseSync] Initialized Supabase table and uploaded initial state.');
        return { hydrated: false, initialized: true };
      } catch (err) {
        lastError = err.message;
        console.error('[SupabaseSync] Startup sync failed (falling back to local SQLite):', err.message);
        return { hydrated: false, error: err.message };
      }
    },

    scheduleSave,

    async flush() {
      await inFlight;
    },

    async close() {
      await inFlight;
      await pool.end();
    }
  };
}
