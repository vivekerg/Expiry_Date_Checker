import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type Product,
  type ReminderNotification,
} from '../types/product';

export type StorageBackendKind = 'indexeddb' | 'localstorage' | 'api';

export interface ExpiryRepository {
  readonly kind: StorageBackendKind;
  readonly label: string;
  getProducts(): Promise<Product[]>;
  saveProduct(product: Product): Promise<Product>;
  saveProductsBulk(products: Product[]): Promise<void>;
  deleteProduct(id: string): Promise<void>;
  clearProducts(): Promise<void>;
  getNotifications(): Promise<ReminderNotification[]>;
  saveNotifications(notifications: ReminderNotification[]): Promise<void>;
  getSettings(): Promise<AppSettings>;
  saveSettings(settings: AppSettings): Promise<AppSettings>;
}

const DB_NAME = 'expiry-date-checker-db';
const DB_VERSION = 1;
const STORE_PRODUCTS = 'products';
const STORE_NOTIFICATIONS = 'notifications';
const STORE_META = 'meta';
const SETTINGS_KEY = 'app_settings';

const LS_PRODUCTS_KEY = 'edc_products_v1';
const LS_NOTIFICATIONS_KEY = 'edc_notifications_v1';
const LS_SETTINGS_KEY = 'edc_settings_v1';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PRODUCTS)) {
        db.createObjectStore(STORE_PRODUCTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_NOTIFICATIONS)) {
        db.createObjectStore(STORE_NOTIFICATIONS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

function idbReq<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
  });
}

class IndexedDbRepository implements ExpiryRepository {
  readonly kind = 'indexeddb' as const;
  readonly label = 'IndexedDB (Local Browser)';
  private dbPromise: Promise<IDBDatabase>;

  constructor() {
    this.dbPromise = openDatabase();
  }

  async getProducts(): Promise<Product[]> {
    const db = await this.dbPromise;
    const tx = db.transaction(STORE_PRODUCTS, 'readonly');
    const items = (await idbReq(tx.objectStore(STORE_PRODUCTS).getAll())) as Product[];
    return items ?? [];
  }

  async saveProduct(product: Product): Promise<Product> {
    const db = await this.dbPromise;
    const tx = db.transaction(STORE_PRODUCTS, 'readwrite');
    await idbReq(tx.objectStore(STORE_PRODUCTS).put(product));
    return product;
  }

  async saveProductsBulk(products: Product[]): Promise<void> {
    const db = await this.dbPromise;
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PRODUCTS, 'readwrite');
      const store = tx.objectStore(STORE_PRODUCTS);
      for (const p of products) store.put(p);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Bulk product save failed'));
    });
  }

  async deleteProduct(id: string): Promise<void> {
    const db = await this.dbPromise;
    const tx = db.transaction(STORE_PRODUCTS, 'readwrite');
    await idbReq(tx.objectStore(STORE_PRODUCTS).delete(id));
  }

  async clearProducts(): Promise<void> {
    const db = await this.dbPromise;
    const tx = db.transaction(STORE_PRODUCTS, 'readwrite');
    await idbReq(tx.objectStore(STORE_PRODUCTS).clear());
  }

  async getNotifications(): Promise<ReminderNotification[]> {
    const db = await this.dbPromise;
    const tx = db.transaction(STORE_NOTIFICATIONS, 'readonly');
    const items = (await idbReq(tx.objectStore(STORE_NOTIFICATIONS).getAll())) as ReminderNotification[];
    return (items ?? []).sort(
      (a, b) => new Date(b.triggeredAt).getTime() - new Date(a.triggeredAt).getTime(),
    );
  }

  async saveNotifications(notifications: ReminderNotification[]): Promise<void> {
    const db = await this.dbPromise;
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NOTIFICATIONS, 'readwrite');
      const store = tx.objectStore(STORE_NOTIFICATIONS);
      store.clear();
      for (const n of notifications) store.put(n);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Saving notifications failed'));
    });
  }

  async getSettings(): Promise<AppSettings> {
    const db = await this.dbPromise;
    const tx = db.transaction(STORE_META, 'readonly');
    const record = (await idbReq(tx.objectStore(STORE_META).get(SETTINGS_KEY))) as
      | { key: string; value: AppSettings }
      | undefined;
    return record?.value ? { ...DEFAULT_SETTINGS, ...record.value } : { ...DEFAULT_SETTINGS };
  }

  async saveSettings(settings: AppSettings): Promise<AppSettings> {
    const db = await this.dbPromise;
    const tx = db.transaction(STORE_META, 'readwrite');
    await idbReq(tx.objectStore(STORE_META).put({ key: SETTINGS_KEY, value: settings }));
    return settings;
  }
}

class LocalStorageRepository implements ExpiryRepository {
  readonly kind = 'localstorage' as const;
  readonly label = 'LocalStorage (Fallback)';

  async getProducts(): Promise<Product[]> {
    try {
      const raw = localStorage.getItem(LS_PRODUCTS_KEY);
      return raw ? (JSON.parse(raw) as Product[]) : [];
    } catch {
      return [];
    }
  }

  async saveProduct(product: Product): Promise<Product> {
    const list = await this.getProducts();
    const idx = list.findIndex((p) => p.id === product.id);
    if (idx >= 0) list[idx] = product;
    else list.push(product);
    localStorage.setItem(LS_PRODUCTS_KEY, JSON.stringify(list));
    return product;
  }

  async saveProductsBulk(products: Product[]): Promise<void> {
    const list = await this.getProducts();
    const map = new Map(list.map((p) => [p.id, p]));
    for (const p of products) map.set(p.id, p);
    localStorage.setItem(LS_PRODUCTS_KEY, JSON.stringify(Array.from(map.values())));
  }

  async deleteProduct(id: string): Promise<void> {
    const list = (await this.getProducts()).filter((p) => p.id !== id);
    localStorage.setItem(LS_PRODUCTS_KEY, JSON.stringify(list));
  }

  async clearProducts(): Promise<void> {
    localStorage.removeItem(LS_PRODUCTS_KEY);
  }

  async getNotifications(): Promise<ReminderNotification[]> {
    try {
      const raw = localStorage.getItem(LS_NOTIFICATIONS_KEY);
      return raw ? (JSON.parse(raw) as ReminderNotification[]) : [];
    } catch {
      return [];
    }
  }

  async saveNotifications(notifications: ReminderNotification[]): Promise<void> {
    localStorage.setItem(LS_NOTIFICATIONS_KEY, JSON.stringify(notifications));
  }

  async getSettings(): Promise<AppSettings> {
    try {
      const raw = localStorage.getItem(LS_SETTINGS_KEY);
      return raw
        ? { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<AppSettings>) }
        : { ...DEFAULT_SETTINGS };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  async saveSettings(settings: AppSettings): Promise<AppSettings> {
    localStorage.setItem(LS_SETTINGS_KEY, JSON.stringify(settings));
    return settings;
  }
}

class RestApiRepository implements ExpiryRepository {
  readonly kind = 'api' as const;
  label = 'REST API Backend';
  private baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });
    if (!res.ok) {
      throw new Error(`API ${res.status}: ${await res.text()}`);
    }
    return (await res.json()) as T;
  }

  async checkHealth(): Promise<void> {
    const data = await this.request<{ ok: boolean; backend?: string }>('/api/health');
    if (data.backend === 'mongodb') {
      this.label = 'MongoDB REST API';
    } else if (data.backend === 'json-fallback') {
      this.label = 'REST API (JSON Fallback)';
    }
  }

  async getProducts(): Promise<Product[]> {
    const data = await this.request<{ products: Product[] }>('/api/products');
    return data.products;
  }

  async saveProduct(product: Product): Promise<Product> {
    const data = await this.request<{ product: Product }>(`/api/products/${product.id}`, {
      method: 'PUT',
      body: JSON.stringify(product),
    });
    return data.product;
  }

  async saveProductsBulk(products: Product[]): Promise<void> {
    await this.request('/api/products/bulk', {
      method: 'POST',
      body: JSON.stringify({ products }),
    });
  }

  async deleteProduct(id: string): Promise<void> {
    await this.request(`/api/products/${id}`, { method: 'DELETE' });
  }

  async clearProducts(): Promise<void> {
    await this.request('/api/products', { method: 'DELETE' });
  }

  async getNotifications(): Promise<ReminderNotification[]> {
    const data = await this.request<{ notifications: ReminderNotification[] }>('/api/notifications');
    return data.notifications;
  }

  async saveNotifications(notifications: ReminderNotification[]): Promise<void> {
    await this.request('/api/notifications', {
      method: 'PUT',
      body: JSON.stringify({ notifications }),
    });
  }

  async getSettings(): Promise<AppSettings> {
    const data = await this.request<{ settings: AppSettings }>('/api/settings');
    return { ...DEFAULT_SETTINGS, ...data.settings };
  }

  async saveSettings(settings: AppSettings): Promise<AppSettings> {
    const data = await this.request<{ settings: AppSettings }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    });
    return data.settings;
  }
}

export const API_URL_OVERRIDE_KEY = 'edc_api_base_url';

/**
 * Factory that picks MongoDB REST API mode when VITE_STORAGE_MODE=api or a user
 * sets a custom API URL in Settings, otherwise uses IndexedDB (offline-ready) with
 * seamless fallback to LocalStorage.
 */
export async function createExpiryRepository(): Promise<ExpiryRepository> {
  const mode = import.meta.env.VITE_STORAGE_MODE;
  let savedOverride = '';
  try {
    savedOverride = localStorage.getItem(API_URL_OVERRIDE_KEY)?.trim() ?? '';
  } catch {
    savedOverride = '';
  }
  const apiBase = savedOverride || import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001';

  if (mode === 'api' || savedOverride) {
    try {
      const apiRepo = new RestApiRepository(apiBase);
      await apiRepo.checkHealth();
      return apiRepo;
    } catch (err) {
      console.warn('[Storage] API unreachable, falling back to IndexedDB:', err);
    }
  }

  try {
    const idb = new IndexedDbRepository();
    await idb.getSettings();
    return idb;
  } catch (err) {
    console.warn('[Storage] IndexedDB unavailable, falling back to LocalStorage:', err);
    return new LocalStorageRepository();
  }
}
