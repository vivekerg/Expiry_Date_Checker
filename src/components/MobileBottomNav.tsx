import { Bell, LayoutGrid, PlusCircle, Settings } from 'lucide-react';

interface MobileBottomNavProps {
  activeView: 'inventory' | 'settings';
  unreadCount: number;
  onSelectInventory: () => void;
  onOpenAlerts: () => void;
  onOpenAdd: () => void;
  onSelectSettings: () => void;
}

export function MobileBottomNav({
  activeView,
  unreadCount,
  onSelectInventory,
  onOpenAlerts,
  onOpenAdd,
  onSelectSettings,
}: MobileBottomNavProps) {
  return (
    <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
      <button
        type="button"
        className={`mobile-nav-btn ${activeView === 'inventory' ? 'active' : ''}`}
        onClick={onSelectInventory}
      >
        <LayoutGrid size={20} />
        <span>Inventory</span>
      </button>

      <button type="button" className="mobile-nav-btn" onClick={onOpenAlerts}>
        <Bell size={20} />
        {unreadCount > 0 && (
          <span className="mobile-nav-badge tabular">{unreadCount > 9 ? '9+' : unreadCount}</span>
        )}
        <span>Alerts</span>
      </button>

      <button type="button" className="mobile-nav-btn is-add" onClick={onOpenAdd}>
        <PlusCircle size={22} />
        <span>Add</span>
      </button>

      <button
        type="button"
        className={`mobile-nav-btn ${activeView === 'settings' ? 'active' : ''}`}
        onClick={onSelectSettings}
      >
        <Settings size={20} />
        <span>Settings</span>
      </button>
    </nav>
  );
}
