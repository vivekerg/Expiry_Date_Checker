import {
  BellOff,
  Check,
  CheckCheck,
  Clock,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import type { ReminderNotification } from '../types/product';
import { formatRelativeTime } from '../utils/dateUtils';

interface NotificationDrawerProps {
  open: boolean;
  notifications: ReminderNotification[];
  unreadCount: number;
  onClose: () => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onClearAll: () => void;
  onCheckNow: () => void;
  onSnoozeProduct: (productId: string) => void;
  onMarkProductUsed: (productId: string) => void;
}

export function NotificationDrawer({
  open,
  notifications,
  unreadCount,
  onClose,
  onMarkRead,
  onMarkAllRead,
  onClearAll,
  onCheckNow,
  onSnoozeProduct,
  onMarkProductUsed,
}: NotificationDrawerProps) {
  if (!open) return null;

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Notification Center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="drawer-panel">
        <div className="modal-header">
          <div>
            <h2 className="modal-title">Notifications</h2>
            <div className="field-hint">
              {unreadCount > 0
                ? `${unreadCount} unread reminder${unreadCount === 1 ? '' : 's'}`
                : 'All caught up'}
            </div>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close notifications"
          >
            <X size={16} />
          </button>
        </div>

        <div className="drawer-toolbar">
          <button type="button" className="btn btn-secondary btn-sm" onClick={onCheckNow}>
            <RefreshCw size={12} />
            Check Now
          </button>

          <div style={{ display: 'flex', gap: 6 }}>
            {unreadCount > 0 && (
              <button
                id="mark-all-read-btn"
                type="button"
                className="btn btn-soft btn-sm"
                onClick={onMarkAllRead}
              >
                <CheckCheck size={13} />
                Mark all read
              </button>
            )}
            {notifications.length > 0 && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={onClearAll}
                title="Clear feed"
                aria-label="Clear notification feed"
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>
        </div>

        <div className="drawer-list">
          {notifications.length === 0 ? (
            <div
              style={{
                padding: '48px 16px',
                textAlign: 'center',
                color: 'var(--ink-muted)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <BellOff size={26} />
              <div style={{ fontWeight: 700, color: 'var(--ink-secondary)' }}>
                No expiry alerts yet
              </div>
              <div style={{ fontSize: 12.5, maxWidth: 260 }}>
                Reminders appear here once products hit your 7d, 3d, 1d, 0d, or custom thresholds.
              </div>
            </div>
          ) : (
            notifications.map((item) => (
              <article
                key={item.id}
                className={`notif-item ${!item.read ? 'is-unread' : ''} urgency-border-${item.urgency}`}
              >
                <div className="notif-item-top">
                  <span className="notif-title">{item.title}</span>
                  <span className={`countdown-pill urgency-${item.urgency}`}>
                    {item.offsetDays < 0
                      ? 'Expired'
                      : item.offsetDays === 0
                        ? 'Today'
                        : `${item.offsetDays}d alert`}
                  </span>
                </div>
                <p className="notif-msg">{item.message}</p>
                <div className="notif-meta">
                  <span>
                    {item.category} · {formatRelativeTime(item.triggeredAt)}
                    {item.pushSent ? ' · Push sent' : ''}
                  </span>
                  <span className="mono">{item.read ? 'Read' : 'Unread'}</span>
                </div>
                <div className="notif-actions">
                  {!item.read && (
                    <button
                      type="button"
                      className="card-action-btn"
                      onClick={() => onMarkRead(item.id)}
                    >
                      <Check size={12} />
                      Mark read
                    </button>
                  )}
                  <button
                    type="button"
                    className="card-action-btn"
                    onClick={() => onSnoozeProduct(item.productId)}
                  >
                    <Clock size={12} />
                    Snooze +1d
                  </button>
                  <button
                    type="button"
                    className="card-action-btn primary-action"
                    onClick={() => onMarkProductUsed(item.productId)}
                  >
                    Mark Used
                  </button>
                </div>
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
