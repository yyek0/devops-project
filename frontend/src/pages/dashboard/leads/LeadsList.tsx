import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { CalendarDays, Inbox, Pin, Plus, Search, X } from 'lucide-react';
import DashboardEmptyState from '../DashboardEmptyState';
import { formatDate } from '../formatDate';
import LeadStatusBadge from './LeadStatusBadge';
import {
  isLeadStatus, leadSortLabels, leadTime, sourceLabel, stages, statusLabels,
  type Lead, type LeadListQuery, type LeadSort,
} from './leadModel';

type Filters = Omit<LeadListQuery, 'text' | 'offset'>;

interface LeadsListProps {
  leads: Lead[];
  canManage: boolean;
  canLoadMore: boolean;
  filters: Filters;
  search: string;
  scrollKey: string;
  hasLeadFilter: boolean;
  loading: boolean;
  error: string | null;
  total: number | null;
  sources: string[];
  createdId: number | null;
  newLeadForm: ReactNode;
  selectedLeadId: number | null;
  onSearch: (text: string) => void;
  onFilters: (changes: Partial<Filters>) => void;
  onReset: () => void;
  onSelectLead: (id: number) => void;
  onShowNewLead: () => void;
  onLoadMore: () => void;
  onRetry: () => void;
}

export default function LeadsList({
  leads, canManage, canLoadMore, filters, search, scrollKey, hasLeadFilter, loading, error, total, sources, createdId,
  newLeadForm, selectedLeadId, onSearch, onFilters, onReset, onSelectLead, onShowNewLead, onLoadMore, onRetry,
}: LeadsListProps) {
  const scroller = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 0;
  }, [scrollKey]);

  return (
    <section className="leads-pane leads-list-pane" aria-labelledby="dashboard-leads-heading">
      <div className="leads-pane-head">
        <div className="leads-heading-row">
          <div className="leads-heading">
            <h2 id="dashboard-leads-heading" tabIndex={-1}>{canManage ? 'Заявки' : 'Завершённые заявки'}</h2>
            {total !== null && <span className="leads-count" role="status" aria-label={`Найдено заявок: ${total}`}>{total}</span>}
          </div>
          {canManage && !newLeadForm && (
            <button type="button" className="dashboard-button dashboard-button-primary leads-compact-button" onClick={onShowNewLead}>
              <Plus aria-hidden="true" size={16} /> Новая заявка
            </button>
          )}
        </div>
        <label className="dashboard-search-field leads-search">
          <Search aria-hidden="true" size={16} strokeWidth={1.7} />
          <input className="dashboard-search" type="search" placeholder="Имя, телефон или № заявки"
            aria-label="Поиск по заявкам" maxLength={100} value={search} onChange={(event) => onSearch(event.currentTarget.value)} />
        </label>
        <div className="leads-filters" aria-label="Фильтры и сортировка">
          {canManage && (
            <select aria-label="Статус заявки" value={filters.status}
              onChange={(event) => onFilters({ status: isLeadStatus(event.target.value) ? event.target.value : '' })}>
              <option value="">Все статусы</option>
              {stages.map((status) => <option value={status} key={status}>{statusLabels[status]}</option>)}
            </select>
          )}
          <select aria-label="Источник заявки" value={filters.source} onChange={(event) => onFilters({ source: event.target.value })}>
            <option value="">Все источники</option>
            {sources.map((source) => <option value={source} key={source}>{sourceLabel(source)}</option>)}
          </select>
          <details className="leads-date-filter">
            <summary><CalendarDays size={14} aria-hidden="true" />{filters.dateFrom || filters.dateTo ? 'Даты выбраны' : 'Период'}</summary>
            <div className="leads-date-popover">
              <label>С<input type="date" aria-label="Дата начала" value={filters.dateFrom} max={filters.dateTo || undefined}
                onInput={(event) => onFilters({ dateFrom: event.currentTarget.value })} /></label>
              <label>По<input type="date" aria-label="Дата окончания" value={filters.dateTo} min={filters.dateFrom || undefined}
                onInput={(event) => onFilters({ dateTo: event.currentTarget.value })} /></label>
              {Boolean(filters.dateFrom || filters.dateTo) && (
                <button type="button" className="dashboard-button leads-compact-button"
                  onClick={() => onFilters({ dateFrom: '', dateTo: '' })}>Очистить даты</button>
              )}
            </div>
          </details>
          <select aria-label="Сортировка заявок" value={filters.sort}
            onChange={(event) => onFilters({ sort: event.target.value as LeadSort })}>
            {Object.entries(leadSortLabels).map(([sort, label]) => <option value={sort} key={sort}>{label}</option>)}
          </select>
          {(hasLeadFilter || search || filters.sort !== 'newest') && (
            <button className="leads-icon-button" type="button" aria-label="Сбросить фильтры" title="Сбросить фильтры" onClick={onReset}>
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
      <div className="leads-pane-scroll" ref={scroller} aria-busy={loading}>
        {newLeadForm}
        {createdId !== null && <p className="leads-feedback" role="status">Заявка №{createdId} создана.</p>}
        {loading && leads.length === 0 && <p className="leads-feedback" role="status">Загружаем заявки…</p>}
        {!loading && !error && leads.length === 0 && (
          <DashboardEmptyState icon={Inbox} title={hasLeadFilter ? 'Заявки не найдены' : 'Пока нет заявок'}
            description={hasLeadFilter ? 'Измените поисковый запрос или фильтр' : 'Здесь будут отображаться ваши клиенты'} />
        )}
        {leads.length > 0 && (
          <ul className="leads-rows">
            {leads.map((lead) => (
              <li key={lead.id}>
                <button type="button" className="leads-row" data-lead-id={lead.id} data-selected={selectedLeadId === lead.id}
                  aria-current={selectedLeadId === lead.id ? 'true' : undefined}
                  aria-controls={selectedLeadId === lead.id ? 'lead-detail-pane' : undefined} onClick={() => onSelectLead(lead.id)}>
                  <span className="leads-row-client">
                    <span className="leads-row-name">{lead.name}</span>
                    <span className="leads-row-meta">
                      <span>#{lead.id}</span><span>{lead.phone}</span>
                      {lead.pinned && <span className="leads-pin" title="Закреплена"><Pin size={12} aria-hidden="true" /> <span>Закреплена</span></span>}
                    </span>
                  </span>
                  <span className="leads-row-project"><span>{lead.project || '—'}</span><span>{sourceLabel(lead.source)}</span></span>
                  <span className="leads-row-status"><LeadStatusBadge status={lead.status} variant="dot" /></span>
                  <time className="leads-row-date" dateTime={lead.created_at || lead.time}>{formatDate(leadTime(lead))}</time>
                </button>
              </li>
            ))}
          </ul>
        )}
        {canLoadMore && !error && (
          <div className="leads-list-footer">
            <button type="button" className="dashboard-button leads-compact-button" disabled={loading} onClick={onLoadMore}>
              {loading ? 'Загружаем…' : 'Показать ещё'}
            </button>
            {total !== null && <span>Показано {leads.length} из {total}</span>}
          </div>
        )}
        {!loading && error && (
          <div className="leads-list-footer">
            <p className="dashboard-error" role="alert">{error}</p>
            <button type="button" className="dashboard-button leads-compact-button" onClick={onRetry}>Повторить</button>
          </div>
        )}
      </div>
    </section>
  );
}
