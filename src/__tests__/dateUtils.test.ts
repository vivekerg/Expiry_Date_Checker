import { describe, expect, it } from 'vitest';
import {
  addDaysToDateKey,
  diffCalendarDays,
  formatDisplayDate,
  isWithinQuietHours,
  toLocalDateKey,
} from '../utils/dateUtils';
import { parseExpiryDateFromText } from '../services/ocrService';

describe('dateUtils', () => {
  it('computes exact calendar day differences across month/year boundaries', () => {
    const dec25 = new Date(2026, 11, 25, 23, 50, 0);
    expect(diffCalendarDays('2026-12-25', dec25)).toBe(0);
    expect(diffCalendarDays('2026-12-26', dec25)).toBe(1);
    expect(diffCalendarDays('2027-01-01', dec25)).toBe(7);
    expect(diffCalendarDays('2026-12-22', dec25)).toBe(-3);
  });

  it('adds signed days accurately', () => {
    expect(addDaysToDateKey('2026-12-25', 7)).toBe('2027-01-01');
    expect(addDaysToDateKey('2026-12-25', -5)).toBe('2026-12-20');
    expect(toLocalDateKey(new Date(2026, 0, 5))).toBe('2026-01-05');
  });

  it('formats display dates according to user setting', () => {
    expect(formatDisplayDate('2027-01-09', 'YYYY-MM-DD')).toBe('2027-01-09');
    expect(formatDisplayDate('2027-01-09', 'DD/MM/YYYY')).toBe('09/01/2027');
    expect(formatDisplayDate('2027-01-09', 'MM/DD/YYYY')).toBe('01/09/2027');
    expect(formatDisplayDate('2027-01-09', 'MMM D, YYYY')).toBe('Jan 9, 2027');
  });

  it('evaluates overnight and daytime quiet hours correctly', () => {
    const night = new Date(2026, 11, 25, 23, 15);
    const early = new Date(2026, 11, 25, 6, 30);
    const noon = new Date(2026, 11, 25, 12, 0);

    expect(isWithinQuietHours('22:00', '07:30', night)).toBe(true);
    expect(isWithinQuietHours('22:00', '07:30', early)).toBe(true);
    expect(isWithinQuietHours('22:00', '07:30', noon)).toBe(false);
    expect(isWithinQuietHours('13:00', '15:00', noon)).toBe(false);
  });
});

describe('OCR date parser', () => {
  it('parses ISO, DMY, and named-month printed expiry dates', () => {
    expect(parseExpiryDateFromText('EXP 2027-01-15')).toBe('2027-01-15');
    expect(parseExpiryDateFromText('BB 08/02/2027 LOT 42')).toBe('2027-02-08');
    expect(parseExpiryDateFromText('USE BY 19 MAR 2027')).toBe('2027-03-19');
    expect(parseExpiryDateFromText('NO DATE HERE')).toBeNull();
  });
});
