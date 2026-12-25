import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type Product,
  type ProductInput,
  type ReminderNotification,
  type SortOption,
  type StatusTab,
} from '../types/product';
import {
  buildBackupJson,
  buildProductsCsv,
  parseImportText,
  triggerFileDownload,
} from '../utils/exportImport';
import {
  computeKpiSummary,
  evaluateAllDueReminders,
  filterProducts,
  normalizeReminderOffsets,
  sortProducts,
} from '../utils/reminderEngine';
import { toLocalDateKey } from '../utils/dateUtils';
import {
  checkNotificationPermissionAsync,
  dispatchBrowserNotifications,
  getNotificationPermissionState,
  registerServiceWorkerIfSupported,
  requestBrowserNotificationPermission,
  sendTestBrowserNotification,
  syncNativeScheduledReminders,
  type BrowserPermissionState,
} from '../services/notificationService';
import { buildSampleProducts } from '../services/sampleData';
import {
  createExpiryRepository,
  type ExpiryRepository,
} from '../services/storageRepository';

export interface ToastItem {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

export function useExpiryApp() {
  const repoRef = useRef<ExpiryRepository | null>(null);
  const [storageLabel, setStorageLabel] = useState<string>('Initializing…');
  const [storageKind, setStorageKind] = useState<string>('indexeddb');
  const [loading, setLoading] = useState(true);

  const [products, setProducts] = useState<Product[]>([]);
  const [notifications, setNotifications] = useState<ReminderNotification[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [permissionState, setPermissionState] = useState<BrowserPermissionState>(() =>
    getNotificationPermissionState(),
  );

  // Filters & navigation
  const [tab, setTab] = useState<StatusTab>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [storageFilter, setStorageFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<SortOption>('urgency');
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const productsRef = useRef<Product[]>([]);
  const notificationsRef = useRef<ReminderNotification[]>([]);
  const settingsRef = useRef<AppSettings>(DEFAULT_SETTINGS);

  useEffect(() => {
    productsRef.current = products;
  }, [products]);
  useEffect(() => {
    notificationsRef.current = notifications;
  }, [notifications]);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const pushToast = useCallback((message: string, tone: ToastItem['tone'] = 'info') => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const runReminderCheck = useCallback(
    async (
      sourceProducts: Product[],
      sourceNotifications: ReminderNotification[],
      sourceSettings: AppSettings,
      silentIfNone = true,
    ) => {
      const repo = repoRef.current;
      const newlyTriggered = evaluateAllDueReminders(
        sourceProducts,
        sourceNotifications,
        new Date(),
        { includeExpiryDay: sourceSettings.includeExpiryDayAlert },
      );

      if (newlyTriggered.length === 0) {
        if (!silentIfNone) {
          pushToast('All reminders are up to date — no new alerts due.', 'info');
        }
        return 0;
      }

      const pushCount = dispatchBrowserNotifications(newlyTriggered, sourceSettings);
      const stamped = newlyTriggered.map((n, idx) => ({
        ...n,
        pushSent: idx < pushCount,
      }));
      const merged = [...stamped, ...sourceNotifications].sort(
        (a, b) => new Date(b.triggeredAt).getTime() - new Date(a.triggeredAt).getTime(),
      );

      setNotifications(merged);
      notificationsRef.current = merged;
      if (repo) await repo.saveNotifications(merged);

      if (!silentIfNone) {
        pushToast(
          `${newlyTriggered.length} new expiry alert${newlyTriggered.length === 1 ? '' : 's'} added.`,
          'warning',
        );
      }
      return newlyTriggered.length;
    },
    [pushToast],
  );

  // Bootstrap repository, load persisted state, register SW, evaluate due reminders
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await registerServiceWorkerIfSupported();
        const repo = await createExpiryRepository();
        if (!active) return;
        repoRef.current = repo;
        setStorageLabel(repo.label);
        setStorageKind(repo.kind);

        const [loadedProducts, loadedNotifications, loadedSettings, perm] = await Promise.all([
          repo.getProducts(),
          repo.getNotifications(),
          repo.getSettings(),
          checkNotificationPermissionAsync(),
        ]);
        if (!active) return;

        setProducts(loadedProducts);
        setNotifications(loadedNotifications);
        setSettings(loadedSettings);
        setPermissionState(perm);
        productsRef.current = loadedProducts;
        notificationsRef.current = loadedNotifications;
        settingsRef.current = loadedSettings;

        await runReminderCheck(loadedProducts, loadedNotifications, loadedSettings, true);
        void syncNativeScheduledReminders(loadedProducts, loadedSettings);
      } catch (err) {
        console.error('Initialization failed:', err);
        pushToast('Failed to load local storage data.', 'error');
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [pushToast, runReminderCheck]);

  // Keep native Android scheduled notifications synced whenever inventory or alert settings change
  useEffect(() => {
    if (loading) return;
    void syncNativeScheduledReminders(products, settings);
  }, [loading, products, settings]);

  // Periodic background reminder evaluation while tab is open (every 60s)
  useEffect(() => {
    const id = window.setInterval(() => {
      void runReminderCheck(
        productsRef.current,
        notificationsRef.current,
        settingsRef.current,
        true,
      );
    }, 60_000);
    return () => window.clearInterval(id);
  }, [runReminderCheck]);

  const saveProduct = useCallback(
    async (input: ProductInput, editingId?: string) => {
      const repo = repoRef.current;
      const nowIso = new Date().toISOString();
      const normalizedOffsets = normalizeReminderOffsets(
        input.reminderOffsets,
        settingsRef.current.includeExpiryDayAlert,
      );

      let record: Product;
      if (editingId) {
        const existing = productsRef.current.find((p) => p.id === editingId);
        record = {
          ...(existing ?? {
            id: editingId,
            status: 'active' as const,
            createdAt: nowIso,
          }),
          ...input,
          reminderOffsets: normalizedOffsets,
          // Reset snooze if user changed the expiry date
          snoozedUntil:
            existing && existing.expiryDate !== input.expiryDate
              ? undefined
              : existing?.snoozedUntil,
          updatedAt: nowIso,
        };
      } else {
        const id =
          typeof crypto !== 'undefined' && crypto.randomUUID
            ? `prod_${crypto.randomUUID().slice(0, 12)}`
            : `prod_${Date.now()}`;
        record = {
          ...input,
          id,
          reminderOffsets: normalizedOffsets,
          status: 'active',
          createdAt: nowIso,
          updatedAt: nowIso,
        };
      }

      const nextProducts = editingId
        ? productsRef.current.map((p) => (p.id === editingId ? record : p))
        : [record, ...productsRef.current];

      setProducts(nextProducts);
      productsRef.current = nextProducts;
      if (repo) await repo.saveProduct(record);

      const newAlerts = await runReminderCheck(
        nextProducts,
        notificationsRef.current,
        settingsRef.current,
        true,
      );

      pushToast(
        editingId
          ? `Updated "${record.name}"${newAlerts ? ' · Alert triggered' : ''}`
          : `Added "${record.name}"${newAlerts ? ' · Due alert added' : ''}`,
        'success',
      );
    },
    [pushToast, runReminderCheck],
  );

  const deleteProduct = useCallback(
    async (id: string) => {
      const target = productsRef.current.find((p) => p.id === id);
      const nextProducts = productsRef.current.filter((p) => p.id !== id);
      const nextNotifs = notificationsRef.current.filter((n) => n.productId !== id);

      setProducts(nextProducts);
      setNotifications(nextNotifs);
      productsRef.current = nextProducts;
      notificationsRef.current = nextNotifs;

      const repo = repoRef.current;
      if (repo) {
        await repo.deleteProduct(id);
        await repo.saveNotifications(nextNotifs);
      }
      pushToast(`Deleted "${target?.name ?? 'item'}".`, 'info');
    },
    [pushToast],
  );

  const toggleProductConsumed = useCallback(
    async (id: string) => {
      const target = productsRef.current.find((p) => p.id === id);
      if (!target) return;
      const nowIso = new Date().toISOString();
      const nextStatus = target.status === 'active' ? 'consumed' : 'active';
      const updated: Product = {
        ...target,
        status: nextStatus,
        consumedAt: nextStatus === 'consumed' ? nowIso : undefined,
        snoozedUntil: undefined,
        updatedAt: nowIso,
      };
      const nextProducts = productsRef.current.map((p) => (p.id === id ? updated : p));
      setProducts(nextProducts);
      productsRef.current = nextProducts;
      if (repoRef.current) await repoRef.current.saveProduct(updated);

      pushToast(
        nextStatus === 'consumed'
          ? `Marked "${target.name}" as used.`
          : `Restored "${target.name}" to active inventory.`,
        'success',
      );
    },
    [pushToast],
  );

  const snoozeProduct = useCallback(
    async (id: string, days = 1) => {
      const target = productsRef.current.find((p) => p.id === id);
      if (!target) return;
      const snoozeUntil = new Date(Date.now() + days * 86_400_000).toISOString();
      const updated: Product = {
        ...target,
        snoozedUntil: snoozeUntil,
        updatedAt: new Date().toISOString(),
      };
      const nextProducts = productsRef.current.map((p) => (p.id === id ? updated : p));
      setProducts(nextProducts);
      productsRef.current = nextProducts;
      if (repoRef.current) await repoRef.current.saveProduct(updated);

      pushToast(`Snoozed "${target.name}" alerts for +${days}d.`, 'info');
    },
    [pushToast],
  );

  const markNotificationRead = useCallback(async (id: string) => {
    const next = notificationsRef.current.map((n) => (n.id === id ? { ...n, read: true } : n));
    setNotifications(next);
    notificationsRef.current = next;
    if (repoRef.current) await repoRef.current.saveNotifications(next);
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    const next = notificationsRef.current.map((n) => ({ ...n, read: true }));
    setNotifications(next);
    notificationsRef.current = next;
    if (repoRef.current) await repoRef.current.saveNotifications(next);
    pushToast('All notifications marked as read.', 'success');
  }, [pushToast]);

  const clearNotifications = useCallback(async () => {
    setNotifications([]);
    notificationsRef.current = [];
    if (repoRef.current) await repoRef.current.saveNotifications([]);
    pushToast('Notification feed cleared.', 'info');
  }, [pushToast]);

  const updateSettings = useCallback(
    async (patch: Partial<AppSettings>) => {
      const next: AppSettings = { ...settingsRef.current, ...patch };
      setSettings(next);
      settingsRef.current = next;
      if (repoRef.current) await repoRef.current.saveSettings(next);
    },
    [],
  );

  const enableBrowserNotifications = useCallback(async () => {
    const perm = await requestBrowserNotificationPermission();
    setPermissionState(perm);
    if (perm === 'granted') {
      await updateSettings({ browserNotificationsEnabled: true });
      pushToast('Browser notifications enabled.', 'success');
    } else if (perm === 'denied') {
      await updateSettings({ browserNotificationsEnabled: false });
      pushToast('Notification permission denied in browser settings.', 'warning');
    } else {
      pushToast('Browser notifications are not supported in this context.', 'warning');
    }
    return perm;
  }, [pushToast, updateSettings]);

  const triggerTestNotification = useCallback(() => {
    const sent = sendTestBrowserNotification();
    if (sent) {
      pushToast('Sent test browser notification.', 'success');
    } else {
      pushToast('Grant browser notification permission first to receive OS popups.', 'warning');
    }
  }, [pushToast]);

  const loadSampleItems = useCallback(async () => {
    const samples = buildSampleProducts(new Date());
    const existingIds = new Set(productsRef.current.map((p) => p.id));
    const toAdd = samples.filter((s) => !existingIds.has(s.id));
    const nextProducts =
      toAdd.length > 0 ? [...toAdd, ...productsRef.current] : samples;

    setProducts(nextProducts);
    productsRef.current = nextProducts;
    if (repoRef.current) {
      await repoRef.current.saveProductsBulk(toAdd.length > 0 ? toAdd : samples);
    }

    const alertsAdded = await runReminderCheck(
      nextProducts,
      notificationsRef.current,
      settingsRef.current,
      true,
    );
    pushToast(
      `Loaded ${toAdd.length || samples.length} sample market items${
        alertsAdded ? ` · ${alertsAdded} reminders triggered` : ''
      }.`,
      'success',
    );
  }, [pushToast, runReminderCheck]);

  const clearAllData = useCallback(async () => {
    setProducts([]);
    setNotifications([]);
    productsRef.current = [];
    notificationsRef.current = [];
    if (repoRef.current) {
      await repoRef.current.clearProducts();
      await repoRef.current.saveNotifications([]);
    }
    setTab('all');
    setCategoryFilter('All');
    setStorageFilter('All');
    setSearchQuery('');
    pushToast('Cleared all tracked products and alerts.', 'info');
  }, [pushToast]);

  const exportJsonBackup = useCallback(() => {
    const json = buildBackupJson(
      productsRef.current,
      notificationsRef.current,
      settingsRef.current,
    );
    triggerFileDownload(
      json,
      `expiry-date-checker-backup-${toLocalDateKey()}.json`,
      'application/json',
    );
    pushToast('Downloaded JSON backup.', 'success');
  }, [pushToast]);

  const exportCsvBackup = useCallback(() => {
    const csv = buildProductsCsv(productsRef.current);
    triggerFileDownload(
      csv,
      `expiry-date-checker-items-${toLocalDateKey()}.csv`,
      'text/csv;charset=utf-8',
    );
    pushToast('Downloaded CSV spreadsheet.', 'success');
  }, [pushToast]);

  const importBackupFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const result = parseImportText(text);
        const existingMap = new Map(productsRef.current.map((p) => [p.id, p]));
        for (const p of result.products) existingMap.set(p.id, p);
        const mergedProducts = Array.from(existingMap.values());

        setProducts(mergedProducts);
        productsRef.current = mergedProducts;
        if (repoRef.current) {
          await repoRef.current.saveProductsBulk(result.products);
        }

        let nextNotifs = notificationsRef.current;
        if (result.notifications && result.notifications.length > 0) {
          const notifMap = new Map(nextNotifs.map((n) => [n.dedupeKey, n]));
          for (const n of result.notifications) {
            if (n && n.dedupeKey) notifMap.set(n.dedupeKey, n);
          }
          nextNotifs = Array.from(notifMap.values());
          setNotifications(nextNotifs);
          notificationsRef.current = nextNotifs;
          if (repoRef.current) await repoRef.current.saveNotifications(nextNotifs);
        }

        if (result.settings) {
          await updateSettings(result.settings);
        }

        await runReminderCheck(mergedProducts, nextNotifs, settingsRef.current, true);
        pushToast(
          `Imported ${result.products.length} item${result.products.length === 1 ? '' : 's'} from ${result.format.toUpperCase()}.`,
          'success',
        );
      } catch (err) {
        pushToast(
          err instanceof Error ? err.message : 'Failed to import backup file.',
          'error',
        );
      }
    },
    [pushToast, runReminderCheck, updateSettings],
  );

  const checkRemindersNow = useCallback(async () => {
    await runReminderCheck(
      productsRef.current,
      notificationsRef.current,
      settingsRef.current,
      false,
    );
  }, [runReminderCheck]);

  // Derived data
  const kpi = useMemo(() => computeKpiSummary(products), [products]);
  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications],
  );
  const sentDedupeKeys = useMemo(
    () => new Set(notifications.map((n) => n.dedupeKey)),
    [notifications],
  );
  const visibleProducts = useMemo(() => {
    const filtered = filterProducts(products, {
      tab,
      category: categoryFilter,
      storage: storageFilter,
      query: searchQuery,
    });
    return sortProducts(filtered, sortBy);
  }, [products, tab, categoryFilter, storageFilter, searchQuery, sortBy]);

  return {
    loading,
    storageLabel,
    storageKind,
    products,
    visibleProducts,
    notifications,
    unreadCount,
    sentDedupeKeys,
    settings,
    permissionState,
    kpi,
    tab,
    setTab,
    categoryFilter,
    setCategoryFilter,
    storageFilter,
    setStorageFilter,
    searchQuery,
    setSearchQuery,
    sortBy,
    setSortBy,
    toasts,
    dismissToast,
    saveProduct,
    deleteProduct,
    toggleProductConsumed,
    snoozeProduct,
    markNotificationRead,
    markAllNotificationsRead,
    clearNotifications,
    updateSettings,
    enableBrowserNotifications,
    triggerTestNotification,
    loadSampleItems,
    clearAllData,
    exportJsonBackup,
    exportCsvBackup,
    importBackupFile,
    checkRemindersNow,
    pushToast,
  };
}
