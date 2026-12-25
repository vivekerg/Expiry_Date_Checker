import type { AppSettings, ReminderNotification } from '../types/product';
import { isWithinQuietHours } from '../utils/dateUtils';

export type BrowserPermissionState = NotificationPermission | 'unsupported';

export function getNotificationPermissionState(): BrowserPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<BrowserPermissionState> {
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
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register('/sw.js');
  } catch {
    // Non-fatal in dev or restricted preview origins
  }
}

/**
 * Dispatches native browser notifications for newly triggered reminders while respecting
 * permission status and configured quiet hours.
 */
export function dispatchBrowserNotifications(
  alerts: ReminderNotification[],
  settings: AppSettings,
  now: Date = new Date(),
): number {
  if (!settings.browserNotificationsEnabled) return 0;
  if (getNotificationPermissionState() !== 'granted') return 0;
  if (
    settings.quietHoursEnabled &&
    isWithinQuietHours(settings.quietHoursStart, settings.quietHoursEnd, now)
  ) {
    return 0;
  }

  let sentCount = 0;
  // Cap simultaneous popups so a large import never floods the OS notification tray
  for (const alert of alerts.slice(0, 3)) {
    try {
      new Notification(alert.title, {
        body: alert.message,
        icon: '/icon.svg',
        tag: alert.dedupeKey, // OS-level deduplication safety net
      });
      sentCount += 1;
    } catch {
      // Some mobile browsers require ServiceWorkerRegistration.showNotification
    }
  }
  return sentCount;
}

export function sendTestBrowserNotification(): boolean {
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
