import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Activity, ArrowLeft, CalendarCheck, CalendarDays, CircleCheck, List, X } from 'lucide-react';
import { DashboardRequestError } from '../../../api/dashboard';
import { dayFormat } from '../formatDate';
import LeadDetails from './LeadDetails';
import LeadsList from './LeadsList';
import NewLeadForm from './NewLeadForm';
import UpcomingTasks from './UpcomingTasks';
import { getLead, getLeadOverview, getLeads } from './leadApi';
import { stages, statusLabels, type DashboardSummary, type Lead, type LeadListQuery, type LeadPage } from './leadModel';
import './LeadsWorkspace.css';

type PageState = {
  query: LeadListQuery;
  data: LeadPage;
  error: string | null;
};

const pageSize = 20;
const initialQuery: LeadListQuery = { text: '', status: '', source: '', dateFrom: '', dateTo: '', sort: 'newest', offset: 0 };
const selectionEvent = 'dashboard:lead-selection';

function subscribeToSelection(onChange: () => void) {
  window.addEventListener('popstate', onChange);
  window.addEventListener(selectionEvent, onChange);
  return () => {
    window.removeEventListener('popstate', onChange);
    window.removeEventListener(selectionEvent, onChange);
  };
}

function getSelectedLeadId() {
  const value = new URLSearchParams(window.location.search).get('lead');
  if (!value || !/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return id <= 2_147_483_647 ? id : null;
}

function selectLead(id: number | null, replace = false) {
  if (getSelectedLeadId() === id) return;
  const url = new URL(window.location.href);
  if (id === null) url.searchParams.delete('lead');
  else url.searchParams.set('lead', String(id));
  if (replace) window.history.replaceState(window.history.state, '', url);
  else window.history.pushState(window.history.state, '', url);
  window.dispatchEvent(new Event(selectionEvent));
}

function listKey({ text, status, source, dateFrom, dateTo, sort }: LeadListQuery) {
  return JSON.stringify([text, status, source, dateFrom, dateTo, sort]);
}

export default function LeadsWorkspace({ token, canManage, canDelete }: { token: string; canManage: boolean; canDelete: boolean }) {
  const [page, setPage] = useState<PageState | null>(null);
  const [query, setQuery] = useState(initialQuery);
  const [summary, setSummary] = useState<DashboardSummary | null>();
  const [summaryRevision, setSummaryRevision] = useState(0);
  const [search, setSearch] = useState('');
  const [showNewLead, setShowNewLead] = useState(false);
  const [createdId, setCreatedId] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now);
  const [detailRevision, setDetailRevision] = useState(0);
  const [detail, setDetail] = useState<{ id: number; revision: number; lead: Lead | null; error: string | null } | null>(null);
  const selectedLeadId = useSyncExternalStore(subscribeToSelection, getSelectedLeadId);
  const lastSelected = useRef<number | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const currentKey = listKey(query);
  const today = dayFormat.format(now);
  const dateRangeInvalid = Boolean(query.dateFrom && query.dateTo && query.dateFrom > query.dateTo);

  useLayoutEffect(() => {
    if (selectedLeadId !== null) {
      lastSelected.current = selectedLeadId;
      if (window.matchMedia('(width < 960px)').matches) closeButton.current?.focus({ preventScroll: true });
    } else if (lastSelected.current !== null) {
      const row = document.querySelector<HTMLElement>(`.leads-row[data-lead-id="${lastSelected.current}"]`);
      (row ?? document.getElementById('dashboard-leads-heading'))?.focus({ preventScroll: true });
      lastSelected.current = null;
    }
  }, [selectedLeadId]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const text = search.trim();
    const timer = window.setTimeout(() => {
      setQuery((current) => current.text === text ? current : { ...current, text, offset: 0 });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void getLeadOverview(token, signal)
      .then((data) => { if (!signal.aborted) setSummary(data); })
      .catch(() => { if (!signal.aborted) setSummary(null); });
    return () => controller.abort();
  }, [today, summaryRevision, token]);

  useEffect(() => {
    if (dateRangeInvalid) return;
    const controller = new AbortController();
    const { signal } = controller;
    void getLeads(token, query, pageSize, signal)
      .then((received) => {
        if (signal.aborted) return;
        setPage((previous) => {
          const existing = query.offset > 0 && previous && listKey(previous.query) === listKey(query)
            ? previous.data.items ?? [] : [];
          const items = new Map(existing.map((lead) => [lead.id, lead]));
          for (const lead of received.items ?? []) items.set(lead.id, lead);
          return { query, data: { ...received, items: [...items.values()] }, error: null };
        });
      })
      .catch((failure: unknown) => {
        if (signal.aborted) return;
        const error = failure instanceof Error ? failure.message : 'Не удалось загрузить заявки.';
        setPage((previous) => ({
          query,
          data: previous && listKey(previous.query) === listKey(query)
            ? previous.data : { items: [], total: 0, sources: previous?.data.sources ?? [] },
          error,
        }));
      });
    return () => controller.abort();
  }, [dateRangeInvalid, query, token]);

  useEffect(() => {
    if (selectedLeadId === null) return;
    const controller = new AbortController();
    const { signal } = controller;
    void getLead(token, selectedLeadId, signal)
      .then((lead) => {
        if (!signal.aborted) setDetail({ id: selectedLeadId, revision: detailRevision, lead, error: null });
      })
      .catch((failure: unknown) => {
        if (signal.aborted) return;
        const error = failure instanceof DashboardRequestError && failure.status === 404
          ? 'Заявка не найдена или больше недоступна.'
          : 'Не удалось загрузить заявку.';
        setDetail({ id: selectedLeadId, revision: detailRevision, lead: null, error });
      });
    return () => controller.abort();
  }, [selectedLeadId, detailRevision, token]);

  function updateFilters(changes: Partial<Omit<LeadListQuery, 'text' | 'offset'>>) {
    setQuery((current) => ({ ...current, ...changes, text: search.trim(), offset: 0 }));
  }

  function refreshSummary() {
    setSummaryRevision((revision) => revision + 1);
  }

  function refreshLeads() {
    setQuery((current) => ({ ...current, offset: 0 }));
    refreshSummary();
  }

  function updateLead(updated: Lead) {
    setDetail((current) => current?.id === updated.id ? { ...current, lead: updated } : current);
    setPage((current) => current && {
      ...current, data: { ...current.data, items: current.data.items?.map((row) => row.id === updated.id ? updated : row) ?? [] },
    });
    refreshLeads();
  }

  function removeLead(id: number) {
    if (getSelectedLeadId() === id) selectLead(null, true);
    setPage((current) => current && {
      ...current, data: { ...current.data, items: current.data.items?.filter((row) => row.id !== id) ?? [] },
    });
    setCreatedId((current) => current === id ? null : current);
    refreshLeads();
  }

  function handleCreated(lead: Lead) {
    setCreatedId(lead.id);
    setShowNewLead(false);
    setSearch('');
    setQuery({ ...initialQuery });
    refreshSummary();
    selectLead(lead.id);
  }

  const currentPage = page && listKey(page.query) === currentKey ? page : null;
  const currentDetail = detail?.id === selectedLeadId && detail.revision === detailRevision ? detail : null;
  const leads = currentPage?.data.items ?? [];
  const count = currentPage && !currentPage.error ? currentPage.data.total : null;
  const counts = { new: 0, contacted: 0, estimate: 0, contract: 0, building: 0, done: 0, ...summary?.statuses };
  const metrics = summary && [
    { label: 'Всего заявок', value: summary.total, icon: List },
    { label: 'Новых сегодня', value: summary.today, icon: CalendarDays },
    { label: 'В работе', value: counts.contacted + counts.estimate + counts.contract + counts.building, icon: Activity },
    { label: 'Завершено', value: counts.done, icon: CircleCheck },
  ];
  const maximum = Math.max(1, ...Object.values(counts));

  return (
    <div className="leads-workspace" data-detail-open={selectedLeadId !== null}>
      <div className="leads-overview">
        <div className="leads-overview-top">
          {metrics && (
            <dl className="leads-metrics" aria-label="Сводка по заявкам">
              {metrics.map(({ label, value, icon: Icon }) => (
                <div key={label}>
                  <Icon aria-hidden="true" size={16} strokeWidth={1.6} />
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          )}
          {summary === undefined && <p className="leads-feedback" role="status">Загружаем сводку…</p>}
          {summary === null && <p className="leads-feedback dashboard-error" role="alert">Не удалось загрузить сводку.</p>}
          {canManage && (
            <details className="leads-upcoming">
              <summary className="dashboard-button leads-compact-button"><CalendarCheck size={16} aria-hidden="true" /> Ближайшие задачи</summary>
              <UpcomingTasks tasks={summary === null ? null : summary?.upcoming ?? (summary ? [] : undefined)} now={now} />
            </details>
          )}
        </div>
        {canManage && (
          <section className="leads-funnel" aria-label="Воронка заявок">
            {stages.map((status) => (
              <button type="button" className="leads-stage" key={status} data-status={status} aria-pressed={query.status === status}
                onClick={() => updateFilters({ status: query.status === status ? '' : status })}>
                <span className="leads-stage-label"><span className="lead-status-dot" />{statusLabels[status]}<strong>{counts[status]}</strong></span>
                <span className="leads-stage-track" aria-hidden="true"><span style={{ width: (counts[status] / maximum * 100) + '%' }} /></span>
              </button>
            ))}
          </section>
        )}
      </div>

      <div className="leads-panes" data-split={selectedLeadId !== null}>
        <LeadsList
          leads={leads} canManage={canManage} canLoadMore={count !== null && query.offset + pageSize < count}
          filters={query} search={search} scrollKey={currentKey} total={count} sources={page?.data.sources ?? []}
          hasLeadFilter={Boolean(query.text || query.status || query.source || query.dateFrom || query.dateTo)}
          loading={!dateRangeInvalid && currentPage?.query !== query}
          error={dateRangeInvalid ? 'Дата начала должна быть раньше даты окончания.' : currentPage?.error ?? null}
          createdId={createdId} newLeadForm={showNewLead && <NewLeadForm token={token} onCancel={() => setShowNewLead(false)} onCreated={handleCreated} />}
          selectedLeadId={selectedLeadId} onSearch={setSearch} onFilters={updateFilters}
          onReset={() => { setSearch(''); setQuery({ ...initialQuery }); }}
          onSelectLead={selectLead}
          onShowNewLead={() => { setCreatedId(null); setShowNewLead(true); }}
          onLoadMore={() => setQuery((current) => ({ ...current, offset: current.offset + pageSize }))}
          onRetry={() => setQuery((current) => ({ ...current }))}
        />
        {selectedLeadId !== null && (
          <section key={selectedLeadId} id="lead-detail-pane" className="leads-pane lead-detail-pane" aria-label={`Заявка №${selectedLeadId}`}>
            <button type="button" className="leads-icon-button lead-detail-close" aria-label="К списку заявок" title="Закрыть заявку"
              ref={closeButton} onClick={() => selectLead(null)}>
              <X className="lead-close-desktop" size={17} aria-hidden="true" />
              <ArrowLeft className="lead-close-mobile" size={18} aria-hidden="true" />
              <span className="lead-close-mobile">К списку</span>
            </button>
            {currentDetail?.lead ? (
              <LeadDetails lead={currentDetail.lead} token={token} canManage={canManage} canDelete={canDelete}
                onUpdated={updateLead} onDeleted={removeLead} onTasksChanged={refreshSummary} />
            ) : (
              <>
                <div className="leads-detail-bar">Заявка №{selectedLeadId}</div>
                <div className="leads-pane-scroll">
                  {currentDetail?.error ? (
                    <div className="leads-list-footer">
                      <p className="dashboard-error" role="alert">{currentDetail.error}</p>
                      <button type="button" className="dashboard-button leads-compact-button"
                        onClick={() => setDetailRevision((revision) => revision + 1)}>Повторить</button>
                    </div>
                  ) : <p className="leads-feedback" role="status">Загружаем заявку…</p>}
                </div>
              </>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
