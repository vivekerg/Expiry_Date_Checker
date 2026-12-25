import { describe, expect, it } from 'vitest';
import type { Product, ReminderNotification } from '../types/product';
import { addDaysToDateKey } from '../utils/dateUtils';
import {
  buildDigestBuckets,
  buildReminderDedupeKey,
  computeKpiSummary,
  evaluateAllDueReminders,
  evaluateProductDueReminders,
  filterProducts,
  getExpiryStatus,
  normalizeReminderOffsets,
  sortProducts,
} from '../utils/reminderEngine';

const NOW = new Date(2026, 11, 25, 10, 0, 0); // Dec 25, 2026 10:00 local

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'p1',
    name: 'Organic Milk',
    category: 'Dairy',
    quantity: 1,
    unit: 'L',
    expiryDate: addDaysToDateKey(NOW, 7),
    storageLocation: 'Fridge',
    reminderOffsets: [7, 3, 1],
    status: 'active',
    createdAt: NOW.toISOString(),
    updatedAt: NOW.toISOString(),
    ...overrides,
  };
}

describe('getExpiryStatus', () => {
  it('classifies fresh items (> 7 days)', () => {
    const status = getExpiryStatus(makeProduct({ expiryDate: addDaysToDateKey(NOW, 12) }), NOW);
    expect(status.urgency).toBe('fresh');
    expect(status.daysRemaining).toBe(12);
    expect(status.countdownLabel).toBe('Expires in 12 days');
  });

  it('classifies 7-day and 3-day items as soon', () => {
    const s7 = getExpiryStatus(makeProduct({ expiryDate: addDaysToDateKey(NOW, 7) }), NOW);
    const s3 = getExpiryStatus(makeProduct({ expiryDate: addDaysToDateKey(NOW, 3) }), NOW);
    expect(s7.urgency).toBe('soon');
    expect(s7.countdownLabel).toBe('Expires in 7 days');
    expect(s3.urgency).toBe('soon');
    expect(s3.countdownLabel).toBe('Expires in 3 days');
  });

  it('classifies 1-day and 0-day items as critical', () => {
    const s1 = getExpiryStatus(makeProduct({ expiryDate: addDaysToDateKey(NOW, 1) }), NOW);
    const s0 = getExpiryStatus(makeProduct({ expiryDate: addDaysToDateKey(NOW, 0) }), NOW);
    expect(s1.urgency).toBe('critical');
    expect(s1.countdownLabel).toBe('Expires tomorrow');
    expect(s0.urgency).toBe('critical');
    expect(s0.countdownLabel).toBe('Expires today');
  });

  it('classifies past items as expired', () => {
    const sNeg1 = getExpiryStatus(makeProduct({ expiryDate: addDaysToDateKey(NOW, -1) }), NOW);
    const sNeg4 = getExpiryStatus(makeProduct({ expiryDate: addDaysToDateKey(NOW, -4) }), NOW);
    expect(sNeg1.urgency).toBe('expired');
    expect(sNeg1.countdownLabel).toBe('Expired 1 day ago');
    expect(sNeg4.urgency).toBe('expired');
    expect(sNeg4.countdownLabel).toBe('Expired 4 days ago');
  });

  it('classifies consumed items as archived regardless of date', () => {
    const s = getExpiryStatus(
      makeProduct({ status: 'consumed', expiryDate: addDaysToDateKey(NOW, -5) }),
      NOW,
    );
    expect(s.urgency).toBe('archived');
    expect(s.countdownLabel).toBe('Marked used');
  });
});

describe('evaluateProductDueReminders & deduplication', () => {
  it('does not trigger alerts before the largest offset is reached', () => {
    const product = makeProduct({ expiryDate: addDaysToDateKey(NOW, 10), reminderOffsets: [7, 3, 1] });
    const due = evaluateProductDueReminders(product, new Set(), NOW);
    expect(due).toHaveLength(0);
  });

  it('triggers 7-day, 3-day, 1-day, and 0-day thresholds cleanly and deduplicates repeats', () => {
    const expiry = addDaysToDateKey(NOW, 7);
    const product = makeProduct({ id: 'milk', expiryDate: expiry, reminderOffsets: [7, 3, 1] });
    const seen = new Set<string>();

    // Day -7: triggers 7d
    const d7 = evaluateProductDueReminders(product, seen, NOW, { includeExpiryDay: true });
    expect(d7).toHaveLength(1);
    expect(d7[0].offsetDays).toBe(7);
    expect(d7[0].urgency).toBe('soon');
    d7.forEach((n) => seen.add(n.dedupeKey));

    // Re-evaluating same day emits NO duplicate
    expect(evaluateProductDueReminders(product, seen, NOW, { includeExpiryDay: true })).toHaveLength(0);

    // Day -3: triggers 3d
    const now3 = new Date(NOW.getTime() + 4 * 86_400_000);
    const d3 = evaluateProductDueReminders(product, seen, now3, { includeExpiryDay: true });
    expect(d3).toHaveLength(1);
    expect(d3[0].offsetDays).toBe(3);
    d3.forEach((n) => seen.add(n.dedupeKey));

    // Day -1: triggers 1d (critical)
    const now1 = new Date(NOW.getTime() + 6 * 86_400_000);
    const d1 = evaluateProductDueReminders(product, seen, now1, { includeExpiryDay: true });
    expect(d1).toHaveLength(1);
    expect(d1[0].offsetDays).toBe(1);
    expect(d1[0].urgency).toBe('critical');
    d1.forEach((n) => seen.add(n.dedupeKey));

    // Day 0: triggers 0d expiry-day alert
    const now0 = new Date(NOW.getTime() + 7 * 86_400_000);
    const d0 = evaluateProductDueReminders(product, seen, now0, { includeExpiryDay: true });
    expect(d0).toHaveLength(1);
    expect(d0[0].offsetDays).toBe(0);
    expect(d0[0].urgency).toBe('critical');
    d0.forEach((n) => seen.add(n.dedupeKey));

    // Re-run Day 0: no duplicate
    expect(evaluateProductDueReminders(product, seen, now0, { includeExpiryDay: true })).toHaveLength(0);
  });

  it('supports custom offsets (e.g., 14d and 5d) and avoids spamming multiple crossed thresholds', () => {
    const product = makeProduct({
      id: 'pasta',
      expiryDate: addDaysToDateKey(NOW, 5),
      reminderOffsets: [14, 5, 1],
    });
    const alerts = evaluateProductDueReminders(product, new Set(), NOW);
    // Only the closest crossed threshold (5) fires instead of spamming both 14 and 5
    expect(alerts).toHaveLength(1);
    expect(alerts[0].offsetDays).toBe(5);
  });

  it('emits exactly one overdue alert for expired items', () => {
    const product = makeProduct({
      id: 'spinach',
      expiryDate: addDaysToDateKey(NOW, -2),
      reminderOffsets: [7, 3, 1],
    });
    const seen = new Set<string>();
    const first = evaluateProductDueReminders(product, seen, NOW);
    expect(first).toHaveLength(1);
    expect(first[0].offsetDays).toBe(-1);
    expect(first[0].urgency).toBe('expired');
    seen.add(first[0].dedupeKey);

    const second = evaluateProductDueReminders(product, seen, NOW);
    expect(second).toHaveLength(0);
  });

  it('produces a new dedupe key when product expiry date is updated', () => {
    const oldKey = buildReminderDedupeKey('milk', '2026-12-28', 3);
    const newKey = buildReminderDedupeKey('milk', '2027-01-04', 3);
    expect(oldKey).not.toBe(newKey);
  });

  it('suppresses alerts for snoozed and consumed items', () => {
    const snoozed = makeProduct({
      expiryDate: addDaysToDateKey(NOW, 1),
      snoozedUntil: new Date(NOW.getTime() + 86_400_000).toISOString(),
    });
    const consumed = makeProduct({
      expiryDate: addDaysToDateKey(NOW, -1),
      status: 'consumed',
    });
    expect(evaluateProductDueReminders(snoozed, new Set(), NOW)).toHaveLength(0);
    expect(evaluateProductDueReminders(consumed, new Set(), NOW)).toHaveLength(0);
  });

  it('evaluateAllDueReminders deduplicates across batch and sorts by urgency', () => {
    const products = [
      makeProduct({ id: 'soon', name: 'Cheese', expiryDate: addDaysToDateKey(NOW, 6) }),
      makeProduct({ id: 'exp', name: 'Berries', expiryDate: addDaysToDateKey(NOW, -1) }),
      makeProduct({ id: 'crit', name: 'Milk', expiryDate: addDaysToDateKey(NOW, 1) }),
    ];
    const existing: ReminderNotification[] = [];
    const results = evaluateAllDueReminders(products, existing, NOW);
    expect(results.map((r) => r.productId)).toEqual(['exp', 'crit', 'soon']);

    // Re-running with those results produces 0 new notifications
    const rerun = evaluateAllDueReminders(products, results, NOW);
    expect(rerun).toHaveLength(0);
  });
});

describe('KPI, filtering, sorting, and digest helpers', () => {
  const sample = [
    makeProduct({ id: '1', name: 'Expired Serum', expiryDate: addDaysToDateKey(NOW, -3), category: 'Cosmetics' }),
    makeProduct({ id: '2', name: 'Critical Milk', expiryDate: addDaysToDateKey(NOW, 1), category: 'Dairy' }),
    makeProduct({ id: '3', name: 'Soon Bread', expiryDate: addDaysToDateKey(NOW, 5), category: 'Groceries' }),
    makeProduct({ id: '4', name: 'Fresh Pasta', expiryDate: addDaysToDateKey(NOW, 30), category: 'Pantry' }),
    makeProduct({ id: '5', name: 'Used Sauce', expiryDate: addDaysToDateKey(NOW, 4), status: 'consumed' }),
  ];

  it('computes accurate KPI summary counts', () => {
    expect(computeKpiSummary(sample, NOW)).toEqual({
      expiringSoon: 2, // Critical Milk (1d) + Soon Bread (5d)
      critical: 1, // Critical Milk (1d)
      expired: 1, // Expired Serum (-3d)
      totalActive: 4,
      archived: 1,
    });
  });

  it('filters by status tab, category, and search query', () => {
    expect(filterProducts(sample, { tab: 'expiring', category: 'All', storage: 'All', query: '' }, NOW)).toHaveLength(2);
    expect(filterProducts(sample, { tab: 'fresh', category: 'All', storage: 'All', query: '' }, NOW)).toHaveLength(1);
    expect(filterProducts(sample, { tab: 'archived', category: 'All', storage: 'All', query: '' }, NOW)).toHaveLength(1);
    expect(filterProducts(sample, { tab: 'all', category: 'Dairy', storage: 'All', query: 'milk' }, NOW)).toHaveLength(1);
  });

  it('sorts by urgency with consumed items last', () => {
    const sorted = sortProducts(sample, 'urgency', NOW);
    expect(sorted.map((p) => p.id)).toEqual(['1', '2', '3', '4', '5']);
  });

  it('normalizes and deduplicates reminder offsets descending', () => {
    expect(normalizeReminderOffsets([1, 7, 3, 7, -2, 400], true)).toEqual([7, 3, 1, 0]);
  });

  it('buckets items for daily email digest preview', () => {
    const buckets = buildDigestBuckets(sample, NOW);
    expect(buckets.expired).toHaveLength(1);
    expect(buckets.oneDay).toHaveLength(1);
    expect(buckets.sevenDay).toHaveLength(1);
    expect(buckets.totalFlagged).toBe(3);
  });
});
