/**
 * Companion REST API server for Expiry Date Checker.
 * Persists to MongoDB when MONGODB_URI is set (Atlas or local Docker),
 * or falls back cleanly to server/data.json during local zero-config dev.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createServerStore } from './db.mjs';
import { evaluateServerReminders } from './reminderCron.mjs';

const PORT = Number(process.env.PORT || 3001);
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || '*';
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || './server/uploads');

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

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

async function start() {
  const store = await createServerStore();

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
        return sendJson(res, 200, { ok: true, ...store.status(), uploadsDir: UPLOAD_DIR });
      }

      if (pathname === '/api/products' && req.method === 'GET') {
        const products = await store.getProducts();
        return sendJson(res, 200, { products });
      }

      if (pathname === '/api/products' && req.method === 'DELETE') {
        await store.clearProducts();
        return sendJson(res, 200, { ok: true });
      }

      if (pathname === '/api/products/bulk' && req.method === 'POST') {
        const body = await readBody(req);
        const count = await store.bulkUpsertProducts(Array.isArray(body.products) ? body.products : []);
        return sendJson(res, 200, { ok: true, count });
      }

      if (pathname.startsWith('/api/products/') && req.method === 'PUT') {
        const id = decodeURIComponent(pathname.slice('/api/products/'.length));
        const body = await readBody(req);
        const product = await store.upsertProduct({ ...body, id });
        return sendJson(res, 200, { product });
      }

      if (pathname.startsWith('/api/products/') && req.method === 'DELETE') {
        const id = decodeURIComponent(pathname.slice('/api/products/'.length));
        await store.deleteProduct(id);
        return sendJson(res, 200, { ok: true });
      }

      if (pathname === '/api/notifications' && req.method === 'GET') {
        const notifications = await store.getNotifications();
        return sendJson(res, 200, { notifications });
      }

      if (pathname === '/api/notifications' && req.method === 'PUT') {
        const body = await readBody(req);
        await store.replaceNotifications(Array.isArray(body.notifications) ? body.notifications : []);
        return sendJson(res, 200, { ok: true });
      }

      if (pathname === '/api/settings' && req.method === 'GET') {
        const settings = await store.getSettings();
        return sendJson(res, 200, { settings });
      }

      if (pathname === '/api/settings' && req.method === 'PUT') {
        const body = await readBody(req);
        const settings = await store.updateSettings(body);
        return sendJson(res, 200, { settings });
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
        const [products, notifications, settings] = await Promise.all([
          store.getProducts(),
          store.getNotifications(),
          store.getSettings(),
        ]);
        const snapshot = { products, notifications, settings };
        const added = evaluateServerReminders(snapshot);
        if (added.length > 0) {
          await store.insertNotificationsDeduped(added);
        }
        return sendJson(res, 200, { triggeredCount: added.length, added });
      }

      if (pathname === '/api/digest/send' && req.method === 'POST') {
        const [products, settings] = await Promise.all([
          store.getProducts(),
          store.getSettings(),
        ]);
        const flagged = products.filter((p) => p.status === 'active');
        return sendJson(res, 202, {
          stubbed: true,
          recipient: settings.emailDigestAddress || null,
          itemsScanned: flagged.length,
          note: 'Email sending is stubbed. Configure RESEND_API_KEY or SMTP in production.',
        });
      }

      return sendJson(res, 404, { error: `Unknown endpoint: ${pathname}` });
    } catch (err) {
      return sendJson(res, 400, { error: err instanceof Error ? err.message : 'Request failed' });
    }
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(
      `Expiry Date Checker API listening on http://0.0.0.0:${PORT} (backend: ${store.kind})`,
    );
  });

  const shutdown = async () => {
    server.close();
    await store.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
