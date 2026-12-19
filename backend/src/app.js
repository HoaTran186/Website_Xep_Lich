import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { DomainError, ValidationError } from './domain/errors.js';
import { buildWeeklyRosterPdfBuffer } from './pdf/roster-pdf.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_FRONTEND_DIST = path.resolve(__dirname, '../../frontend/dist');

export function createApp({ repository, supabaseSync = null, frontendDistDir = DEFAULT_FRONTEND_DIST }) {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  // Auto-persist to Supabase PostgreSQL after any successful mutating API request
  if (supabaseSync && supabaseSync.enabled) {
    app.use('/api', (req, res, next) => {
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
        res.on('finish', () => {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            supabaseSync.scheduleSave(repository);
          }
        });
      }
      next();
    });
  }

  // Simple CORS support for local dev tools
  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }
    return next();
  });

  // Health
  app.get('/api/health', (_req, res) => {
    const syncStatus = supabaseSync
      ? supabaseSync.getStatus()
      : { storage: 'local-sqlite', supabaseConnected: false, lastSyncedAt: null, lastError: null };
    res.json({ status: 'ok', dbReady: true, ...syncStatus });
  });

  // Department Groups (FR-020: editable group names)
  app.get('/api/groups', (_req, res, next) => {
    try {
      res.json({ groups: repository.listGroups() });
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/groups/:code', (req, res, next) => {
    try {
      const group = repository.updateGroup(req.params.code, req.body);
      res.json({ group, groups: repository.listGroups() });
    } catch (err) {
      next(err);
    }
  });

  // Employees CRUD
  app.get('/api/employees', (req, res, next) => {
    try {
      const includeInactive = req.query.includeInactive === 'true';
      const employees = repository.listEmployees({ includeInactive });
      res.json({ employees });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/employees', (req, res, next) => {
    try {
      const employee = repository.createEmployee(req.body);
      res.status(201).json({ employee });
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/employees/:id', (req, res, next) => {
    try {
      const employee = repository.updateEmployee(req.params.id, req.body);
      res.json({ employee });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/employees/:id', (req, res, next) => {
    try {
      const hard = req.query.hard === 'true';
      const result = repository.deleteEmployee(req.params.id, { hard });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // Pair Off-Day Constraints CRUD (FR-011)
  app.get('/api/constraints', (req, res, next) => {
    try {
      const includeInactive = req.query.includeInactive === 'true';
      res.json({ constraints: repository.listConstraints({ includeInactive }) });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/constraints', (req, res, next) => {
    try {
      const constraint = repository.createConstraint(req.body);
      res.status(201).json({ constraint });
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/constraints/:id', (req, res, next) => {
    try {
      const constraint = repository.updateConstraint(req.params.id, req.body);
      res.json({ constraint });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/constraints/:id', (req, res, next) => {
    try {
      res.json(repository.deleteConstraint(req.params.id));
    } catch (err) {
      next(err);
    }
  });

  // Weeks & Roster
  app.get('/api/weeks', (_req, res, next) => {
    try {
      res.json({ weeks: repository.listWeeks() });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/weeks/:weekStart', (req, res, next) => {
    try {
      const roster = repository.getWeekRoster(req.params.weekStart);
      res.json(roster);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/weeks/:weekStart/export/pdf', async (req, res, next) => {
    try {
      const roster = repository.getWeekRoster(req.params.weekStart);
      const pdfBuffer = await buildWeeklyRosterPdfBuffer(roster);
      const fileName = `Lich_Truc_Tuan_${roster.weekStart}.pdf`;
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      res.setHeader('Content-Length', pdfBuffer.length);
      res.send(pdfBuffer);
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/weeks/:weekStart/meta', (req, res, next) => {
    try {
      const roster = repository.updateWeekMeta(req.params.weekStart, req.body);
      res.json(roster);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/weeks/:weekStart/exam-day', (req, res, next) => {
    try {
      const roster = repository.setExamDay(req.params.weekStart, req.body);
      res.json(roster);
    } catch (err) {
      next(err);
    }
  });

  app.put('/api/weeks/:weekStart/cells', (req, res, next) => {
    try {
      const roster = repository.batchUpsertCells(req.params.weekStart, req.body?.updates);
      res.json(roster);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/weeks/:weekStart/auto-generate', (req, res, next) => {
    try {
      const result = repository.autoGenerateWeek(req.params.weekStart, req.body || {});
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/weeks/:weekStart/copy-from', (req, res, next) => {
    try {
      const sourceWeekStart = req.body?.sourceWeekStart;
      if (!sourceWeekStart) {
        throw new ValidationError('Missing sourceWeekStart', ['sourceWeekStart is required']);
      }
      const roster = repository.copyFromWeek(req.params.weekStart, sourceWeekStart);
      res.json(roster);
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/weeks/:weekStart/shifts', (req, res, next) => {
    try {
      const roster = repository.clearWeekShifts(req.params.weekStart);
      res.json(roster);
    } catch (err) {
      next(err);
    }
  });

  // FR-023: Undo last bulk week action (clear, auto-generate, copy-from)
  app.post('/api/weeks/:weekStart/undo', (req, res, next) => {
    try {
      const roster = repository.undoLastWeekAction(req.params.weekStart);
      res.json(roster);
    } catch (err) {
      next(err);
    }
  });

  // FR-025: Monthly Event Calendar (pre-scheduled Sát hạch / SH CĐ / KTM)
  app.get('/api/monthly-events', (req, res, next) => {
    try {
      const month = typeof req.query.month === 'string' ? req.query.month : null;
      res.json({ events: repository.listMonthlyEvents({ month }) });
    } catch (err) {
      next(err);
    }
  });

  app.put('/api/monthly-events/:date', (req, res, next) => {
    try {
      const result = repository.upsertMonthlyEvent(req.params.date, req.body || {});
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/monthly-events/:date', (req, res, next) => {
    try {
      const result = repository.deleteMonthlyEvent(req.params.date);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // FR-024: Full JSON Backup & Restore
  app.get('/api/backup/export', (_req, res, next) => {
    try {
      const backup = repository.exportFullBackup();
      const dateStamp = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="Sao_Luu_Lich_Truc_${dateStamp}.json"`
      );
      res.send(JSON.stringify(backup, null, 2));
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/backup/restore', (req, res, next) => {
    try {
      const result = repository.importFullBackup(req.body);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // Unknown /api routes return JSON 404
  app.use('/api', (req, res) => {
    res.status(404).json({
      error: { code: 'NOT_FOUND', message: `Route ${req.method} ${req.originalUrl} not found` }
    });
  });

  // Serve built React SPA when frontend/dist exists
  if (frontendDistDir && fs.existsSync(path.join(frontendDistDir, 'index.html'))) {
    app.use(
      express.static(frontendDistDir, {
        setHeaders(res, filePath) {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-store');
          }
        }
      })
    );
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.sendFile(path.join(frontendDistDir, 'index.html'));
    });
  }

  // Centralized error handler
  app.use((err, _req, res, _next) => {
    if (err instanceof DomainError) {
      return res.status(err.statusCode).json(err.toJSON());
    }
    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'Malformed JSON body', details: [err.message] }
      });
    }
    return res.status(500).json({
      error: { code: 'INTERNAL_ERROR', message: err?.message || 'Unexpected server error' }
    });
  });

  return app;
}
