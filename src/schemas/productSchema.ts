import { z } from 'zod';
import {
  DATE_FORMATS,
  PRODUCT_CATEGORIES,
  STORAGE_LOCATIONS,
} from '../types/product';

export const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export const MAX_IMAGE_FILE_BYTES = 8 * 1024 * 1024; // 8 MB raw limit before client compression
export const ALLOWED_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
] as const;

function isValidCalendarDate(dateStr: string): boolean {
  if (!ISO_DATE_REGEX.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return (
    dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d
  );
}

export const dateStringSchema = z
  .string()
  .trim()
  .refine(isValidCalendarDate, 'Enter a valid date (YYYY-MM-DD)');

export const reminderOffsetSchema = z
  .number()
  .int('Reminder offset must be a whole number')
  .min(0, 'Reminder offset cannot be negative')
  .max(365, 'Reminder offset must be 365 days or fewer');

export const productInputSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Product name must be at least 2 characters')
      .max(80, 'Product name must be 80 characters or fewer'),
    brandNotes: z
      .string()
      .trim()
      .max(240, 'Notes must be 240 characters or fewer')
      .optional(),
    category: z.enum(PRODUCT_CATEGORIES),
    quantity: z
      .number()
      .positive('Quantity must be greater than 0')
      .max(9999, 'Quantity must be 9,999 or less'),
    unit: z
      .string()
      .trim()
      .min(1, 'Unit is required')
      .max(20, 'Unit must be 20 characters or fewer'),
    purchaseDate: z
      .string()
      .trim()
      .optional()
      .refine(
        (v) => !v || isValidCalendarDate(v),
        'Purchase date must be a valid date',
      ),
    expiryDate: dateStringSchema,
    storageLocation: z.enum(STORAGE_LOCATIONS),
    reminderOffsets: z
      .array(reminderOffsetSchema)
      .max(12, 'You can set up to 12 reminder intervals'),
    imageUrl: z.string().optional(),
    imageMeta: z
      .object({
        originalBytes: z.number().optional(),
        compressedBytes: z.number().optional(),
        mimeType: z.string().optional(),
      })
      .optional(),
    barcode: z
      .string()
      .trim()
      .max(48, 'Barcode must be 48 characters or fewer')
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.purchaseDate && data.purchaseDate > data.expiryDate) {
      ctx.addIssue({
        code: 'custom',
        path: ['purchaseDate'],
        message: 'Purchase date cannot be after the expiry date',
      });
    }
  });

export const storedProductSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  brandNotes: z.string().optional(),
  category: z.enum(PRODUCT_CATEGORIES),
  quantity: z.number().positive(),
  unit: z.string().min(1),
  purchaseDate: z.string().optional(),
  expiryDate: dateStringSchema,
  storageLocation: z.enum(STORAGE_LOCATIONS),
  reminderOffsets: z.array(reminderOffsetSchema),
  imageUrl: z.string().optional(),
  imageMeta: z
    .object({
      originalBytes: z.number().optional(),
      compressedBytes: z.number().optional(),
      mimeType: z.string().optional(),
    })
    .optional(),
  barcode: z.string().optional(),
  snoozedUntil: z.string().optional(),
  status: z.enum(['active', 'consumed']),
  consumedAt: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const appSettingsSchema = z.object({
  defaultReminderOffsets: z.array(reminderOffsetSchema).max(12),
  includeExpiryDayAlert: z.boolean(),
  quietHoursEnabled: z.boolean(),
  quietHoursStart: z.string().regex(TIME_HHMM_REGEX, 'Use HH:MM format'),
  quietHoursEnd: z.string().regex(TIME_HHMM_REGEX, 'Use HH:MM format'),
  dateFormat: z.enum(DATE_FORMATS),
  browserNotificationsEnabled: z.boolean(),
  emailDigestEnabled: z.boolean(),
  emailDigestAddress: z
    .string()
    .trim()
    .refine(
      (val) => !val || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val),
      'Enter a valid email address',
    ),
  emailDigestTime: z.string().regex(TIME_HHMM_REGEX, 'Use HH:MM format'),
});

export const backupPayloadSchema = z.object({
  schemaVersion: z.number().int().positive(),
  exportedAt: z.string(),
  products: z.array(storedProductSchema),
  notifications: z.array(z.any()).optional().default([]),
  settings: appSettingsSchema.optional(),
});

export interface ImageValidationResult {
  valid: boolean;
  error?: string;
}

export function validateImageFile(file: File): ImageValidationResult {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_TYPES)[number])) {
    return {
      valid: false,
      error: `Unsupported image type "${file.type || 'unknown'}". Please choose JPEG, PNG, WebP, or HEIC.`,
    };
  }
  if (file.size > MAX_IMAGE_FILE_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    return {
      valid: false,
      error: `Image is too large (${mb} MB). Maximum upload size is 8 MB.`,
    };
  }
  return { valid: true };
}
