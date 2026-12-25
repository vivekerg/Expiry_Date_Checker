/**
 * Cron-compatible reminder evaluator matching the client-side deduplication contract.
 * Uses MongoDB when MONGODB_URI is set, otherwise server/data.json.
 * Run directly via: `npm run cron` or invoke via POST /api/cron/check-reminders.
 */
import { createServerStore } from './db.mjs';

function localDateKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function diffDays(targetKey, ref = new Date()) {
  const [ty, tm, td] = targetKey.split('-').map(Number);
  const [ry, rm, rd] = localDateKey(ref).split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(ry, rm - 1, rd)) / 86_400_000);
}

export function evaluateServerReminders(db, now = new Date()) {
  const seen = new Set((db.notifications || []).map((n) => n.dedupeKey));
  const added = [];

  for (const product of db.products || []) {
    if (product.status === 'consumed') continue;
    if (product.snoozedUntil && new Date(product.snoozedUntil).getTime() > now.getTime()) continue;

    const days = diffDays(product.expiryDate, now);
    if (days < 0) {
      const dedupeKey = `${product.id}:${product.expiryDate}:-1`;
      if (!seen.has(dedupeKey)) {
        seen.add(dedupeKey);
        added.push({
          id: `rem_srv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          dedupeKey,
          productId: product.id,
          productName: product.name,
          category: product.category,
          expiryDate: product.expiryDate,
          offsetDays: -1,
          daysRemainingAtTrigger: days,
          title: `Expired: ${product.name}`,
          message: `${product.name} expired ${Math.abs(days)}d ago.`,
          urgency: 'expired',
          triggeredAt: now.toISOString(),
          read: false,
          pushSent: false,
        });
      }
      continue;
    }

    const offsets = Array.from(
      new Set([
        ...(product.reminderOffsets || [7, 3, 1]),
        ...(db.settings?.includeExpiryDayAlert ? [0] : []),
      ]),
    )
      .filter((o) => days <= o)
      .sort((a, b) => a - b);

    if (offsets.length === 0) continue;
    const threshold = offsets[0];
    const dedupeKey = `${product.id}:${product.expiryDate}:${threshold}`;
    if (seen.has(dedupeKey)) continue;

    seen.add(dedupeKey);
    added.push({
      id: `rem_srv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      dedupeKey,
      productId: product.id,
      productName: product.name,
      category: product.category,
      expiryDate: product.expiryDate,
      offsetDays: threshold,
      daysRemainingAtTrigger: days,
      title:
        days === 0
          ? `Expires today: ${product.name}`
          : `${threshold}-day reminder: ${product.name}`,
      message: `${product.name} expires in ${days} day(s).`,
      urgency: days <= 1 ? 'critical' : 'soon',
      triggeredAt: now.toISOString(),
      read: false,
      pushSent: false,
    });
  }

  db.notifications = [...added, ...(db.notifications || [])];
  return added;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const store = await createServerStore();
  try {
    const [products, notifications, settings] = await Promise.all([
      store.getProducts(),
      store.getNotifications(),
      store.getSettings(),
    ]);
    const snapshot = { products, notifications, settings };
    const added = evaluateServerReminders(snapshot);
    const inserted = added.length > 0 ? await store.insertNotificationsDeduped(added) : 0;
    console.log(`Cron evaluated reminders (${store.kind}): ${inserted} new alert(s).`);
  } finally {
    await store.close();
  }
}
