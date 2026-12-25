import { useState } from 'react';
import {
  BellOff,
  Calendar,
  Check,
  Clock,
  MapPin,
  Package,
  Pencil,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { DateFormatOption, Product } from '../types/product';
import { formatDisplayDate } from '../utils/dateUtils';
import {
  getExpiryStatus,
  getOffsetChipState,
  normalizeReminderOffsets,
} from '../utils/reminderEngine';

interface ProductCardProps {
  product: Product;
  dateFormat: DateFormatOption;
  sentDedupeKeys: Set<string>;
  onMarkUsed: (id: string) => void;
  onSnooze: (id: string) => void;
  onEdit: (product: Product) => void;
  onDelete: (product: Product) => void;
}

export function ProductCard({
  product,
  dateFormat,
  sentDedupeKeys,
  onMarkUsed,
  onSnooze,
  onEdit,
  onDelete,
}: ProductCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const status = getExpiryStatus(product);
  const offsets = normalizeReminderOffsets(product.reminderOffsets);

  return (
    <article
      className={`product-card ${product.status === 'consumed' ? 'is-archived' : ''}`}
      data-urgency={status.urgency}
    >
      <div className="card-main">
        <div className="card-thumb">
          {product.imageUrl && !imgFailed ? (
            <img
              src={product.imageUrl}
              alt={product.name}
              loading="lazy"
              onError={() => setImgFailed(true)}
            />
          ) : (
            <Package size={24} aria-hidden="true" />
          )}
        </div>

        <div className="card-body">
          <div className="card-pill-row">
            <span className={`countdown-pill urgency-${status.urgency} tabular`}>
              {status.countdownLabel}
            </span>
            <span className="card-qty-label tabular">
              {product.quantity} {product.unit}
            </span>
          </div>

          <h3 className="card-title" title={product.name}>
            {product.name}
          </h3>

          {product.brandNotes && (
            <p className="card-notes" title={product.brandNotes}>
              {product.brandNotes}
            </p>
          )}

          <div className="card-meta-row">
            <span className="meta-badge">{product.category}</span>
            <span className="meta-badge">
              <MapPin size={11} aria-hidden="true" />
              {product.storageLocation}
            </span>
            {status.isSnoozed && (
              <span className="meta-badge meta-badge-snoozed" title="Alerts snoozed">
                <BellOff size={11} aria-hidden="true" />
                Snoozed
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="card-details-strip">
        <span className="expiry-date-label mono tabular">
          <Calendar size={12} aria-hidden="true" />
          Exp: {formatDisplayDate(product.expiryDate, dateFormat)}
        </span>

        {product.status === 'active' && offsets.length > 0 && (
          <div className="reminder-chips-inline" aria-label="Configured reminder thresholds">
            {offsets.map((off) => {
              const chipState = getOffsetChipState(product, off, sentDedupeKeys);
              return (
                <span
                  key={off}
                  className={`reminder-mini-chip ${chipState === 'due' ? 'is-due' : ''} ${
                    chipState === 'sent' ? 'is-sent' : ''
                  }`}
                  title={
                    chipState === 'sent'
                      ? `${off === 0 ? 'Expiry-day' : `${off}-day`} alert sent`
                      : chipState === 'due'
                        ? `${off === 0 ? 'Expiry-day' : `${off}-day`} threshold reached`
                        : `${off === 0 ? 'Expiry-day' : `${off}-day`} reminder scheduled`
                  }
                >
                  {off === 0 ? '0d' : `${off}d`}
                </span>
              );
            })}
          </div>
        )}
      </div>

      <div className="card-actions">
        <button
          type="button"
          className="card-action-btn primary-action"
          onClick={() => onMarkUsed(product.id)}
          aria-label={
            product.status === 'active'
              ? `Mark ${product.name} as used`
              : `Restore ${product.name}`
          }
        >
          {product.status === 'active' ? (
            <>
              <Check size={13} strokeWidth={2.5} />
              Mark Used
            </>
          ) : (
            <>
              <RotateCcw size={13} />
              Restore
            </>
          )}
        </button>

        {product.status === 'active' && (
          <button
            type="button"
            className="card-action-btn"
            onClick={() => onSnooze(product.id)}
            aria-label={`Snooze ${product.name} alerts for 1 day`}
          >
            <Clock size={13} />
            Snooze +1d
          </button>
        )}

        <span className="card-actions-spacer" />

        <button
          type="button"
          className="card-action-btn"
          onClick={() => onEdit(product)}
          aria-label={`Edit ${product.name}`}
          title="Edit"
        >
          <Pencil size={13} />
        </button>

        <button
          type="button"
          className="card-action-btn danger-action"
          onClick={() => onDelete(product)}
          aria-label={`Delete ${product.name}`}
          title="Delete"
        >
          <Trash2 size={13} />
        </button>
      </div>
    </article>
  );
}
