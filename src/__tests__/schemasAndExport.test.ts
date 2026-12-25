import { describe, expect, it } from 'vitest';
import { productInputSchema } from '../schemas/productSchema';
import { DEFAULT_SETTINGS, type Product } from '../types/product';
import { buildBackupJson, buildProductsCsv, parseImportText } from '../utils/exportImport';

describe('productInputSchema validation', () => {
  it('accepts valid product input', () => {
    const res = productInputSchema.safeParse({
      name: 'Greek Yogurt',
      category: 'Dairy',
      quantity: 2,
      unit: 'pack',
      purchaseDate: '2026-12-20',
      expiryDate: '2026-12-29',
      storageLocation: 'Fridge',
      reminderOffsets: [7, 3, 1],
    });
    expect(res.success).toBe(true);
  });

  it('rejects missing name, invalid calendar date, and purchaseDate > expiryDate', () => {
    expect(
      productInputSchema.safeParse({
        name: ' ',
        category: 'Dairy',
        quantity: 1,
        unit: 'L',
        expiryDate: '2026-12-29',
        storageLocation: 'Fridge',
        reminderOffsets: [7, 3, 1],
      }).success,
    ).toBe(false);

    expect(
      productInputSchema.safeParse({
        name: 'Cheese',
        category: 'Dairy',
        quantity: 1,
        unit: 'g',
        expiryDate: '2026-02-31',
        storageLocation: 'Fridge',
        reminderOffsets: [7],
      }).success,
    ).toBe(false);

    expect(
      productInputSchema.safeParse({
        name: 'Milk',
        category: 'Dairy',
        quantity: 1,
        unit: 'L',
        purchaseDate: '2027-01-10',
        expiryDate: '2027-01-05',
        storageLocation: 'Fridge',
        reminderOffsets: [7],
      }).success,
    ).toBe(false);
  });
});

describe('JSON and CSV export/import round-trip', () => {
  const items: Product[] = [
    {
      id: 'p_1',
      name: 'Artisan "Country" Bread, Sliced',
      brandNotes: 'Fresh bakery loaf',
      category: 'Groceries',
      quantity: 1,
      unit: 'pack',
      expiryDate: '2026-12-30',
      storageLocation: 'Pantry',
      reminderOffsets: [7, 3, 1],
      status: 'active',
      createdAt: '2026-12-25T00:00:00.000Z',
      updatedAt: '2026-12-25T00:00:00.000Z',
    },
  ];

  it('round-trips JSON backup payload cleanly', () => {
    const json = buildBackupJson(items, [], DEFAULT_SETTINGS);
    const parsed = parseImportText(json);
    expect(parsed.format).toBe('json');
    expect(parsed.products).toHaveLength(1);
    expect(parsed.products[0].name).toBe(items[0].name);
  });

  it('round-trips CSV with commas and quotes properly escaped', () => {
    const csv = buildProductsCsv(items);
    const parsed = parseImportText(csv);
    expect(parsed.format).toBe('csv');
    expect(parsed.products).toHaveLength(1);
    expect(parsed.products[0].name).toBe(items[0].name);
    expect(parsed.products[0].reminderOffsets).toEqual([7, 3, 1]);
  });
});
