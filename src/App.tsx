import { useState } from 'react';
import { Bell, Loader2, Mail, Plus, Search, Sparkles, X } from 'lucide-react';
import { useExpiryApp } from './hooks/useExpiryApp';
import type { Product } from './types/product';
import { Header } from './components/Header';
import { KpiStrip } from './components/KpiStrip';
import { FilterBar } from './components/FilterBar';
import { ProductCard } from './components/ProductCard';
import { ProductModal } from './components/ProductModal';
import { NotificationDrawer } from './components/NotificationDrawer';
import { DigestPreviewModal } from './components/DigestPreviewModal';
import { SettingsView } from './components/SettingsView';
import { EmptyState } from './components/EmptyState';
import { MobileBottomNav } from './components/MobileBottomNav';
import { ConfirmDialog } from './components/ConfirmDialog';
import { ToastContainer } from './components/ToastContainer';

export function App() {
  const app = useExpiryApp();
  const [activeView, setActiveView] = useState<'inventory' | 'settings'>('inventory');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [digestOpen, setDigestOpen] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);

  const openAddModal = () => {
    setEditingProduct(null);
    setModalOpen(true);
  };

  const openEditModal = (product: Product) => {
    setEditingProduct(product);
    setModalOpen(true);
  };

  const resetFilters = () => {
    app.setTab('all');
    app.setCategoryFilter('All');
    app.setStorageFilter('All');
    app.setSearchQuery('');
  };

  const showPermissionBanner =
    activeView === 'inventory' &&
    app.products.length > 0 &&
    app.permissionState === 'default' &&
    !bannerDismissed;

  return (
    <div className="app-shell">
      <Header
        activeView={activeView}
        onChangeView={setActiveView}
        searchQuery={app.searchQuery}
        onSearchChange={app.setSearchQuery}
        unreadCount={app.unreadCount}
        onOpenNotifications={() => setDrawerOpen(true)}
        onOpenAdd={openAddModal}
      />

      <main className="main-container">
        {app.loading ? (
          <div className="loading-shell">
            <Loader2 size={20} className="spin" />
            Loading your pantry…
          </div>
        ) : activeView === 'settings' ? (
          <SettingsView
            settings={app.settings}
            storageLabel={app.storageLabel}
            storageKind={app.storageKind}
            permissionState={app.permissionState}
            productCount={app.products.length}
            onBack={() => setActiveView('inventory')}
            onUpdateSettings={app.updateSettings}
            onEnableNotifications={app.enableBrowserNotifications}
            onTestNotification={app.triggerTestNotification}
            onOpenDigestPreview={() => setDigestOpen(true)}
            onExportJson={app.exportJsonBackup}
            onExportCsv={app.exportCsvBackup}
            onImportFile={app.importBackupFile}
            onLoadSamples={app.loadSampleItems}
            onRequestClearAll={() => setClearConfirmOpen(true)}
          />
        ) : (
          <>
            <div className="page-heading">
              <div>
                <h1 className="page-title">Inventory &amp; Expiry Alerts</h1>
                <p className="page-subtitle">
                  {app.products.length === 0
                    ? 'Keep groceries, dairy, medicines, and pantry items fresh before they expire.'
                    : `Tracking ${app.kpi.totalActive} active item${
                        app.kpi.totalActive === 1 ? '' : 's'
                      } · Stored in ${app.storageLabel}`}
                </p>
              </div>
              <div className="heading-meta-actions">
                <button
                  id="digest-preview-btn"
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setDigestOpen(true)}
                >
                  <Mail size={14} />
                  Digest Preview
                </button>
                {app.products.length === 0 && (
                  <button
                    type="button"
                    className="btn btn-soft btn-sm"
                    onClick={() => void app.loadSampleItems()}
                  >
                    <Sparkles size={14} />
                    Load Samples
                  </button>
                )}
              </div>
            </div>

            <div className="mobile-search-row">
              <Search size={16} className="header-search-icon" aria-hidden="true" />
              <input
                id="mobile-search-input"
                type="search"
                className="input"
                placeholder="Search products, brand, barcode…"
                value={app.searchQuery}
                onChange={(e) => app.setSearchQuery(e.target.value)}
                aria-label="Search products"
              />
            </div>

            {showPermissionBanner && (
              <div className="permission-banner" role="region" aria-label="Enable notifications">
                <div className="permission-banner-content">
                  <Bell size={18} color="var(--brand)" aria-hidden="true" />
                  <span>
                    Turn on browser alerts to get proactive 7-day, 3-day, and 1-day expiry
                    reminders.
                  </span>
                </div>
                <div className="permission-banner-actions">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => void app.enableBrowserNotifications()}
                  >
                    Enable Alerts
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setBannerDismissed(true)}
                    aria-label="Dismiss notification prompt"
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>
            )}

            <KpiStrip kpi={app.kpi} activeTab={app.tab} onSelectTab={app.setTab} />

            <FilterBar
              tab={app.tab}
              onTabChange={app.setTab}
              categoryFilter={app.categoryFilter}
              onCategoryChange={app.setCategoryFilter}
              storageFilter={app.storageFilter}
              onStorageChange={app.setStorageFilter}
              sortBy={app.sortBy}
              onSortChange={app.setSortBy}
              kpi={app.kpi}
            />

            {app.visibleProducts.length === 0 ? (
              <EmptyState
                hasAnyProducts={app.products.length > 0}
                onAddProduct={openAddModal}
                onLoadSamples={() => void app.loadSampleItems()}
                onResetFilters={resetFilters}
              />
            ) : (
              <section className="product-grid" aria-label="Tracked products">
                {app.visibleProducts.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    dateFormat={app.settings.dateFormat}
                    sentDedupeKeys={app.sentDedupeKeys}
                    onMarkUsed={(id) => void app.toggleProductConsumed(id)}
                    onSnooze={(id) => void app.snoozeProduct(id, 1)}
                    onEdit={openEditModal}
                    onDelete={setDeleteTarget}
                  />
                ))}
              </section>
            )}

            {/* Mobile-friendly floating fallback when inventory has items */}
            {app.products.length > 0 && (
              <div
                style={{
                  marginTop: 20,
                  display: 'flex',
                  justifyContent: 'center',
                }}
              >
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={openAddModal}
                >
                  <Plus size={14} />
                  Log another market item
                </button>
              </div>
            )}
          </>
        )}
      </main>

      <MobileBottomNav
        activeView={activeView}
        unreadCount={app.unreadCount}
        onSelectInventory={() => setActiveView('inventory')}
        onOpenAlerts={() => setDrawerOpen(true)}
        onOpenAdd={openAddModal}
        onSelectSettings={() => setActiveView('settings')}
      />

      {modalOpen && (
        <ProductModal
          key={editingProduct?.id ?? 'new'}
          open={modalOpen}
          editingProduct={editingProduct}
          defaultOffsets={app.settings.defaultReminderOffsets}
          includeExpiryDayDefault={app.settings.includeExpiryDayAlert}
          onClose={() => setModalOpen(false)}
          onSubmit={app.saveProduct}
        />
      )}

      <NotificationDrawer
        open={drawerOpen}
        notifications={app.notifications}
        unreadCount={app.unreadCount}
        onClose={() => setDrawerOpen(false)}
        onMarkRead={(id) => void app.markNotificationRead(id)}
        onMarkAllRead={() => void app.markAllNotificationsRead()}
        onClearAll={() => void app.clearNotifications()}
        onCheckNow={() => void app.checkRemindersNow()}
        onSnoozeProduct={(id) => void app.snoozeProduct(id, 1)}
        onMarkProductUsed={(id) => void app.toggleProductConsumed(id)}
      />

      <DigestPreviewModal
        open={digestOpen}
        products={app.products}
        recipientEmail={app.settings.emailDigestAddress}
        dateFormat={app.settings.dateFormat}
        onClose={() => setDigestOpen(false)}
        onStubSend={() => {
          setDigestOpen(false);
          app.pushToast(
            'Daily digest queued (stub). Configure SMTP/Resend on the companion server to email.',
            'success',
          );
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete product?"
        description={`Remove "${deleteTarget?.name ?? ''}" and its reminder history? This cannot be undone.`}
        confirmLabel="Delete"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            void app.deleteProduct(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
      />

      <ConfirmDialog
        open={clearConfirmOpen}
        title="Clear all data?"
        description="This deletes every tracked product and alert stored in this browser. Export a JSON backup first if you want to keep a copy."
        confirmLabel="Clear Everything"
        onCancel={() => setClearConfirmOpen(false)}
        onConfirm={() => {
          void app.clearAllData();
          setClearConfirmOpen(false);
          setActiveView('inventory');
        }}
      />

      <ToastContainer toasts={app.toasts} onDismiss={app.dismissToast} />
    </div>
  );
}

export default App;
