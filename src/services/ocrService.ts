import { addDaysToDateKey } from '../utils/dateUtils';

export interface OcrExtractionResult {
  detectedDate: string | null; // YYYY-MM-DD
  confidence: number; // 0..1
  rawText: string;
  source: 'hook-stub' | 'provider-api';
  note: string;
}

/**
 * Pure helper that parses common printed market expiry formats from raw OCR text
 * (e.g. "EXP 2027-01-15", "BB 14/01/2027", "USE BY 05 JAN 2027").
 */
export function parseExpiryDateFromText(text: string): string | null {
  const normalized = text.toUpperCase();

  // YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = normalized.match(/\b(20\d{2})[-/.](0?[1-9]|1[0-2])[-/.](0?[1-9]|[12]\d|3[01])\b/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = normalized.match(/\b(0?[1-9]|[12]\d|3[01])[-/.](0?[1-9]|1[0-2])[-/.](20\d{2})\b/);
  if (dmyMatch) {
    const [, d, m, y] = dmyMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // DD MMM YYYY (e.g. 12 JAN 2027)
  const months: Record<string, string> = {
    JAN: '01',
    FEB: '02',
    MAR: '03',
    APR: '04',
    MAY: '05',
    JUN: '06',
    JUL: '07',
    AUG: '08',
    SEP: '09',
    OCT: '10',
    NOV: '11',
    DEC: '12',
  };
  const namedMatch = normalized.match(
    /\b(0?[1-9]|[12]\d|3[01])\s+(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*\s+(20\d{2})\b/,
  );
  if (namedMatch) {
    const [, d, mon, y] = namedMatch;
    return `${y}-${months[mon]}-${d.padStart(2, '0')}`;
  }

  return null;
}

/**
 * OCR / Date-Assist placeholder hook.
 * In production, replace the body with a call to Tesseract.js, Google Cloud Vision,
 * AWS Textract, or your backend `POST /api/ocr/extract-date` endpoint.
 */
export async function extractExpiryDateFromImage(
  _imageDataUrl: string,
  hintFilename?: string,
): Promise<OcrExtractionResult> {
  // Brief simulated latency for realistic UX feedback
  await new Promise((resolve) => setTimeout(resolve, 650));

  // First check if filename itself encodes a date (handy for testing OCR regex parsing)
  const fromName = hintFilename ? parseExpiryDateFromText(hintFilename) : null;
  if (fromName) {
    return {
      detectedDate: fromName,
      confidence: 0.91,
      rawText: `EXP ${fromName}`,
      source: 'hook-stub',
      note: 'Simulated OCR hook parsed date from file metadata. Wire Tesseract.js or Cloud Vision API for live label scanning.',
    };
  }

  // Default realistic demo extraction (+5 days from today)
  const suggested = addDaysToDateKey(new Date(), 5);
  return {
    detectedDate: suggested,
    confidence: 0.78,
    rawText: `BEST BEFORE ${suggested}`,
    source: 'hook-stub',
    note: 'Demo OCR placeholder hook — suggested +5 days. Always double-check the printed date on your package.',
  };
}
