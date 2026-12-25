import { backupPayloadSchema } from '../schemas/productSchema';
import {
  PRODUCT_CATEGORIES,
  STORAGE_LOCATIONS,
  type AppSettings,
  type BackupPayload,
  type Product,
  type ProductCategory,
  type ReminderNotification,
  type StorageLocation,
} from '../types/product';

export function buildBackupJson(
  products: Product[],
  notifications: ReminderNotification[],
  settings: AppSettings,
): string {
  const payload: BackupPayload = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    products,
    notifications,
    settings,
  };
  return JSON.stringify(payload, null, 2);
}

const CSV_HEADERS = [
  'id',
  'name',
  'brandNotes',
  'category',
  'quantity',
  'unit',
  'purchaseDate',
  'expiryDate',
  'storageLocation',
  'reminderOffsets',
  'barcode',
  'status',
  'createdAt',
] as const;

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildProductsCsv(products: Product[]): string {
  const rows = [CSV_HEADERS.join(',')];
  for (const p of products) {
    const row = [
      p.id,
      p.name,
      p.brandNotes ?? '',
      p.category,
      p.quantity,
      p.unit,
      p.purchaseDate ?? '',
      p.expiryDate,
      p.storageLocation,
      p.reminderOffsets.join('|'),
      p.barcode ?? '',
      p.status,
      p.createdAt,
    ].map(escapeCsvCell);
    rows.push(row.join(','));
  }
  return rows.join('\n');
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

export interface ImportResult {
  products: Product[];
  notifications?: ReminderNotification[];
  settings?: AppSettings;
  format: 'json' | 'csv';
}

export function parseImportText(raw: string): ImportResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('The imported file is empty.');
  }

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new Error('Invalid JSON syntax in backup file.');
    }

    if (Array.isArray(parsed)) {
      const wrapped = backupPayloadSchema.safeParse({
        schemaVersion: 1,
        exportedAt: new Date().toISOString(),
        products: parsed,
        notifications: [],
      });
      if (!wrapped.success) {
        throw new Error(wrapped.error.issues[0]?.message ?? 'Invalid product array JSON.');
      }
      return {
        products: wrapped.data.products,
        format: 'json',
      };
    }

    const result = backupPayloadSchema.safeParse(parsed);
    if (!result.success) {
      throw new Error(result.error.issues[0]?.message ?? 'Backup JSON does not match expected schema.');
    }
    return {
      products: result.data.products,
      notifications: result.data.notifications as ReminderNotification[],
      settings: result.data.settings,
      format: 'json',
    };
  }

  // Parse CSV
  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    throw new Error('CSV file must contain a header row and at least one product row.');
  }
  const headers = parseCsvLine(lines[0]).map((h) => h.trim());
  const nameIdx = headers.indexOf('name');
  const expiryIdx = headers.indexOf('expiryDate');
  if (nameIdx === -1 || expiryIdx === -1) {
    throw new Error('CSV file must include "name" and "expiryDate" columns.');
  }

  const nowIso = new Date().toISOString();
  const products: Product[] = [];

  for (let i = 1; i < lines.length; i += 1) {
    const cols = parseCsvLine(lines[i]);
    const get = (key: string) => {
      const idx = headers.indexOf(key);
      return idx >= 0 ? (cols[idx] ?? '').trim() : '';
    };

    const name = get('name');
    const expiryDate = get('expiryDate');
    if (!name || !/^\d{4}-\d{2}-\d{2}$/.test(expiryDate)) {
      throw new Error(`Row ${i + 1} has an invalid name or expiryDate (expected YYYY-MM-DD).`);
    }

    const rawCategory = get('category') as ProductCategory;
    const category = PRODUCT_CATEGORIES.includes(rawCategory) ? rawCategory : 'Other';
    const rawStorage = get('storageLocation') as StorageLocation;
    const storageLocation = STORAGE_LOCATIONS.includes(rawStorage) ? rawStorage : 'Pantry';
    const rawQty = Number(get('quantity'));
    const offsetsRaw = get('reminderOffsets');
    const reminderOffsets = offsetsRaw
      ? offsetsRaw
          .split(/[|;]/)
          .map((n) => Number(n.trim()))
          .filter((n) => Number.isFinite(n) && n >= 0 && n <= 365)
      : [7, 3, 1];

    products.push({
      id: get('id') || `imp_${Date.now()}_${i}`,
      name,
      brandNotes: get('brandNotes') || undefined,
      category,
      quantity: Number.isFinite(rawQty) && rawQty > 0 ? rawQty : 1,
      unit: get('unit') || 'pcs',
      purchaseDate: get('purchaseDate') || undefined,
      expiryDate,
      storageLocation,
      reminderOffsets,
      barcode: get('barcode') || undefined,
      status: get('status') === 'consumed' ? 'consumed' : 'active',
      createdAt: get('createdAt') || nowIso,
      updatedAt: nowIso,
    });
  }

  return { products, format: 'csv' };
}

export function triggerFileDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
