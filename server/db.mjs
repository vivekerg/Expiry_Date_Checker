/**
 * Unified server persistence adapter:
 * - Uses MongoDB (via Mongoose) when MONGODB_URI is configured.
 * - Falls back cleanly to a local JSON file when MONGODB_URI is unset for instant dev testing.
 */
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { NotificationModel, ProductModel, SettingsModel } from './models.mjs';

export const DEFAULT_SETTINGS = {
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

function stripMongoInternal(doc) {
  if (!doc) return doc;
  const { _id, userId: _userId, ...rest } = doc;
  return rest;
}

class MongoStore {
  constructor(uri, dbName) {
    this.kind = 'mongodb';
    this.uri = uri;
    this.dbName = dbName;
  }

  async connect() {
    await mongoose.connect(this.uri, {
      dbName: this.dbName || undefined,
      serverSelectionTimeoutMS: 8000,
    });
    await Promise.all([
      ProductModel.syncIndexes(),
      NotificationModel.syncIndexes(),
      SettingsModel.syncIndexes(),
    ]);
  }

  async close() {
    await mongoose.disconnect();
  }

  status() {
    return {
      backend: 'mongodb',
      connected: mongoose.connection.readyState === 1,
      dbName: mongoose.connection.name || this.dbName,
    };
  }

  async getProducts() {
    const docs = await ProductModel.find({ userId: 'default' }).lean();
    return docs.map(stripMongoInternal);
  }

  async upsertProduct(product) {
    const nowIso = new Date().toISOString();
    const doc = {
      ...product,
      userId: 'default',
      createdAt: product.createdAt || nowIso,
      updatedAt: product.updatedAt || nowIso,
    };
    await ProductModel.findOneAndUpdate(
      { id: product.id },
      { $set: doc },
      { upsert: true, returnDocument: 'after', runValidators: true },
    );
    return stripMongoInternal(doc);
  }

  async bulkUpsertProducts(products) {
    const nowIso = new Date().toISOString();
    const ops = products
      .filter((p) => p && p.id)
      .map((p) => ({
        updateOne: {
          filter: { id: p.id },
          update: {
            $set: {
              ...p,
              userId: 'default',
              createdAt: p.createdAt || nowIso,
              updatedAt: p.updatedAt || nowIso,
            },
          },
          upsert: true,
        },
      }));
    if (ops.length > 0) {
      await ProductModel.bulkWrite(ops);
    }
    return ProductModel.countDocuments({ userId: 'default' });
  }

  async deleteProduct(id) {
    await Promise.all([
      ProductModel.deleteOne({ id }),
      NotificationModel.deleteMany({ productId: id }),
    ]);
  }

  async clearProducts() {
    await Promise.all([
      ProductModel.deleteMany({ userId: 'default' }),
      NotificationModel.deleteMany({ userId: 'default' }),
    ]);
  }

  async getNotifications() {
    const docs = await NotificationModel.find({ userId: 'default' })
      .sort({ triggeredAt: -1 })
      .lean();
    return docs.map(stripMongoInternal);
  }

  async replaceNotifications(notifications) {
    await NotificationModel.deleteMany({ userId: 'default' });
    const seen = new Set();
    const docs = [];
    for (const n of notifications) {
      if (!n || !n.id || !n.dedupeKey || seen.has(n.dedupeKey)) continue;
      seen.add(n.dedupeKey);
      docs.push({ ...n, userId: 'default' });
    }
    if (docs.length > 0) {
      await NotificationModel.insertMany(docs, { ordered: false });
    }
  }

  async insertNotificationsDeduped(notifications) {
    let inserted = 0;
    for (const n of notifications) {
      if (!n || !n.dedupeKey) continue;
      const res = await NotificationModel.updateOne(
        { dedupeKey: n.dedupeKey },
        { $setOnInsert: { ...n, userId: 'default' } },
        { upsert: true },
      );
      if (res.upsertedCount > 0) inserted += 1;
    }
    return inserted;
  }

  async getSettings() {
    const doc = await SettingsModel.findOne({ userId: 'default' }).lean();
    return doc ? { ...DEFAULT_SETTINGS, ...stripMongoInternal(doc) } : { ...DEFAULT_SETTINGS };
  }

  async updateSettings(patch) {
    const current = await this.getSettings();
    const next = { ...current, ...patch, updatedAt: new Date().toISOString() };
    await SettingsModel.findOneAndUpdate(
      { userId: 'default' },
      { $set: { ...next, userId: 'default' } },
      { upsert: true, returnDocument: 'after', runValidators: true },
    );
    return next;
  }
}

class JsonFileStore {
  constructor(dataFile) {
    this.kind = 'json-fallback';
    this.dataFile = path.resolve(dataFile);
    fs.mkdirSync(path.dirname(this.dataFile), { recursive: true });
  }

  async connect() {}
  async close() {}

  status() {
    return { backend: 'json-fallback', connected: true, dataFile: this.dataFile };
  }

  _read() {
    try {
      const parsed = JSON.parse(fs.readFileSync(this.dataFile, 'utf8'));
      return {
        products: Array.isArray(parsed.products) ? parsed.products : [],
        notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
        settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
      };
    } catch {
      return { products: [], notifications: [], settings: { ...DEFAULT_SETTINGS } };
    }
  }

  _write(db) {
    fs.writeFileSync(this.dataFile, JSON.stringify(db, null, 2), 'utf8');
  }

  async getProducts() {
    return this._read().products;
  }

  async upsertProduct(product) {
    const db = this._read();
    const idx = db.products.findIndex((p) => p.id === product.id);
    if (idx >= 0) db.products[idx] = product;
    else db.products.push(product);
    this._write(db);
    return product;
  }

  async bulkUpsertProducts(products) {
    const db = this._read();
    const map = new Map(db.products.map((p) => [p.id, p]));
    for (const p of products) {
      if (p && p.id) map.set(p.id, p);
    }
    db.products = Array.from(map.values());
    this._write(db);
    return db.products.length;
  }

  async deleteProduct(id) {
    const db = this._read();
    db.products = db.products.filter((p) => p.id !== id);
    db.notifications = db.notifications.filter((n) => n.productId !== id);
    this._write(db);
  }

  async clearProducts() {
    const db = this._read();
    db.products = [];
    db.notifications = [];
    this._write(db);
  }

  async getNotifications() {
    return this._read().notifications;
  }

  async replaceNotifications(notifications) {
    const db = this._read();
    db.notifications = Array.isArray(notifications) ? notifications : [];
    this._write(db);
  }

  async insertNotificationsDeduped(notifications) {
    const db = this._read();
    const seen = new Set(db.notifications.map((n) => n.dedupeKey));
    const added = [];
    for (const n of notifications) {
      if (!n || !n.dedupeKey || seen.has(n.dedupeKey)) continue;
      seen.add(n.dedupeKey);
      added.push(n);
    }
    if (added.length > 0) {
      db.notifications = [...added, ...db.notifications];
      this._write(db);
    }
    return added.length;
  }

  async getSettings() {
    return this._read().settings;
  }

  async updateSettings(patch) {
    const db = this._read();
    db.settings = { ...db.settings, ...patch };
    this._write(db);
    return db.settings;
  }
}

export async function createServerStore() {
  const mongoUri = process.env.MONGODB_URI?.trim();
  const dbName = process.env.MONGODB_DB_NAME?.trim() || 'expiry_date_checker';
  const dataFile = process.env.DATA_FILE || './server/data.json';

  if (mongoUri) {
    const store = new MongoStore(mongoUri, dbName);
    await store.connect();
    console.log(`[DB] Connected to MongoDB (${dbName})`);
    return store;
  }

  const fallback = new JsonFileStore(dataFile);
  console.log(`[DB] MONGODB_URI not set — using JSON dev fallback (${fallback.dataFile})`);
  return fallback;
}
