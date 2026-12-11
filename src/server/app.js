import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DomainError, ValidationError } from '../domain/errors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_INDEX_PATH = path.resolve(__dirname, '../../public/index.html');

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) {
    return {};
  }
  try {
    const parsed = JSON.parse(raw);
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new ValidationError('Invalid JSON payload', [
        'Request body must be a JSON object'
      ]);
    }
    return parsed;
  } catch (err) {
    if (err instanceof DomainError) throw err;
    throw new ValidationError('Malformed JSON body', [err.message]);
  }
}

export function createApp({ scheduler } = {}) {
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      const { pathname } = url;

      if (req.method === 'GET' && pathname === '/health') {
        return sendJson(res, 200, { status: 'ok' });
      }

      if (req.method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
        if (fs.existsSync(PUBLIC_INDEX_PATH)) {
          const html = fs.readFileSync(PUBLIC_INDEX_PATH, 'utf8');
          res.writeHead(200, {
            'Content-Type': 'text/html; charset=utf-8',
            'Content-Length': Buffer.byteLength(html)
          });
          return res.end(html);
        }
        return sendJson(res, 404, {
          error: { code: 'NOT_FOUND', message: 'UI not built yet' }
        });
      }

      if (req.method === 'POST' && pathname === '/api/appointments') {
        const body = await readJsonBody(req);
        const appointment = scheduler.createAppointment(body);
        return sendJson(res, 201, { appointment });
      }

      if (req.method === 'GET' && pathname === '/api/appointments') {
        const includeCancelledParam = url.searchParams.get('includeCancelled');
        let includeCancelled = false;
        if (includeCancelledParam !== null) {
          if (includeCancelledParam === 'true') includeCancelled = true;
          else if (includeCancelledParam === 'false') includeCancelled = false;
          else {
            throw new ValidationError('Invalid query parameter', [
              'includeCancelled must be "true" or "false"'
            ]);
          }
        }
        const appointments = scheduler.listAppointments({
          assignee: url.searchParams.get('assignee') || undefined,
          date: url.searchParams.get('date') || undefined,
          timezoneOffset: url.searchParams.get('timezoneOffset') || undefined,
          includeCancelled
        });
        return sendJson(res, 200, { appointments, total: appointments.length });
      }

      const cancelMatch = /^\/api\/appointments\/([^/]+)\/cancel$/.exec(pathname);
      if (req.method === 'POST' && cancelMatch) {
        const id = decodeURIComponent(cancelMatch[1]);
        const appointment = scheduler.cancelAppointment(id);
        return sendJson(res, 200, { appointment });
      }

      if (req.method === 'GET' && pathname === '/api/slots/next-available') {
        const rawDuration = url.searchParams.get('durationMinutes');
        const durationMinutes =
          rawDuration !== null && rawDuration.trim() !== '' ? Number(rawDuration) : NaN;
        const slot = scheduler.findNextAvailableSlot({
          assignee: url.searchParams.get('assignee') || '',
          date: url.searchParams.get('date') || '',
          durationMinutes,
          earliestStart: url.searchParams.get('earliestStart') || undefined,
          workdayStart: url.searchParams.get('workdayStart') || undefined,
          workdayEnd: url.searchParams.get('workdayEnd') || undefined,
          timezoneOffset: url.searchParams.get('timezoneOffset') || undefined
        });
        return sendJson(res, 200, {
          available: slot !== null,
          slot,
          message: slot
            ? 'Found next available slot'
            : 'No available slot found within workday hours'
        });
      }

      return sendJson(res, 404, {
        error: { code: 'NOT_FOUND', message: `Route ${req.method} ${pathname} not found` }
      });
    } catch (err) {
      if (err instanceof DomainError) {
        return sendJson(res, err.statusCode, err.toJSON());
      }
      return sendJson(res, 500, {
        error: { code: 'INTERNAL_ERROR', message: err?.message || 'Unexpected error' }
      });
    }
  });
}
