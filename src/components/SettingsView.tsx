import { useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Database,
  Download,
  Mail,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  DATE_FORMATS,
  type AppSettings,
  type DateFormatOption,
} from '../types/product';
import type { BrowserPermissionState } from '../services/notificationService';
import { API_URL_OVERRIDE_KEY } from '../services/storageRepository';
import { normalizeReminderOffsets } from '../utils/reminderEngine';

interface SettingsViewProps {
  settings: AppSettings;
  storageLabel: string;
  storageKind: string;
  permissionState: BrowserPermissionState;
  productCount: number;
  onBack: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onEnableNotifications: () => Promise<BrowserPermissionState>;
  onTestNotification: () => void;
  onOpenDigestPreview: () => void;
  onExportJson: () => void;
  onExportCsv: () => void;
  onImportFile: (file: File) => Promise<void>;
  onLoadSamples: () => Promise<void>;
  onRequestClearAll: () => void;
}

const DEFAULT_CHIP_OPTIONS = [30, 14, 7, 3, 1, 0];

export function SettingsView({
  settings,
  storageLabel,
  storageKind,
  permissionState,
  productCount,
  onBack,
  onUpdateSettings,
  onEnableNotifications,
  onTestNotification,
  onOpenDigestPreview,
  onExportJson,
  onExportCsv,
  onImportFile,
  onLoadSamples,
  onRequestClearAll,
}: SettingsViewProps) {
  const [customDay, setCustomDay] = useState('');
  const [apiUrlDraft, setApiUrlDraft] = useState(() => {
    try {
      return localStorage.getItem(API_URL_OVERRIDE_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const importRef = useRef<HTMLInputElement | null>(null);

  const saveApiUrlAndReload = () => {
    try {
      const trimmed = apiUrlDraft.trim();
      if (trimmed) localStorage.setItem(API_URL_OVERRIDE_KEY, trimmed);
      else localStorage.removeItem(API_URL_OVERRIDE_KEY);
      window.location.reload();
    } catch {
      // Ignore storage error in restricted contexts
    }
  };

  const toggleDefaultOffset = (day: number) => {
    const next = settings.defaultReminderOffsets.includes(day)
      ? settings.defaultReminderOffsets.filter((d) => d !== day)
      : normalizeReminderOffsets([...settings.defaultReminderOffsets, day]);
    void onUpdateSettings({ defaultReminderOffsets: next });
  };

  const addCustomDefaultDay = () => {
    const n = Number(customDay);
    if (!Number.isInteger(n) || n < 0 || n > 365) return;
    void onUpdateSettings({
      defaultReminderOffsets: normalizeReminderOffsets([...settings.defaultReminderOffsets, n]),
    });
    setCustomDay('');
  };

  const chips = Array.from(
    new Set([...DEFAULT_CHIP_OPTIONS, ...settings.defaultReminderOffsets]),
  ).sort((a, b) => b - a);

  return (
    <div className="settings-layout">
      <div className="page-heading" style={{ marginBottom: 4 }}>
        <div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onBack}
            style={{ marginLeft: -10, marginBottom: 6 }}
          >
            <ArrowLeft size={14} />
            Back to Inventory
          </button>
          <h1 className="page-title">Settings &amp; Backup</h1>
          <p className="page-subtitle">
            Configure default reminder intervals, quiet hours, notifications, and data exports.
          </p>
        </div>
      </div>

      {/* Reminders & Date Format */}
      <section className="settings-card">
        <div className="settings-card-header">
          <div>
            <h2 className="settings-card-title">
              <Bell size={16} />
              Reminder Defaults
            </h2>
            <p className="settings-card-desc">
              Applied automatically whenever you add a new product.
            </p>
          </div>
        </div>

        <div className="field">
          <span className="field-label">Default Reminder Offsets (days before expiry)</span>
          <div className="preset-row">
            {chips.map((d) => {
              const active = settings.defaultReminderOffsets.includes(d);
              return (
                <button
                  key={d}
                  type="button"
                  className={`chip-btn mono ${active ? 'is-active' : ''}`}
                  onClick={() => toggleDefaultOffset(d)}
                  aria-pressed={active}
                >
                  {d === 0 ? '0d (Expiry day)' : `${d}d`}
                </button>
              );
            })}
          </div>
          <div className="custom-offset-row">
            <input
              type="number"
              min="0"
              max="365"
              className="input mono"
              placeholder="Custom day"
              value={customDay}
              onChange={(e) => setCustomDay(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={addCustomDefaultDay}
            >
              <Plus size={13} />
              Add
            </button>
          </div>
        </div>

        <div className="setting-row">
          <div className="setting-row-info">
            <div className="setting-row-label">Always alert on expiry day (0d)</div>
            <div className="setting-row-sub">
              Include an automatic day-of expiry alert alongside your chosen offsets.
            </div>
          </div>
          <label className="switch">
            <input
              type="checkbox"
              checked={settings.includeExpiryDayAlert}
              onChange={(e) =>
                void onUpdateSettings({ includeExpiryDayAlert: e.target.checked })
              }
            />
            <span className="switch-slider" />
          </label>
        </div>

        <div className="setting-row">
          <div className="setting-row-info">
            <div className="setting-row-label">Display Date Format</div>
            <div className="setting-row-sub">
              Controls how expiry dates appear on cards and digest previews.
            </div>
          </div>
          <select
            className="select"
            style={{ width: 'auto', minWidth: 160 }}
            value={settings.dateFormat}
            onChange={(e) =>
              void onUpdateSettings({ dateFormat: e.target.value as DateFormatOption })
            }
          >
            {DATE_FORMATS.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Browser Notifications & Quiet Hours */}
      <section className="settings-card">
        <div className="settings-card-header">
          <div>
            <h2 className="settings-card-title">
              <Bell size={16} />
              Push &amp; Quiet Hours
            </h2>
            <p className="settings-card-desc">
              Permission status:{' '}
              <strong style={{ textTransform: 'capitalize' }}>{permissionState}</strong>
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-soft btn-sm"
              onClick={() => void onEnableNotifications()}
            >
              {permissionState === 'granted' ? 'Re-verify Permission' : 'Enable Browser Alerts'}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onTestNotification}
            >
              <Send size={13} />
              Send Test
            </button>
          </div>
        </div>

        <div className="setting-row">
          <div className="setting-row-info">
            <div className="setting-row-label">Enable OS / browser notifications</div>
            <div className="setting-row-sub">
              Sends deduplicated alerts when the app evaluates due thresholds.
            </div>
          </div>
          <label className="switch">
            <input
              type="checkbox"
              checked={settings.browserNotificationsEnabled && permissionState === 'granted'}
              onChange={(e) => {
                if (e.target.checked && permissionState !== 'granted') {
                  void onEnableNotifications();
                } else {
                  void onUpdateSettings({ browserNotificationsEnabled: e.target.checked });
                }
              }}
            />
            <span className="switch-slider" />
          </label>
        </div>

        <div className="setting-row">
          <div className="setting-row-info">
            <div className="setting-row-label">Quiet Hours</div>
            <div className="setting-row-sub">
              Suppress browser popup notifications during sleeping hours.
            </div>
          </div>
          <label className="switch">
            <input
              type="checkbox"
              checked={settings.quietHoursEnabled}
              onChange={(e) => void onUpdateSettings({ quietHoursEnabled: e.target.checked })}
            />
            <span className="switch-slider" />
          </label>
        </div>

        {settings.quietHoursEnabled && (
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="quiet-start" className="field-label">
                Quiet Hours Start
              </label>
              <input
                id="quiet-start"
                type="time"
                className="input mono"
                value={settings.quietHoursStart}
                onChange={(e) => void onUpdateSettings({ quietHoursStart: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="quiet-end" className="field-label">
                Quiet Hours End
              </label>
              <input
                id="quiet-end"
                type="time"
                className="input mono"
                value={settings.quietHoursEnd}
                onChange={(e) => void onUpdateSettings({ quietHoursEnd: e.target.value })}
              />
            </div>
          </div>
        )}
      </section>

      {/* Daily Email Digest (stubbed hook) */}
      <section className="settings-card">
        <div className="settings-card-header">
          <div>
            <h2 className="settings-card-title">
              <Mail size={16} />
              Daily Email Digest (Stubbed Hook)
            </h2>
            <p className="settings-card-desc">
              Toggle a daily summary of items hitting 7d, 3d, 1d, or expired thresholds.
            </p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenDigestPreview}>
            Preview Digest
          </button>
        </div>

        <div className="setting-row">
          <div className="setting-row-info">
            <div className="setting-row-label">Enable Daily Summary</div>
            <div className="setting-row-sub">
              Prepares a digest payload ready for the server cron mailer.
            </div>
          </div>
          <label className="switch">
            <input
              type="checkbox"
              checked={settings.emailDigestEnabled}
              onChange={(e) => void onUpdateSettings({ emailDigestEnabled: e.target.checked })}
            />
            <span className="switch-slider" />
          </label>
        </div>

        <div className="form-grid-2">
          <div className="field">
            <label htmlFor="digest-email" className="field-label">
              Recipient Email
            </label>
            <input
              id="digest-email"
              type="email"
              className="input"
              placeholder="you@example.com"
              value={settings.emailDigestAddress}
              onChange={(e) => void onUpdateSettings({ emailDigestAddress: e.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="digest-time" className="field-label">
              Preferred Send Time
            </label>
            <input
              id="digest-time"
              type="time"
              className="input mono"
              value={settings.emailDigestTime}
              onChange={(e) => void onUpdateSettings({ emailDigestTime: e.target.value })}
            />
          </div>
        </div>
      </section>

      {/* Storage, Backup & Sample Data */}
      <section className="settings-card">
        <div className="settings-card-header">
          <div>
            <h2 className="settings-card-title">
              <Database size={16} />
              Storage &amp; Data Backup
            </h2>
            <p className="settings-card-desc">
              Active backend: <strong>{storageLabel}</strong> ({storageKind}) · {productCount}{' '}
              stored product{productCount === 1 ? '' : 's'}
            </p>
          </div>
        </div>

        <div className="setting-row">
          <div className="setting-row-info">
            <div className="setting-row-label">MongoDB API Server URL</div>
            <div className="setting-row-sub">
              Leave blank for offline IndexedDB storage. On Android emulator use{' '}
              <code>http://10.0.2.2:3001</code>, or enter your deployed HTTPS API URL.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              id="api-url-input"
              type="url"
              className="input mono"
              style={{ width: 240 }}
              placeholder="http://10.0.2.2:3001"
              value={apiUrlDraft}
              onChange={(e) => setApiUrlDraft(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={saveApiUrlAndReload}
            >
              Save &amp; Reconnect
            </button>
          </div>
        </div>

        <div className="setting-row">
          <div className="setting-row-info">
            <div className="setting-row-label">Export / Import Backup</div>
            <div className="setting-row-sub">
              Download JSON (full backup with images &amp; settings) or CSV spreadsheet.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onExportJson}>
              <Download size={13} />
              Export JSON
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onExportCsv}>
              <Download size={13} />
              Export CSV
            </button>
            <button
              type="button"
              className="btn btn-soft btn-sm"
              onClick={() => importRef.current?.click()}
            >
              <Upload size={13} />
              Import File
            </button>
            <input
              ref={importRef}
              type="file"
              accept=".json,.csv,application/json,text/csv"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void onImportFile(file);
              }}
            />
          </div>
        </div>

        <div className="setting-row">
          <div className="setting-row-info">
            <div className="setting-row-label">Sample Market Items &amp; Reset</div>
            <div className="setting-row-sub">
              Seed 10 items covering expired, today, 1d, 3d, 5d, 7d, fresh, and archived states.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void onLoadSamples()}>
              <Sparkles size={13} />
              Load Sample Items
            </button>
            <button type="button" className="btn btn-danger btn-sm" onClick={onRequestClearAll}>
              <Trash2 size={13} />
              Clear All Data
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
