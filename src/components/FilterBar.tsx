import {
  PRODUCT_CATEGORIES,
  STORAGE_LOCATIONS,
  type KpiSummary,
  type SortOption,
  type StatusTab,
} from '../types/product';

interface FilterBarProps {
  tab: StatusTab;
  onTabChange: (tab: StatusTab) => void;
  categoryFilter: string;
  onCategoryChange: (cat: string) => void;
  storageFilter: string;
  onStorageChange: (loc: string) => void;
  sortBy: SortOption;
  onSortChange: (sort: SortOption) => void;
  kpi: KpiSummary;
}

export function FilterBar({
  tab,
  onTabChange,
  categoryFilter,
  onCategoryChange,
  storageFilter,
  onStorageChange,
  sortBy,
  onSortChange,
  kpi,
}: FilterBarProps) {
  const freshCount = Math.max(0, kpi.totalActive - kpi.expiringSoon - kpi.expired);

  const tabs: Array<{ id: StatusTab; label: string; count: number }> = [
    { id: 'all', label: 'All', count: kpi.totalActive },
    { id: 'expiring', label: 'Expiring Soon', count: kpi.expiringSoon },
    { id: 'fresh', label: 'Fresh', count: freshCount },
    { id: 'expired', label: 'Expired', count: kpi.expired },
    { id: 'archived', label: 'Consumed', count: kpi.archived },
  ];

  return (
    <div className="filter-bar">
      <nav className="tab-strip" aria-label="Inventory status filter">
        {tabs.map((item) => (
          <button
            key={item.id}
            id={`tab-${item.id}`}
            type="button"
            className={`tab-btn ${tab === item.id ? 'active' : ''}`}
            onClick={() => onTabChange(item.id)}
            aria-pressed={tab === item.id}
          >
            <span>{item.label}</span>
            <span className="tab-count tabular">{item.count}</span>
          </button>
        ))}
      </nav>

      <div className="filter-selects">
        <select
          id="filter-category-select"
          className="filter-select"
          value={categoryFilter}
          onChange={(e) => onCategoryChange(e.target.value)}
          aria-label="Filter by category"
        >
          <option value="All">All categories</option>
          {PRODUCT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          id="filter-storage-select"
          className="filter-select"
          value={storageFilter}
          onChange={(e) => onStorageChange(e.target.value)}
          aria-label="Filter by storage location"
        >
          <option value="All">All locations</option>
          {STORAGE_LOCATIONS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <select
          id="sort-select"
          className="filter-select"
          value={sortBy}
          onChange={(e) => onSortChange(e.target.value as SortOption)}
          aria-label="Sort products"
        >
          <option value="urgency">Sort: Soonest</option>
          <option value="name">Sort: Name</option>
          <option value="recent">Sort: Recent</option>
        </select>
      </div>
    </div>
  );
}
