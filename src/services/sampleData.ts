import type { Product } from '../types/product';
import { addDaysToDateKey } from '../utils/dateUtils';

import milkImg from '../assets/samples/milk.jpg?inline';
import berriesImg from '../assets/samples/berries.jpg?inline';
import yogurtImg from '../assets/samples/yogurt.jpg?inline';
import spinachImg from '../assets/samples/spinach.jpg?inline';
import breadImg from '../assets/samples/bread.jpg?inline';
import cheeseImg from '../assets/samples/cheese.jpg?inline';
import vitaminsImg from '../assets/samples/vitamins.jpg?inline';
import serumImg from '../assets/samples/serum.jpg?inline';
import pastaImg from '../assets/samples/pasta.jpg?inline';
import sauceImg from '../assets/samples/sauce.jpg?inline';

/**
 * Generates a realistic set of market items spanning every expiry status and reminder threshold:
 * - Expired (-4d, -1d)
 * - Critical (0d today, +1d tomorrow)
 * - Expiring Soon (+3d, +5d, +7d)
 * - Fresh (+24d, +62d)
 * - Consumed / Archived (1 item)
 */
export function buildSampleProducts(referenceDate: Date = new Date()): Product[] {
  const nowIso = referenceDate.toISOString();
  const d = (offset: number) => addDaysToDateKey(referenceDate, offset);

  return [
    {
      id: 'sample_milk',
      name: 'Organic Whole Milk',
      brandNotes: 'Valley Creamery · Grass-fed, keep chilled',
      category: 'Dairy',
      quantity: 1,
      unit: 'L',
      purchaseDate: d(-6),
      expiryDate: d(1),
      storageLocation: 'Fridge',
      reminderOffsets: [7, 3, 1, 0],
      imageUrl: milkImg,
      barcode: '8901234567890',
      status: 'active',
      createdAt: new Date(referenceDate.getTime() - 6 * 86_400_000).toISOString(),
      updatedAt: nowIso,
    },
    {
      id: 'sample_berries',
      name: 'Fresh Strawberries',
      brandNotes: 'Local farm stand · Rinse right before eating',
      category: 'Groceries',
      quantity: 250,
      unit: 'g',
      purchaseDate: d(-4),
      expiryDate: d(0),
      storageLocation: 'Fridge',
      reminderOffsets: [7, 3, 1, 0],
      imageUrl: berriesImg,
      status: 'active',
      createdAt: new Date(referenceDate.getTime() - 4 * 86_400_000).toISOString(),
      updatedAt: nowIso,
    },
    {
      id: 'sample_yogurt',
      name: 'Greek Yogurt',
      brandNotes: 'Meadow Pure · Unsweetened plain tub',
      category: 'Dairy',
      quantity: 2,
      unit: 'pack',
      purchaseDate: d(-5),
      expiryDate: d(3),
      storageLocation: 'Fridge',
      reminderOffsets: [7, 3, 1],
      imageUrl: yogurtImg,
      barcode: '8902345678901',
      status: 'active',
      createdAt: new Date(referenceDate.getTime() - 5 * 86_400_000).toISOString(),
      updatedAt: nowIso,
    },
    {
      id: 'sample_spinach',
      name: 'Baby Spinach Leaves',
      brandNotes: 'GreenLeaf Organic · Triple washed',
      category: 'Groceries',
      quantity: 1,
      unit: 'pack',
      purchaseDate: d(-8),
      expiryDate: d(-1),
      storageLocation: 'Fridge',
      reminderOffsets: [7, 3, 1],
      imageUrl: spinachImg,
      status: 'active',
      createdAt: new Date(referenceDate.getTime() - 8 * 86_400_000).toISOString(),
      updatedAt: nowIso,
    },
    {
      id: 'sample_bread',
      name: 'Artisan Sourdough Loaf',
      brandNotes: 'Corner Hearth Bakery · Sliced country boule',
      category: 'Groceries',
      quantity: 1,
      unit: 'pack',
      purchaseDate: d(-2),
      expiryDate: d(5),
      storageLocation: 'Pantry',
      reminderOffsets: [7, 3, 1],
      imageUrl: breadImg,
      status: 'active',
      createdAt: new Date(referenceDate.getTime() - 2 * 86_400_000).toISOString(),
      updatedAt: nowIso,
    },
    {
      id: 'sample_cheese',
      name: 'Aged Cheddar Wedge',
      brandNotes: 'Somerset Reserve · Sharp 12-month block',
      category: 'Dairy',
      quantity: 200,
      unit: 'g',
      purchaseDate: d(-10),
      expiryDate: d(7),
      storageLocation: 'Fridge',
      reminderOffsets: [7, 3, 1],
      imageUrl: cheeseImg,
      status: 'active',
      createdAt: new Date(referenceDate.getTime() - 10 * 86_400_000).toISOString(),
      updatedAt: nowIso,
    },
    {
      id: 'sample_vitamins',
      name: 'Vitamin D3 Liquid Drops',
      brandNotes: 'SunWell Care · 1000 IU amber dropper bottle',
      category: 'Medicines',
      quantity: 1,
      unit: 'bottle',
      purchaseDate: d(-120),
      expiryDate: d(24),
      storageLocation: 'Cabinet',
      reminderOffsets: [30, 7, 3, 1],
      imageUrl: vitaminsImg,
      barcode: '8904567890123',
      status: 'active',
      createdAt: new Date(referenceDate.getTime() - 20 * 86_400_000).toISOString(),
      updatedAt: nowIso,
    },
    {
      id: 'sample_serum',
      name: 'Hydrating Face Serum',
      brandNotes: 'Botanica Lab · Hyaluronic acid, PAO 12M',
      category: 'Cosmetics',
      quantity: 30,
      unit: 'ml',
      purchaseDate: d(-90),
      expiryDate: d(-4),
      storageLocation: 'Cabinet',
      reminderOffsets: [14, 7, 1],
      imageUrl: serumImg,
      status: 'active',
      createdAt: new Date(referenceDate.getTime() - 30 * 86_400_000).toISOString(),
      updatedAt: nowIso,
    },
    {
      id: 'sample_pasta',
      name: 'Organic Penne Pasta',
      brandNotes: 'La Casa · Whole durum semolina',
      category: 'Pantry',
      quantity: 500,
      unit: 'g',
      purchaseDate: d(-14),
      expiryDate: d(62),
      storageLocation: 'Pantry',
      reminderOffsets: [14, 7, 3, 1],
      imageUrl: pastaImg,
      barcode: '8903456789012',
      status: 'active',
      createdAt: new Date(referenceDate.getTime() - 14 * 86_400_000).toISOString(),
      updatedAt: nowIso,
    },
    {
      id: 'sample_sauce',
      name: 'Basil Marinara Sauce',
      brandNotes: 'Roasted tomato glass jar — finished for pasta night',
      category: 'Pantry',
      quantity: 1,
      unit: 'jar',
      purchaseDate: d(-18),
      expiryDate: d(12),
      storageLocation: 'Pantry',
      reminderOffsets: [7, 3, 1],
      imageUrl: sauceImg,
      status: 'consumed',
      consumedAt: d(-1),
      createdAt: new Date(referenceDate.getTime() - 18 * 86_400_000).toISOString(),
      updatedAt: nowIso,
    },
  ];
}
