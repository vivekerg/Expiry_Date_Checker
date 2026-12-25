import { Plus, ShoppingBasket, Sparkles } from 'lucide-react';

interface EmptyStateProps {
  hasAnyProducts: boolean;
  onAddProduct: () => void;
  onLoadSamples: () => void;
  onResetFilters: () => void;
}

export function EmptyState({
  hasAnyProducts,
  onAddProduct,
  onLoadSamples,
  onResetFilters,
}: EmptyStateProps) {
  if (hasAnyProducts) {
    return (
      <div className="empty-state">
        <div className="empty-icon-circle" aria-hidden="true">
          <ShoppingBasket size={28} />
        </div>
        <h2 className="empty-title">No matching products</h2>
        <p className="empty-desc">
          Try clearing your search or switching status, category, or storage filters.
        </p>
        <div className="empty-actions">
          <button type="button" className="btn btn-secondary" onClick={onResetFilters}>
            Reset Filters
          </button>
          <button type="button" className="btn btn-primary" onClick={onAddProduct}>
            <Plus size={16} />
            Add Product
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="empty-state">
      <div className="empty-icon-circle" aria-hidden="true">
        <ShoppingBasket size={28} />
      </div>
      <h2 className="empty-title">Start tracking market freshness</h2>
      <p className="empty-desc">
        Log groceries, dairy, medicines, cosmetics, or pantry staples and get proactive alerts
        7, 3, and 1 day before they expire.
      </p>
      <div className="empty-actions">
        <button
          id="load-sample-items-btn"
          type="button"
          className="btn btn-soft"
          onClick={onLoadSamples}
        >
          <Sparkles size={16} />
          Load Sample Market Items
        </button>
        <button
          id="empty-add-product-btn"
          type="button"
          className="btn btn-primary"
          onClick={onAddProduct}
        >
          <Plus size={16} />
          Add First Product
        </button>
      </div>
    </div>
  );
}
