export const PRODUCT_CATEGORIES = [
  'Groceries',
  'Dairy',
  'Medicines',
  'Cosmetics',
  'Pantry',
  'Other',
] as const;

export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export const STORAGE_LOCATIONS = [
  'Fridge',
  'Freezer',
  'Pantry',
  'Cabinet',
] as const;

export type StorageLocation = (typeof STORAGE_LOCATIONS)[number];

export const QUANTITY_UNITS = [
  'pcs',
  'pack',
  'bottle',
  'jar',
  'box',
  'can',
  'g',
  'kg',
  'ml',
  'L',
  'tab',
] as const;

export type QuantityUnit = (typeof QUANTITY_UNITS)[number];

export const DATE_FORMATS = [
  'YYYY-MM-DD',
  'DD/MM/YYYY',
  'MM/DD/YYYY',
  'MMM D, YYYY',
] as const;

export type DateFormatOption = (typeof DATE_FORMATS)[number];

export const STATUS_TABS = [
  'all',
  'expiring',
  'fresh',
  'expired',
  'archived',
] as const;

export type StatusTab = (typeof STATUS_TABS)[number];

export const SORT_OPTIONS = ['urgency', 'name', 'recent'] as const;

export type SortOption = (typeof SORT_OPTIONS)[number];

export type UrgencyLevel = 'fresh' | 'soon' | 'critical' | 'expired' | 'archived';

export interface Product {
  id: string;
  name: string;
  brandNotes?: string;
  category: ProductCategory;
  quantity: number;
  unit: string;
  purchaseDate?: string; // YYYY-MM-DD
  expiryDate: string; // YYYY-MM-DD
  storageLocation: StorageLocation;
  reminderOffsets: number[]; // days before expiry, e.g. [7, 3, 1, 0]
  imageUrl?: string; // data URL (compressed), /samples/... path, or API upload URL
  imageMeta?: {
    originalBytes?: number;
    compressedBytes?: number;
    mimeType?: string;
  };
  barcode?: string;
  snoozedUntil?: string; // ISO timestamp until which alerts are paused
  status: 'active' | 'consumed';
  consumedAt?: string;
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
}

export interface ProductInput {
  name: string;
  brandNotes?: string;
  category: ProductCategory;
  quantity: number;
  unit: string;
  purchaseDate?: string;
  expiryDate: string;
  storageLocation: StorageLocation;
  reminderOffsets: number[];
  imageUrl?: string;
  imageMeta?: {
    originalBytes?: number;
    compressedBytes?: number;
    mimeType?: string;
  };
  barcode?: string;
}

export interface ReminderNotification {
  id: string;
  dedupeKey: string; // `${productId}:${expiryDate}:${offsetDays}`
  productId: string;
  productName: string;
  category: ProductCategory;
  expiryDate: string;
  offsetDays: number; // e.g., 7, 3, 1, 0, or -1 for overdue alert
  daysRemainingAtTrigger: number;
  title: string;
  message: string;
  urgency: Exclude<UrgencyLevel, 'archived' | 'fresh'>;
  triggeredAt: string; // ISO timestamp
  read: boolean;
  pushSent?: boolean;
}

export interface AppSettings {
  defaultReminderOffsets: number[];
  includeExpiryDayAlert: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string; // HH:MM (24h)
  quietHoursEnd: string; // HH:MM (24h)
  dateFormat: DateFormatOption;
  browserNotificationsEnabled: boolean;
  emailDigestEnabled: boolean;
  emailDigestAddress: string;
  emailDigestTime: string; // HH:MM (24h)
}

export interface KpiSummary {
  expiringSoon: number; // active, 0 <= days <= 7
  critical: number; // active, 0 <= days <= 1
  expired: number; // active, days < 0
  totalActive: number;
  archived: number;
}

export interface BackupPayload {
  schemaVersion: number;
  exportedAt: string;
  products: Product[];
  notifications: ReminderNotification[];
  settings?: AppSettings;
}

export const DEFAULT_REMINDER_OFFSETS = [7, 3, 1] as const;

export const DEFAULT_SETTINGS: AppSettings = {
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
