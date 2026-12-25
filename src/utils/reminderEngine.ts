import type {
  KpiSummary,
  Product,
  ReminderNotification,
  SortOption,
  StatusTab,
  UrgencyLevel,
} from '../types/product';
import { diffCalendarDays } from './dateUtils';

export interface ExpiryStatusInfo {
  daysRemaining: number;
  urgency: UrgencyLevel;
  countdownLabel: string;
  shortPill: string;
  isSnoozed: boolean;
}

/**
 * Deterministic deduplication key for a product + expiry date + reminder threshold.
 * Changing the product's expiry date naturally produces a fresh key.
 */
export function buildReminderDedupeKey(
  productId: string,
  expiryDate: string,
  offsetDays: number,
): string {
  return `${productId}:${expiryDate}:${offsetDays}`;
}

/**
 * Normalizes reminder offsets to unique non-negative integers sorted descending (e.g. [7, 3, 1, 0]).
 */
export function normalizeReminderOffsets(offsets: number[], includeExpiryDay = false): number[] {
  const unique = new Set<number>();
  for (const val of offsets) {
    if (Number.isFinite(val) && val >= 0 && val <= 365) {
      unique.add(Math.round(val));
    }
  }
  if (includeExpiryDay) {
    unique.add(0);
  }
  return Array.from(unique).sort((a, b) => b - a);
}

/**
 * Checks if a product is currently snoozed as of `now`.
 */
export function isProductSnoozed(product: Product, now: Date = new Date()): boolean {
  if (!product.snoozedUntil) return false;
  return new Date(product.snoozedUntil).getTime() > now.getTime();
}

/**
 * Computes urgency tier and human-readable countdown text for a product.
 */
export function getExpiryStatus(product: Product, now: Date = new Date()): ExpiryStatusInfo {
  const daysRemaining = diffCalendarDays(product.expiryDate, now);
  const isSnoozed = isProductSnoozed(product, now);

  if (product.status === 'consumed') {
    return {
      daysRemaining,
      urgency: 'archived',
      countdownLabel: 'Marked used',
      shortPill: 'Used',
      isSnoozed: false,
    };
  }

  if (daysRemaining < 0) {
    const ago = Math.abs(daysRemaining);
    return {
      daysRemaining,
      urgency: 'expired',
      countdownLabel: ago === 1 ? 'Expired 1 day ago' : `Expired ${ago} days ago`,
      shortPill: `Expired ${ago}d ago`,
      isSnoozed,
    };
  }

  if (daysRemaining === 0) {
    return {
      daysRemaining: 0,
      urgency: 'critical',
      countdownLabel: 'Expires today',
      shortPill: 'Today',
      isSnoozed,
    };
  }

  if (daysRemaining === 1) {
    return {
      daysRemaining: 1,
      urgency: 'critical',
      countdownLabel: 'Expires tomorrow',
      shortPill: '1d left',
      isSnoozed,
    };
  }

  if (daysRemaining <= 7) {
    return {
      daysRemaining,
      urgency: 'soon',
      countdownLabel: `Expires in ${daysRemaining} days`,
      shortPill: `${daysRemaining}d left`,
      isSnoozed,
    };
  }

  return {
    daysRemaining,
    urgency: 'fresh',
    countdownLabel: `Expires in ${daysRemaining} days`,
    shortPill: `${daysRemaining}d left`,
    isSnoozed,
  };
}

/**
 * Evaluates a single product against its configured reminder offsets and determines
 * which NEW (non-duplicate) reminders should fire as of `now`.
 *
 * Rules:
 * - Archived/consumed or currently snoozed products emit no alerts.
 * - Expired items (daysRemaining < 0) trigger a single overdue alert (`offsetDays: -1`) if not already sent.
 * - Active items trigger the most urgent crossed offset threshold where `daysRemaining <= offsetDays`
 *   AND not already recorded in `existingDedupeKeys`. To avoid notification storms when an item is
 *   added at e.g. 2 days left with `[7, 3, 1]`, only the closest crossed threshold (`3`) fires now
 *   (and `1` will fire tomorrow).
 */
export function evaluateProductDueReminders(
  product: Product,
  existingDedupeKeys: Set<string>,
  now: Date = new Date(),
  options?: { includeExpiryDay?: boolean },
): ReminderNotification[] {
  if (product.status === 'consumed') return [];
  if (isProductSnoozed(product, now)) return [];

  const daysRemaining = diffCalendarDays(product.expiryDate, now);
  const triggered: ReminderNotification[] = [];

  if (daysRemaining < 0) {
    const overdueOffset = -1;
    const dedupeKey = buildReminderDedupeKey(product.id, product.expiryDate, overdueOffset);
    if (!existingDedupeKeys.has(dedupeKey)) {
      const ago = Math.abs(daysRemaining);
      triggered.push({
        id: `rem_${cryptoRandomId()}`,
        dedupeKey,
        productId: product.id,
        productName: product.name,
        category: product.category,
        expiryDate: product.expiryDate,
        offsetDays: overdueOffset,
        daysRemainingAtTrigger: daysRemaining,
        title: `Expired: ${product.name}`,
        message:
          ago === 1
            ? `${product.name} expired yesterday. Please inspect or discard it.`
            : `${product.name} expired ${ago} days ago. Please inspect or discard it.`,
        urgency: 'expired',
        triggeredAt: now.toISOString(),
        read: false,
      });
    }
    return triggered;
  }

  const offsets = normalizeReminderOffsets(
    product.reminderOffsets,
    options?.includeExpiryDay ?? false,
  );
  if (offsets.length === 0) return [];

  // Find all thresholds that have been reached (sorted ascending -> smallest/closest first)
  const reached = offsets.filter((offset) => daysRemaining <= offset).sort((a, b) => a - b);
  if (reached.length === 0) return [];

  // Select the most relevant (smallest) reached offset so adding an item due in 2 days
  // doesn't spam both the 7-day and 3-day alerts simultaneously.
  const activeThreshold = reached[0];
  const dedupeKey = buildReminderDedupeKey(product.id, product.expiryDate, activeThreshold);
  if (existingDedupeKeys.has(dedupeKey)) {
    return [];
  }

  const urgency: ReminderNotification['urgency'] = daysRemaining <= 1 ? 'critical' : 'soon';

  let title: string;
  let message: string;
  if (daysRemaining === 0) {
    title = `Expires today: ${product.name}`;
    message = `Use ${product.name} today (${product.quantity} ${product.unit} in ${product.storageLocation}).`;
  } else if (daysRemaining === 1) {
    title = `Expires tomorrow: ${product.name}`;
    message = `1-day alert: ${product.name} expires tomorrow (${product.quantity} ${product.unit}).`;
  } else {
    title = `${activeThreshold}-day reminder: ${product.name}`;
    message = `${product.name} expires in ${daysRemaining} days (${product.storageLocation}).`;
  }

  triggered.push({
    id: `rem_${cryptoRandomId()}`,
    dedupeKey,
    productId: product.id,
    productName: product.name,
    category: product.category,
    expiryDate: product.expiryDate,
    offsetDays: activeThreshold,
    daysRemainingAtTrigger: daysRemaining,
    title,
    message,
    urgency,
    triggeredAt: now.toISOString(),
    read: false,
  });

  return triggered;
}

/**
 * Evaluates all products against existing notification records and returns newly triggered alerts
 * without duplicates (including deduping within the same evaluation batch).
 */
export function evaluateAllDueReminders(
  products: Product[],
  existingNotifications: ReminderNotification[],
  now: Date = new Date(),
  options?: { includeExpiryDay?: boolean },
): ReminderNotification[] {
  const seenKeys = new Set(existingNotifications.map((n) => n.dedupeKey));
  const newlyTriggered: ReminderNotification[] = [];

  for (const product of products) {
    const due = evaluateProductDueReminders(product, seenKeys, now, options);
    for (const item of due) {
      seenKeys.add(item.dedupeKey);
      newlyTriggered.push(item);
    }
  }

  // Sort most urgent first
  const urgencyRank: Record<ReminderNotification['urgency'], number> = {
    expired: 0,
    critical: 1,
    soon: 2,
  };
  return newlyTriggered.sort((a, b) => {
    const diff = urgencyRank[a.urgency] - urgencyRank[b.urgency];
    if (diff !== 0) return diff;
    return a.daysRemainingAtTrigger - b.daysRemainingAtTrigger;
  });
}

/**
 * Computes summary KPI counts for the dashboard strip.
 */
export function computeKpiSummary(products: Product[], now: Date = new Date()): KpiSummary {
  let expiringSoon = 0;
  let critical = 0;
  let expired = 0;
  let totalActive = 0;
  let archived = 0;

  for (const product of products) {
    if (product.status === 'consumed') {
      archived += 1;
      continue;
    }
    totalActive += 1;
    const days = diffCalendarDays(product.expiryDate, now);
    if (days < 0) {
      expired += 1;
    } else {
      if (days <= 1) critical += 1;
      if (days <= 7) expiringSoon += 1;
    }
  }

  return { expiringSoon, critical, expired, totalActive, archived };
}

/**
 * Filters products by tab, category, storage location, and search query.
 */
export function filterProducts(
  products: Product[],
  filters: {
    tab: StatusTab;
    category: string;
    storage: string;
    query: string;
  },
  now: Date = new Date(),
): Product[] {
  const q = filters.query.trim().toLowerCase();

  return products.filter((product) => {
    const status = getExpiryStatus(product, now);

    // Tab match
    if (filters.tab === 'archived' && product.status !== 'consumed') return false;
    if (filters.tab === 'all' && product.status === 'consumed') return false;
    if (
      filters.tab === 'expiring' &&
      (product.status === 'consumed' || status.daysRemaining < 0 || status.daysRemaining > 7)
    ) {
      return false;
    }
    if (
      filters.tab === 'fresh' &&
      (product.status === 'consumed' || status.daysRemaining <= 7)
    ) {
      return false;
    }
    if (
      filters.tab === 'expired' &&
      (product.status === 'consumed' || status.daysRemaining >= 0)
    ) {
      return false;
    }

    // Category / Storage match
    if (filters.category !== 'All' && product.category !== filters.category) return false;
    if (filters.storage !== 'All' && product.storageLocation !== filters.storage) return false;

    // Search match
    if (q) {
      const hay = [
        product.name,
        product.brandNotes ?? '',
        product.category,
        product.storageLocation,
        product.barcode ?? '',
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }

    return true;
  });
}

/**
 * Sorts products by urgency (soonest expiry first), alphabetical name, or recently added.
 */
export function sortProducts(
  products: Product[],
  sortBy: SortOption,
  now: Date = new Date(),
): Product[] {
  return [...products].sort((a, b) => {
    if (sortBy === 'name') {
      return a.name.localeCompare(b.name);
    }
    if (sortBy === 'recent') {
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    }
    // Urgency: soonest / most expired active items first, consumed last
    if (a.status !== b.status) return a.status === 'consumed' ? 1 : -1;
    const da = diffCalendarDays(a.expiryDate, now);
    const db = diffCalendarDays(b.expiryDate, now);
    if (da !== db) return da - db;
    return a.name.localeCompare(b.name);
  });
}

/**
 * Builds grouped items for the daily email digest summary.
 */
export function buildDigestBuckets(products: Product[], now: Date = new Date()) {
  const expired: Product[] = [];
  const oneDay: Product[] = [];
  const threeDay: Product[] = [];
  const sevenDay: Product[] = [];

  for (const p of sortProducts(products, 'urgency', now)) {
    if (p.status !== 'active') continue;
    const days = diffCalendarDays(p.expiryDate, now);
    if (days < 0) expired.push(p);
    else if (days <= 1) oneDay.push(p);
    else if (days <= 3) threeDay.push(p);
    else if (days <= 7) sevenDay.push(p);
  }

  return {
    expired,
    oneDay,
    threeDay,
    sevenDay,
    totalFlagged: expired.length + oneDay.length + threeDay.length + sevenDay.length,
  };
}

/**
 * Computes which reminder chip is "next upcoming", "due", or "sent" for card display.
 */
export function getOffsetChipState(
  product: Product,
  offset: number,
  sentDedupeKeys: Set<string>,
  now: Date = new Date(),
): 'sent' | 'due' | 'upcoming' {
  const key = buildReminderDedupeKey(product.id, product.expiryDate, offset);
  if (sentDedupeKeys.has(key)) return 'sent';
  const days = diffCalendarDays(product.expiryDate, now);
  if (product.status === 'active' && days <= offset && days >= 0) return 'due';
  return 'upcoming';
}

function cryptoRandomId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().slice(0, 12);
  }
  return Math.random().toString(36).slice(2, 14);
}
