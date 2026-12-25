import type { ProductCategory, StorageLocation } from '../types/product';

export interface BarcodeCatalogEntry {
  barcode: string;
  name: string;
  brandNotes: string;
  category: ProductCategory;
  storageLocation: StorageLocation;
  unit: string;
}

/**
 * Minimal offline barcode lookup table for quick demo testing.
 * Production apps can query Open Food Facts API (`https://world.openfoodfacts.org/api/v2/product/{code}.json`).
 */
const DEMO_BARCODE_CATALOG: Record<string, BarcodeCatalogEntry> = {
  '8901234567890': {
    barcode: '8901234567890',
    name: 'Organic Whole Milk',
    brandNotes: 'Pasture-raised farm bottle',
    category: 'Dairy',
    storageLocation: 'Fridge',
    unit: 'bottle',
  },
  '8902345678901': {
    barcode: '8902345678901',
    name: 'Greek Yogurt Cup',
    brandNotes: 'Plain unsweetened',
    category: 'Dairy',
    storageLocation: 'Fridge',
    unit: 'pack',
  },
  '8903456789012': {
    barcode: '8903456789012',
    name: 'Artisan Penne Pasta',
    brandNotes: 'Durum wheat semolina',
    category: 'Pantry',
    storageLocation: 'Pantry',
    unit: 'g',
  },
  '8904567890123': {
    barcode: '8904567890123',
    name: 'Vitamin D3 Drops',
    brandNotes: 'Daily supplement 1000 IU',
    category: 'Medicines',
    storageLocation: 'Cabinet',
    unit: 'bottle',
  },
};

export function lookupDemoBarcode(code: string): BarcodeCatalogEntry | null {
  return DEMO_BARCODE_CATALOG[code.trim()] ?? null;
}

export function isCameraBarcodeSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'BarcodeDetector' in window &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}
