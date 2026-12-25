import type { DateFormatOption } from '../types/product';

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/**
 * Formats a local Date instance as a timezone-safe YYYY-MM-DD key.
 */
export function toLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Parses a YYYY-MM-DD string into a local midnight Date (avoids UTC shift bugs).
 */
export function parseLocalDate(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

/**
 * Computes exact whole calendar days between two YYYY-MM-DD dates using UTC noon
 * so DST transitions never shift days by ±1.
 * Positive = target is in the future, 0 = today, Negative = past/expired.
 */
export function diffCalendarDays(targetDateKey: string, referenceDate: Date = new Date()): number {
  const refKey = toLocalDateKey(referenceDate);
  const [ty, tm, td] = targetDateKey.split('-').map(Number);
  const [ry, rm, rd] = refKey.split('-').map(Number);
  const targetUtc = Date.UTC(ty, tm - 1, td);
  const refUtc = Date.UTC(ry, rm - 1, rd);
  return Math.round((targetUtc - refUtc) / 86_400_000);
}

/**
 * Adds a signed integer number of days to a YYYY-MM-DD string or Date and returns YYYY-MM-DD.
 */
export function addDaysToDateKey(base: string | Date, days: number): string {
  const date = typeof base === 'string' ? parseLocalDate(base) : new Date(base.getFullYear(), base.getMonth(), base.getDate());
  date.setDate(date.getDate() + days);
  return toLocalDateKey(date);
}

/**
 * Formats a YYYY-MM-DD string according to the user's preferred format.
 */
export function formatDisplayDate(
  dateKey: string | undefined,
  format: DateFormatOption = 'MMM D, YYYY',
): string {
  if (!dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return '—';
  const [y, m, d] = dateKey.split('-').map(Number);
  const mm = String(m).padStart(2, '0');
  const dd = String(d).padStart(2, '0');

  switch (format) {
    case 'YYYY-MM-DD':
      return `${y}-${mm}-${dd}`;
    case 'DD/MM/YYYY':
      return `${dd}/${mm}/${y}`;
    case 'MM/DD/YYYY':
      return `${mm}/${dd}/${y}`;
    case 'MMM D, YYYY':
    default:
      return `${MONTH_SHORT[(m - 1) % 12]} ${d}, ${y}`;
  }
}

/**
 * Formats an ISO timestamp into a concise relative label for notification feeds.
 */
export function formatRelativeTime(iso: string, now: Date = new Date()): string {
  const diffMs = now.getTime() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return 'Yesterday';
  return `${days}d ago`;
}

/**
 * Formats byte count into readable KB / MB.
 */
export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Checks whether a given local Date falls within quiet hours (supports overnight wrap e.g. 22:00–07:30).
 */
export function isWithinQuietHours(
  startHHMM: string,
  endHHMM: string,
  now: Date = new Date(),
): boolean {
  const [sh, sm] = startHHMM.split(':').map(Number);
  const [eh, em] = endHHMM.split(':').map(Number);
  const startMin = sh * 60 + sm;
  const endMin = eh * 60 + em;
  const currentMin = now.getHours() * 60 + now.getMinutes();

  if (startMin === endMin) return false;
  if (startMin < endMin) {
    return currentMin >= startMin && currentMin < endMin;
  }
  // Overnight range, e.g., 22:00 -> 07:30
  return currentMin >= startMin || currentMin < endMin;
}
