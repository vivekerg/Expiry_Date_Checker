import { AlertCircle, Clock, PackageCheck, TriangleAlert } from 'lucide-react';
import type { KpiSummary, StatusTab } from '../types/product';

interface KpiStripProps {
  kpi: KpiSummary;
  activeTab: StatusTab;
  onSelectTab: (tab: StatusTab) => void;
}

export function KpiStrip({ kpi, activeTab, onSelectTab }: KpiStripProps) {
  return (
    <section className="kpi-strip" aria-label="Inventory summary metrics">
      <button
        id="kpi-expiring-soon"
        type="button"
        className={`kpi-card kpi-soon ${activeTab === 'expiring' ? 'is-selected' : ''}`}
        onClick={() => onSelectTab('expiring')}
      >
        <div className="kpi-top">
          <span className="kpi-label">Expiring Soon</span>
          <span className="kpi-icon-wrap" aria-hidden="true">
            <Clock size={15} />
          </span>
        </div>
        <span className="kpi-value tabular">{kpi.expiringSoon}</span>
        <span className="kpi-caption">Within 7 days</span>
      </button>

      <button
        id="kpi-critical"
        type="button"
        className={`kpi-card kpi-critical`}
        onClick={() => onSelectTab('expiring')}
      >
        <div className="kpi-top">
          <span className="kpi-label">Critical</span>
          <span className="kpi-icon-wrap" aria-hidden="true">
            <TriangleAlert size={15} />
          </span>
        </div>
        <span className="kpi-value tabular">{kpi.critical}</span>
        <span className="kpi-caption">Today or tomorrow (≤ 1d)</span>
      </button>

      <button
        id="kpi-expired"
        type="button"
        className={`kpi-card kpi-expired ${activeTab === 'expired' ? 'is-selected' : ''}`}
        onClick={() => onSelectTab('expired')}
      >
        <div className="kpi-top">
          <span className="kpi-label">Expired</span>
          <span className="kpi-icon-wrap" aria-hidden="true">
            <AlertCircle size={15} />
          </span>
        </div>
        <span className="kpi-value tabular">{kpi.expired}</span>
        <span className="kpi-caption">Past expiry date</span>
      </button>

      <button
        id="kpi-total-active"
        type="button"
        className={`kpi-card kpi-active ${activeTab === 'all' ? 'is-selected' : ''}`}
        onClick={() => onSelectTab('all')}
      >
        <div className="kpi-top">
          <span className="kpi-label">Total Active</span>
          <span className="kpi-icon-wrap" aria-hidden="true">
            <PackageCheck size={15} />
          </span>
        </div>
        <span className="kpi-value tabular">{kpi.totalActive}</span>
        <span className="kpi-caption">
          {kpi.archived > 0 ? `${kpi.archived} archived` : 'Being monitored'}
        </span>
      </button>
    </section>
  );
}
