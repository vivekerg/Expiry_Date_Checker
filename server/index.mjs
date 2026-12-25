/**
 * Zero-dependency companion REST API server for Expiry Date Checker.
 * Supports:
 * - GET/PUT/DELETE /api/products & POST /api/products/bulk
 * - GET/PUT /api/notifications
 * - GET/PUT /api/settings
 * - POST /api/uploads (saves base64 data URL image into server/uploads/)
 * - POST /api/digest/send (stubbed email digest endpoint)
 * - POST /api/cron/check-reminders (deduplicated reminder evaluator)
 *
 * Swap JSON file persistence with Postgres (`server/schema.sql`) and S3/Supabase storage for production.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { evaluateServerReminders } from './reminderCron.mjs';

const PORT = Number(process.env.PORT || 3001);
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || '*';
const DATA_FILE = path.resolve(process.env.DATA_FILE || './server/data.json');
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || './server/uploads');

fs.mkdirSync(UPLOAD_DIR, { recursive: true });
fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });

const DEFAULT_SETTINGS = {
  defaultReminderOffsets: [7, 3, 1],
  includeExpiryDayAlert: true,
  quietHoursEnabled: true,
  quietHoursStart: '22:00',
  quietHoursEnd: '07:30',
  dateFormat: 'MMM D, YYYY',
  browserNotificationsEnabled: false,
  emailDigestEnabled: false,
  emailDigestAddress: '',
  emailDigestTime: '08:00',
};

function readDb() {
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      products: Array.isArray(parsed.products) ? parsed.products : [],
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
    };
  } catch {
    return { products: [], notifications: [], settings: { ...DEFAULT_SETTINGS } };
  }
}

function writeDb(db) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2), 'utf8');
}

function sendJson(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
    'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 10 * 1024 * 1024) {
        reject(new Error('Payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!data) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
      'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    return res.end();
  }

  const url = new URL(req.url || '/', `http://localhost:${PORT}`);
  const pathname = url.pathname;

  try {
    if (pathname === '/api/health' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, mode: 'dev-json-file', uploadsDir: UPLOAD_DIR });
    }

    if (pathname === '/api/products' && req.method === 'GET') {
      return sendJson(res, 200, { products: readDb().products });
    }

    if (pathname === '/api/products' && req.method === 'DELETE') {
      const db = readDb();
      db.products = [];
      writeDb(db);
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === '/api/products/bulk' && req.method === 'POST') {
      const body = await readBody(req);
      const db = readDb();
      const map = new Map(db.products.map((p) => [p.id, p]));
      for (const p of body.products || []) {
        if (p && p.id) map.set(p.id, p);
      }
      db.products = Array.from(map.values());
      writeDb(db);
      return sendJson(res, 200, { ok: true, count: db.products.length });
    }

    if (pathname.startsWith('/api/products/') && req.method === 'PUT') {
      const id = decodeURIComponent(pathname.slice('/api/products/'.length));
      const body = await readBody(req);
      const db = readDb();
      const product = { ...body, id };
      const idx = db.products.findIndex((p) => p.id === id);
      if (idx >= 0) db.products[idx] = product;
      else db.products.push(product);
      writeDb(db);
      return sendJson(res, 200, { product });
    }

    if (pathname.startsWith('/api/products/') && req.method === 'DELETE') {
      const id = decodeURIComponent(pathname.slice('/api/products/'.length));
      const db = readDb();
      db.products = db.products.filter((p) => p.id !== id);
      db.notifications = db.notifications.filter((n) => n.productId !== id);
      writeDb(db);
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === '/api/notifications' && req.method === 'GET') {
      return sendJson(res, 200, { notifications: readDb().notifications });
    }

    if (pathname === '/api/notifications' && req.method === 'PUT') {
      const body = await readBody(req);
      const db = readDb();
      db.notifications = Array.isArray(body.notifications) ? body.notifications : [];
      writeDb(db);
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === '/api/settings' && req.method === 'GET') {
      return sendJson(res, 200, { settings: readDb().settings });
    }

    if (pathname === '/api/settings' && req.method === 'PUT') {
      const body = await readBody(req);
      const db = readDb();
      db.settings = { ...db.settings, ...body };
      writeDb(db);
      return sendJson(res, 200, { settings: db.settings });
    }

    if (pathname === '/api/uploads' && req.method === 'POST') {
      const body = await readBody(req);
      const dataUrl = String(body.dataUrl || '');
      const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/);
      if (!match) {
        return sendJson(res, 400, { error: 'Expected base64 image dataUrl (png/jpeg/webp).' });
      }
      const ext = match[1] === 'jpg' ? 'jpeg' : match[1];
      const safeName = `img_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
      fs.writeFileSync(path.join(UPLOAD_DIR, safeName), Buffer.from(match[2], 'base64'));
      return sendJson(res, 201, { url: `/uploads/${safeName}`, filename: safeName });
    }

    if (pathname.startsWith('/uploads/') && req.method === 'GET') {
      const filename = path.basename(pathname.slice('/uploads/'.length));
      const fullPath = path.join(UPLOAD_DIR, filename);
      if (!fs.existsSync(fullPath)) return sendJson(res, 404, { error: 'Not found' });
      const ext = path.extname(fullPath).slice(1);
      res.writeHead(200, { 'Content-Type': `image/${ext === 'jpg' ? 'jpeg' : ext}` });
      return fs.createReadStream(fullPath).pipe(res);
    }

    if (pathname === '/api/cron/check-reminders' && req.method === 'POST') {
      const db = readDb();
      const added = evaluateServerReminders(db);
      if (added.length > 0) writeDb(db);
      return sendJson(res, 200, { triggeredCount: added.length, added });
    }

    if (pathname === '/api/digest/send' && req.method === 'POST') {
      const db = readDb();
      const flagged = db.products.filter((p) => p.status === 'active');
      return sendJson(res, 202, {
        stubbed: true,
        recipient: db.settings.emailDigestAddress || null,
        itemsScanned: flagged.length,
        note: 'Email sending is stubbed. Configure RESEND_API_KEY or SMTP in production.',
      });
    }

    return sendJson(res, 404, { error: `Unknown endpoint: ${pathname}` });
  } catch (err) {
    return sendJson(res, 400, { error: err instanceof Error ? err.message : 'Request failed' });
  }
});

server.listen(PORT, () => {
  console.log(`Expiry Date Checker API listening on http://localhost:${PORT}`);
});
