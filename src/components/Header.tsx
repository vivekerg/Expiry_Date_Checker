import { Bell, Plus, Search, Settings, X } from 'lucide-react';

interface HeaderProps {
  activeView: 'inventory' | 'settings';
  onChangeView: (view: 'inventory' | 'settings') => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  unreadCount: number;
  onOpenNotifications: () => void;
  onOpenAdd: () => void;
}

export function Header({
  activeView,
  onChangeView,
  searchQuery,
  onSearchChange,
  unreadCount,
  onOpenNotifications,
  onOpenAdd,
}: HeaderProps) {
  return (
    <header className="top-header">
      <div className="header-inner">
        <button
          id="brand-home-btn"
          type="button"
          className="brand-mark"
          onClick={() => onChangeView('inventory')}
          aria-label="Go to Expiry Date Checker inventory"
        >
          <img src="/icon.svg" alt="" className="brand-icon" />
          <div>
            <div className="brand-title">Expiry Date Checker</div>
            <div className="brand-subtitle">Market freshness tracker</div>
          </div>
        </button>

        {activeView === 'inventory' && (
          <div className="header-search">
            <Search size={16} className="header-search-icon" aria-hidden="true" />
            <input
              id="desktop-search-input"
              type="search"
              className="input"
              placeholder="Search products, brand, location, barcode…"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              aria-label="Search products"
            />
            {searchQuery && (
              <button
                type="button"
                className="search-clear-btn"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>
        )}

        <div className="header-actions">
          <button
            id="notifications-bell-btn"
            type="button"
            className="icon-btn"
            onClick={onOpenNotifications}
            aria-label={`Notifications (${unreadCount} unread)`}
            title="Notification Center"
          >
            <Bell size={18} />
            {unreadCount > 0 && (
              <span className="notif-badge tabular" aria-hidden="true">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          <button
            id="settings-nav-btn"
            type="button"
            className={`icon-btn ${activeView === 'settings' ? 'active' : ''}`}
            onClick={() => onChangeView(activeView === 'settings' ? 'inventory' : 'settings')}
            aria-label="Settings"
            title="Settings & Backup"
          >
            <Settings size={18} />
          </button>

          <button
            id="header-add-product-btn"
            type="button"
            className="btn btn-primary header-add-btn"
            onClick={onOpenAdd}
          >
            <Plus size={16} strokeWidth={2.5} />
            Add Product
          </button>
        </div>
      </div>
    </header>
  );
}
