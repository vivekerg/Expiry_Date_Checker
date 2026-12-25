import { describe, expect, it } from 'vitest';
import { stableNotificationId } from '../services/notificationService';

describe('stableNotificationId (Android LocalNotifications deduplication)', () => {
  it('returns the same positive integer for identical dedupe keys', () => {
    const a = stableNotificationId('milk:2026-12-30:3');
    const b = stableNotificationId('milk:2026-12-30:3');
    expect(a).toBe(b);
    expect(Number.isInteger(a)).toBe(true);
    expect(a).toBeGreaterThan(0);
    expect(a).toBeLessThan(2_000_000_000);
  });

  it('produces distinct IDs for different products or reminder offsets', () => {
    const milk3 = stableNotificationId('milk:2026-12-30:3');
    const milk1 = stableNotificationId('milk:2026-12-30:1');
    const bread3 = stableNotificationId('bread:2026-12-30:3');
    expect(milk3).not.toBe(milk1);
    expect(milk3).not.toBe(bread3);
  });
});
