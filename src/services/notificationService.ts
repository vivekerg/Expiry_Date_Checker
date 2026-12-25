import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { AppSettings, Product, ReminderNotification } from '../types/product';
import { isWithinQuietHours, parseLocalDate } from '../utils/dateUtils';
import { buildReminderDedupeKey, normalizeReminderOffsets } from '../utils/reminderEngine';

export type BrowserPermissionState = NotificationPermission | 'unsupported';

const ANDROID_CHANNEL_ID = 'expiry-alerts';

/**
 * Deterministic positive 31-bit integer ID for Android LocalNotifications so
 * identical dedupe keys overwrite/dedupe cleanly instead of duplicating alerts.
 */
export function stableNotificationId(key: string): number {
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) | 0;
  }
  return Math.max(1, Math.abs(hash) % 2_000_000_000);
}

export function isNativeMobile(): boolean {
  return Capacitor.isNativePlatform();
}

export async function ensureNativeNotificationChannel(): Promise<void> {
  if (!isNativeMobile()) return;
  try {
    await LocalNotifications.createChannel({
      id: ANDROID_CHANNEL_ID,
      name: 'Expiry Reminders',
      description: 'Alerts at 7, 3, 1, and 0 days before tracked products expire.',
      importance: 4,
      visibility: 1,
    });
  } catch {
    // Channel may already exist or platform is non-Android
  }
}

export function getNotificationPermissionState(): BrowserPermissionState {
  if (isNativeMobile()) {
    return 'default';
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function checkNotificationPermissionAsync(): Promise<BrowserPermissionState> {
  if (isNativeMobile()) {
    try {
      const status = await LocalNotifications.checkPermissions();
      if (status.display === 'granted') return 'granted';
      if (status.display === 'denied') return 'denied';
      return 'default';
    } catch {
      return 'unsupported';
    }
  }
  return getNotificationPermissionState();
}

export async function requestBrowserNotificationPermission(): Promise<BrowserPermissionState> {
  if (isNativeMobile()) {
    try {
      await ensureNativeNotificationChannel();
      const status = await LocalNotifications.requestPermissions();
      if (status.display === 'granted') return 'granted';
      if (status.display === 'denied') return 'denied';
      return 'default';
    } catch {
      return 'denied';
    }
  }

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function registerServiceWorkerIfSupported(): Promise<void> {
  if (isNativeMobile()) {
    await ensureNativeNotificationChannel();
    return;
  }
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register('/sw.js');
  } catch {
    // Non-fatal in dev or restricted preview origins
  }
}

/**
 * Dispatches immediate notifications for newly triggered reminders:
 * - On native Android (Capacitor): schedules immediate LocalNotifications.
 * - On web browsers: uses the Web Notification API with OS tag deduplication.
 */
export function dispatchBrowserNotifications(
  alerts: ReminderNotification[],
  settings: AppSettings,
  now: Date = new Date(),
): number {
  if (!settings.browserNotificationsEnabled) return 0;
  if (
    settings.quietHoursEnabled &&
    isWithinQuietHours(settings.quietHoursStart, settings.quietHoursEnd, now)
  ) {
    return 0;
  }

  if (isNativeMobile()) {
    const batch = alerts.slice(0, 5).map((alert) => ({
      id: stableNotificationId(alert.dedupeKey),
      title: alert.title,
      body: alert.message,
      channelId: ANDROID_CHANNEL_ID,
      schedule: { at: new Date(Date.now() + 1200) },
    }));
    if (batch.length > 0) {
      void LocalNotifications.schedule({ notifications: batch }).catch(() => {});
    }
    return batch.length;
  }

  if (getNotificationPermissionState() !== 'granted') return 0;

  let sentCount = 0;
  for (const alert of alerts.slice(0, 3)) {
    try {
      new Notification(alert.title, {
        body: alert.message,
        icon: '/icon.svg',
        tag: alert.dedupeKey,
      });
      sentCount += 1;
    } catch {
      // Some mobile browsers require ServiceWorkerRegistration.showNotification
    }
  }
  return sentCount;
}

/**
 * On native Android, schedules future OS-level local notifications for every active
 * product's configured reminder thresholds (at 09:00 local time) so alerts still fire
 * even when the app is closed.
 */
export async function syncNativeScheduledReminders(
  products: Product[],
  settings: AppSettings,
  now: Date = new Date(),
): Promise<number> {
  if (!isNativeMobile() || !settings.browserNotificationsEnabled) return 0;
  try {
    const perm = await checkNotificationPermissionAsync();
    if (perm !== 'granted') return 0;

    await ensureNativeNotificationChannel();
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length > 0) {
      await LocalNotifications.cancel({
        notifications: pending.notifications.map((n) => ({ id: n.id })),
      });
    }

    const toSchedule = [];
    for (const product of products) {
      if (product.status !== 'active') continue;
      const expiryDate = parseLocalDate(product.expiryDate);
      const offsets = normalizeReminderOffsets(
        product.reminderOffsets,
        settings.includeExpiryDayAlert,
      );

      for (const offset of offsets) {
        const fireAt = new Date(expiryDate.getTime());
        fireAt.setDate(fireAt.getDate() - offset);
        fireAt.setHours(9, 0, 0, 0);

        if (fireAt.getTime() <= now.getTime()) continue;
        if (product.snoozedUntil && new Date(product.snoozedUntil).getTime() >= fireAt.getTime()) {
          continue;
        }

        const dedupeKey = buildReminderDedupeKey(product.id, product.expiryDate, offset);
        toSchedule.push({
          id: stableNotificationId(dedupeKey),
          title:
            offset === 0
              ? `Expires today: ${product.name}`
              : `${offset}-day reminder: ${product.name}`,
          body: `${product.name} (${product.quantity} ${product.unit}) in ${product.storageLocation}.`,
          channelId: ANDROID_CHANNEL_ID,
          schedule: { at: fireAt, allowWhileIdle: true },
        });
      }
    }

    if (toSchedule.length > 0) {
      await LocalNotifications.schedule({ notifications: toSchedule.slice(0, 60) });
    }
    return toSchedule.length;
  } catch {
    return 0;
  }
}

export function sendTestBrowserNotification(): boolean {
  if (isNativeMobile()) {
    void LocalNotifications.schedule({
      notifications: [
        {
          id: stableNotificationId('expiry-date-checker-test'),
          title: 'Expiry Date Checker',
          body: 'Native Android expiry alerts are active. You will be reminded before items expire.',
          channelId: ANDROID_CHANNEL_ID,
          schedule: { at: new Date(Date.now() + 1000) },
        },
      ],
    }).catch(() => {});
    return true;
  }

  if (getNotificationPermissionState() !== 'granted') return false;
  try {
    new Notification('Expiry Date Checker', {
      body: 'Proactive expiry alerts are active. You will be reminded before items expire.',
      icon: '/icon.svg',
      tag: 'expiry-date-checker-test',
    });
    return true;
  } catch {
    return false;
  }
}
