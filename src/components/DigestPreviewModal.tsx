import { Check, Copy, Mail, X } from 'lucide-react';
import { useState } from 'react';
import type { DateFormatOption, Product } from '../types/product';
import { formatDisplayDate } from '../utils/dateUtils';
import { buildDigestBuckets } from '../utils/reminderEngine';

interface DigestPreviewModalProps {
  open: boolean;
  products: Product[];
  recipientEmail: string;
  dateFormat: DateFormatOption;
  onClose: () => void;
  onStubSend: () => void;
}

export function DigestPreviewModal({
  open,
  products,
  recipientEmail,
  dateFormat,
  onClose,
  onStubSend,
}: DigestPreviewModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const buckets = buildDigestBuckets(products);

  const buildPlainText = () => {
    const lines = [
      `Expiry Date Checker — Daily Digest`,
      `To: ${recipientEmail || '(no email configured)'}`,
      `Flagged items: ${buckets.totalFlagged}`,
      '',
    ];
    const addGroup = (label: string, items: Product[]) => {
      if (items.length === 0) return;
      lines.push(`${label} (${items.length}):`);
      for (const p of items) {
        lines.push(`- ${p.name} (${p.quantity} ${p.unit}, ${p.storageLocation}) — Exp ${formatDisplayDate(p.expiryDate, dateFormat)}`);
      }
      lines.push('');
    };
    addGroup('EXPIRED', buckets.expired);
    addGroup('CRITICAL (≤ 1 DAY)', buckets.oneDay);
    addGroup('SOON (2–3 DAYS)', buckets.threeDay);
    addGroup('UPCOMING (4–7 DAYS)', buckets.sevenDay);
    return lines.join('\n').trim();
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildPlainText());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const renderGroup = (title: string, colorVar: string, items: Product[]) => {
    if (items.length === 0) return null;
    return (
      <div>
        <h3 className="digest-section-title" style={{ color: colorVar }}>
          {title} ({items.length})
        </h3>
        <ul className="digest-list">
          {items.map((p) => (
            <li key={p.id} className="digest-row">
              <span>
                <strong>{p.name}</strong> · {p.quantity} {p.unit}
              </span>
              <span className="mono" style={{ color: 'var(--ink-secondary)' }}>
                {formatDisplayDate(p.expiryDate, dateFormat)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    );
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="digest-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel">
        <div className="modal-header">
          <h2 id="digest-modal-title" className="modal-title">
            Daily Email Digest Preview
          </h2>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close digest preview"
          >
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          <div className="digest-preview-box">
            <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
              <strong>To:</strong> {recipientEmail || 'Add an email address in Settings'}
              <br />
              <strong>Subject:</strong> Expiry Digest — {buckets.totalFlagged} item
              {buckets.totalFlagged === 1 ? '' : 's'} need attention
            </div>

            {buckets.totalFlagged === 0 ? (
              <p style={{ margin: 0, color: 'var(--fresh-ink)', fontWeight: 600 }}>
                Everything looks fresh! No active items hit the 7d, 3d, 1d, or expired thresholds.
              </p>
            ) : (
              <>
                {renderGroup('Expired', 'var(--expired-ink)', buckets.expired)}
                {renderGroup('Critical (Today / Tomorrow)', 'var(--critical-ink)', buckets.oneDay)}
                {renderGroup('Expiring in 2–3 Days', 'var(--soon-ink)', buckets.threeDay)}
                {renderGroup('Expiring in 4–7 Days', 'var(--soon-ink)', buckets.sevenDay)}
              </>
            )}
          </div>
          <span className="field-hint">
            Note: Email delivery is stubbed locally. Configure SMTP/Resend/Postmark env vars on the
            companion server (<code>POST /api/digest/send</code>) for automated daily delivery.
          </span>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={handleCopy}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? 'Copied' : 'Copy Text'}
          </button>
          <button type="button" className="btn btn-primary" onClick={onStubSend}>
            <Mail size={14} />
            Queue Test Digest (Stub)
          </button>
        </div>
      </div>
    </div>
  );
}
