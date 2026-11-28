import { useEffect, useRef, useState, type FormEvent } from 'react';
import './Dashboard.css';

const statusLabels = {
  new: 'Новая',
  contacted: 'Связались',
  estimate: 'Расчёт',
  contract: 'Договор',
  building: 'Строим',
  done: 'Готово',
} as const;

type LeadStatus = keyof typeof statusLabels;

const stages = Object.keys(statusLabels) as LeadStatus[];

const transitions: Record<LeadStatus, readonly LeadStatus[]> = {
  new: ['contacted'],
  contacted: ['estimate', 'new'],
  estimate: ['contract', 'contacted'],
  contract: ['building', 'estimate'],
  building: ['done', 'contract'],
  done: ['building'],
};

const roleLabels: Record<string, string> = {
  admin: 'Администратор',
  manager: 'Менеджер',
  accountant: 'Бухгалтер',
  referral: 'Партнёр',
};

const dayFormat = new Intl.DateTimeFormat('ru-RU', {
  timeZone: 'Asia/Yekaterinburg',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

const deadlineFormat = new Intl.DateTimeFormat('ru-RU', {
  timeZone: 'Asia/Yekaterinburg',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

interface DashboardUser {
  name: string;
  role: string;
}

interface Lead {
  id: number;
  name: string;
  phone: string;
  project?: string;
  source?: string;
  status: string;
  pinned: boolean;
  created_at?: string;
  time?: string;
}

interface LeadTask {
  id: number;
  text: string;
  due_at: string | null;
  done: boolean;
}

type TasksByLead = Record<number, LeadTask[] | null | undefined>;

type LeadDraft = { name: string; phone: string; project: string };
type LeadPatch = Partial<LeadDraft & { status: LeadStatus; pinned: boolean }>;

interface LeadComment {
  id: number;
  author: string;
  text: string;
  created_at: string;
}

interface LeadEvent {
  id: number;
  actor_name: string;
  action: string;
  old_value: string | null;
  new_value: string | null;
  created_at: string;
}

const eventLabels: Record<string, string> = {
  name_changed: 'Изменено имя',
  phone_changed: 'Изменён телефон',
  project_changed: 'Изменён проект',
  status_changed: 'Изменён статус',
  pinned_changed: 'Изменено закрепление',
  comment_added: 'Добавлен комментарий',
  task_deleted: 'Удалена задача',
};

function isLeadStatus(status: string): status is LeadStatus {
  return Object.hasOwn(statusLabels, status);
}

function leadTime(lead: Lead) {
  return Date.parse(lead.created_at || lead.time || '');
}

function formatDate(timestamp: number, formatter = dayFormat) {
  return Number.isFinite(timestamp) ? formatter.format(timestamp) : '—';
}

function leaveDashboard() {
  window.localStorage.removeItem('token');
  window.location.replace('/login');
}

async function requestDashboard<T>(path: string, token: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Authorization', 'Bearer ' + token);
  const response = await fetch(path, { ...options, headers });

  if (response.status === 401 && !options.signal?.aborted && window.localStorage.getItem('token') === token) {
    leaveDashboard();
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { message?: unknown } | null;
    throw new Error(typeof body?.message === 'string' ? body.message : 'Не удалось выполнить запрос.');
  }
  return response.json();
}

function StatusBadge({ status }: { status: string }) {
  return isLeadStatus(status)
    ? <span className="dashboard-badge" data-status={status}>{statusLabels[status]}</span>
    : <span className="dashboard-badge" data-status="new">Неизвестен</span>;
}

function eventValue(action: string, value: string | null) {
  if (!value) return '—';
  if (action === 'status_changed' && isLeadStatus(value)) return statusLabels[value];
  if (action === 'pinned_changed') return value === 'true' ? 'Закреплена' : 'Не закреплена';
  return value;
}

function LeadDetails({ lead, token, canManage, canDelete, tasks, onUpdated, onDeleted }: {
  lead: Lead;
  token: string;
  canManage: boolean;
  canDelete: boolean;
  tasks: LeadTask[] | null | undefined;
  onUpdated: (lead: Lead) => void;
  onDeleted: (id: number) => void;
}) {
  const [draft, setDraft] = useState<LeadDraft | null>(null);
  const [comments, setComments] = useState<LeadComment[] | null>();
  const [commentText, setCommentText] = useState('');
  const [commentError, setCommentError] = useState('');
  const [commentsVersion, setCommentsVersion] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState<LeadEvent[] | null>();
  const [activityVersion, setActivityVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const confirmDelete = useRef<HTMLDialogElement>(null);
  const leadId = lead.id;
  const available = isLeadStatus(lead.status) ? transitions[lead.status] : [];

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void requestDashboard<LeadComment[]>('/api/leads/comments?lead_id=' + leadId, token, { signal })
      .then((items) => { if (!signal.aborted) setComments(items); })
      .catch(() => { if (!signal.aborted) setComments(null); });
    return () => controller.abort();
  }, [leadId, token, commentsVersion]);

  useEffect(() => {
    if (!historyOpen) return;
    const controller = new AbortController();
    const { signal } = controller;
    void requestDashboard<LeadEvent[]>('/api/leads/events?lead_id=' + leadId, token, { signal })
      .then((items) => { if (!signal.aborted) setHistory(items); })
      .catch(() => { if (!signal.aborted) setHistory(null); });
    return () => controller.abort();
  }, [leadId, token, historyOpen, activityVersion]);

  async function mutate(action: () => Promise<void>, showError = setError) {
    if (busy) return;
    setBusy(true);
    showError('');
    try {
      await action();
    } catch (failure) {
      showError(failure instanceof Error ? failure.message : 'Не удалось выполнить запрос.');
    } finally {
      setBusy(false);
    }
  }

  async function applyPatch(patch: LeadPatch) {
    const response = await requestDashboard<{ data: Lead }>('/api/leads?id=' + leadId, token, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    onUpdated(response.data);
    setActivityVersion((version) => version + 1);
  }

  function startEdit() {
    setError('');
    setDraft({ name: lead.name, phone: lead.phone, project: lead.project ?? '' });
  }

  function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;
    const patch: LeadPatch = {};
    for (const field of ['name', 'phone', 'project'] as const) {
      if (draft[field] !== (lead[field] ?? '')) patch[field] = draft[field];
    }
    void mutate(async () => {
      if (Object.keys(patch).length > 0) await applyPatch(patch);
      setDraft(null);
    });
  }

  function addComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = commentText.trim();
    if (!text) return;
    void mutate(async () => {
      await requestDashboard('/api/leads/comments?lead_id=' + leadId, token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      setCommentText('');
      setCommentsVersion((version) => version + 1);
      setActivityVersion((version) => version + 1);
    }, setCommentError);
  }

  function deleteLead() {
    void mutate(async () => {
      await requestDashboard('/api/leads?id=' + leadId, token, { method: 'DELETE' });
      confirmDelete.current?.close();
      onDeleted(leadId);
    }, setDeleteError);
  }

  return (
    <div className="dashboard-lead-details" id={'dashboard-lead-' + lead.id}>
      <dl className="dashboard-fields">
        <div><dt>Заявка</dt><dd>#{lead.id}</dd></div>
        {!draft && <div><dt>Имя</dt><dd>{lead.name}</dd></div>}
        {!draft && <div><dt>Телефон</dt><dd><a href={'tel:' + lead.phone}>{lead.phone}</a></dd></div>}
        <div><dt>Дата</dt><dd>{formatDate(leadTime(lead), deadlineFormat)}</dd></div>
        {!draft && lead.project && <div><dt>Проект</dt><dd>{lead.project}</dd></div>}
        {lead.source && <div><dt>Источник</dt><dd>{lead.source === 'site' ? 'Сайт' : lead.source}</dd></div>}
        <div><dt>Статус</dt><dd><StatusBadge status={lead.status} /></dd></div>
      </dl>

      {draft && (
        <form className="dashboard-card-form" onSubmit={saveEdit}>
          <label>Имя<input required value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} disabled={busy} /></label>
          <label>Телефон<input required type="tel" value={draft.phone} onChange={(event) => setDraft({ ...draft, phone: event.target.value })} disabled={busy} /></label>
          <label>Проект<input value={draft.project} onChange={(event) => setDraft({ ...draft, project: event.target.value })} disabled={busy} /></label>
          <div className="dashboard-card-actions">
            <button className="dashboard-button" type="submit" disabled={busy}>Сохранить</button>
            <button className="dashboard-button" type="button" disabled={busy} onClick={() => { setDraft(null); setError(''); }}>Отмена</button>
          </div>
        </form>
      )}
      {canManage && !draft && (
        <div className="dashboard-card-actions">
          <button className="dashboard-button" type="button" disabled={busy} onClick={startEdit}>Редактировать</button>
          <button className="dashboard-button" type="button" disabled={busy} onClick={() => void mutate(() => applyPatch({ pinned: !lead.pinned }))}>
            {lead.pinned ? 'Открепить' : 'Закрепить'}
          </button>
          {canDelete && (
            <button className="dashboard-button dashboard-button-danger" type="button" disabled={busy} onClick={() => { setDeleteError(''); confirmDelete.current?.showModal(); }}>
              Удалить
            </button>
          )}
        </div>
      )}
      {canDelete && (
        <dialog ref={confirmDelete} className="dashboard-delete-dialog" aria-labelledby={'dashboard-delete-' + leadId} onCancel={(event) => { if (busy) event.preventDefault(); }}>
          <h3 id={'dashboard-delete-' + leadId}>Удалить заявку #{leadId}?</h3>
          <p>Заявка, её задачи, комментарии и история будут удалены.</p>
          {deleteError && <p className="dashboard-error" role="alert">{deleteError}</p>}
          <div className="dashboard-card-actions">
            <button className="dashboard-button" type="button" autoFocus disabled={busy} onClick={() => confirmDelete.current?.close()}>Отмена</button>
            <button className="dashboard-button dashboard-button-danger" type="button" disabled={busy} onClick={deleteLead}>Удалить заявку</button>
          </div>
        </dialog>
      )}
      {error && <p className="dashboard-error" role="alert">{error}</p>}

      {canManage && (
        <>
          {!draft && available.length > 0 && (
            <div className="dashboard-status-actions" aria-label="Сменить статус">
              {available.map((status) => (
                <button
                  key={status}
                  className="dashboard-button"
                  type="button"
                  aria-label={'Перевести в статус «' + statusLabels[status] + '»'}
                  disabled={busy}
                  onClick={() => void mutate(() => applyPatch({ status }))}
                >
                  {statusLabels[status]}
                </button>
              ))}
            </div>
          )}
          <h3 className="dashboard-detail-heading">Задачи по заявке</h3>
          {tasks === undefined && <p className="dashboard-help" role="status">Загружаем задачи…</p>}
          {tasks === null && <p className="dashboard-error" role="alert">Не удалось загрузить задачи.</p>}
          {tasks?.length === 0 && <p className="dashboard-help">Задач нет.</p>}
          {tasks && tasks.length > 0 && (
            <ul className="dashboard-detail-tasks">
              {tasks.map((task) => (
                <li key={task.id}>
                  <span>{task.text}</span>
                  <span className="dashboard-task-meta">
                    {task.due_at && <time dateTime={task.due_at}>{formatDate(Date.parse(task.due_at), deadlineFormat)}</time>}
                    <span>{task.done ? 'Выполнена' : 'Не выполнена'}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <h3 className="dashboard-detail-heading">Комментарии</h3>
      {comments === undefined && <p className="dashboard-help" role="status">Загружаем комментарии…</p>}
      {comments === null && <p className="dashboard-error" role="alert">Не удалось загрузить комментарии.</p>}
      {comments?.length === 0 && <p className="dashboard-help">Комментариев пока нет.</p>}
      {comments && comments.length > 0 && (
        <ul className="dashboard-activity-list">
          {comments.map((comment) => (
            <li key={comment.id}>
              <div className="dashboard-task-meta">
                <strong>{comment.author}</strong>
                <time dateTime={comment.created_at}>{formatDate(Date.parse(comment.created_at), deadlineFormat)}</time>
              </div>
              <p>{comment.text}</p>
            </li>
          ))}
        </ul>
      )}
      {canManage && (
        <form className="dashboard-card-form dashboard-comment-form" onSubmit={addComment}>
          <label>Новый комментарий<textarea rows={3} maxLength={4000} value={commentText} onChange={(event) => setCommentText(event.target.value)} disabled={busy} /></label>
          <button className="dashboard-button" type="submit" disabled={busy || !commentText.trim()}>Добавить комментарий</button>
        </form>
      )}
      {commentError && <p className="dashboard-error" role="alert">{commentError}</p>}
      <details className="dashboard-history" onToggle={(event) => setHistoryOpen(event.currentTarget.open)}>
        <summary>История изменений</summary>
        {historyOpen && (
          <>
            {history === undefined && <p className="dashboard-help" role="status">Загружаем историю…</p>}
            {history === null && <p className="dashboard-error" role="alert">Не удалось загрузить историю.</p>}
            {history?.length === 0 && <p className="dashboard-help">Изменений пока нет.</p>}
            {history && history.length > 0 && (
              <ul className="dashboard-activity-list">
                {history.map((entry) => (
                  <li key={entry.id}>
                    <div className="dashboard-task-meta">
                      <strong>{entry.actor_name}</strong>
                      <time dateTime={entry.created_at}>{formatDate(Date.parse(entry.created_at), deadlineFormat)}</time>
                    </div>
                    <p><strong>{eventLabels[entry.action] ?? entry.action}</strong></p>
                    {entry.old_value !== null && <p>Было: {eventValue(entry.action, entry.old_value)}</p>}
                    {entry.new_value !== null && <p>{entry.action === 'comment_added' ? '' : 'Стало: '}{eventValue(entry.action, entry.new_value)}</p>}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </details>
    </div>
  );
}

function UpcomingTasks({ leads, tasks, loading, now }: {
  leads: Lead[];
  tasks: TasksByLead;
  loading: boolean;
  now: number;
}) {
  const upcoming = leads.flatMap((lead) =>
    (tasks[lead.id] ?? [])
      .filter((task) => !task.done && task.due_at)
      .map((task) => ({ task, lead, deadline: Date.parse(task.due_at ?? '') })),
  ).filter(({ deadline }) => Number.isFinite(deadline))
    .sort((first, second) => first.deadline - second.deadline);

  const hasErrors = Object.values(tasks).includes(null);

  return (
    <section className="dashboard-panel" aria-labelledby="dashboard-tasks-heading">
      <div className="dashboard-panel-header">
        <h2 id="dashboard-tasks-heading">Ближайшие задачи</h2>
      </div>
      {upcoming.length > 0 && (
        <ul className="dashboard-list">
          {upcoming.map(({ task, lead, deadline }) => {
            const overdue = deadline < now;
            const urgent = deadline - now < 24 * 60 * 60 * 1000;
            return (
              <li className={urgent ? 'dashboard-upcoming dashboard-upcoming-urgent' : 'dashboard-upcoming'} key={task.id}>
                <strong className="dashboard-task-title">{task.text}</strong>
                <div className="dashboard-task-meta">
                  <span>#{lead.id} {lead.name}</span>
                  <time dateTime={task.due_at ?? ''}>{formatDate(deadline, deadlineFormat)}</time>
                  {overdue && <span className="dashboard-overdue">Просрочена</span>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {loading && <p className="dashboard-panel-message" role="status">Загружаем задачи…</p>}
      {!loading && !hasErrors && upcoming.length === 0 && (
        <p className="dashboard-panel-message">Незавершённых задач со сроком нет.</p>
      )}
      {hasErrors && <p className="dashboard-panel-message dashboard-error" role="alert">Не удалось загрузить часть задач.</p>}
    </section>
  );
}

function DashboardOverview({ token, canManage, canDelete }: { token: string; canManage: boolean; canDelete: boolean }) {
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [tasks, setTasks] = useState<TasksByLead>({});
  const [tasksLoading, setTasksLoading] = useState(canManage);
  const [loadError, setLoadError] = useState(false);
  const [filter, setFilter] = useState<LeadStatus | null>(null);
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function load() {
      const received = await requestDashboard<Lead[] | null>('/api/leads', token, { signal });
      if (signal.aborted) return;
      const list = received ?? [];
      setLeads(canManage ? list : list.filter((lead) => lead.status === 'done'));

      if (canManage) {
        for (let index = 0; index < list.length; index += 6) {
          const entries = await Promise.all(list.slice(index, index + 6).map(async (lead) => {
            try {
              const data = await requestDashboard<LeadTask[] | null>('/api/tasks?lead_id=' + lead.id, token, { signal });
              return [lead.id, data ?? []] as const;
            } catch {
              return [lead.id, null] as const;
            }
          }));
          if (signal.aborted) return;
          setTasks((previous) => ({ ...previous, ...Object.fromEntries(entries) }));
        }
        setTasksLoading(false);
      }
    }

    void load().catch(() => {
      if (!signal.aborted) setLoadError(true);
    });
    return () => controller.abort();
  }, [canManage, token]);

  function updateLead(updated: Lead) {
    setLeads((current) => current?.map((lead) => lead.id === updated.id ? updated : lead) ?? null);
  }

  function removeLead(id: number) {
    setLeads((current) => current?.filter((lead) => lead.id !== id) ?? null);
    setExpanded((current) => current === id ? null : current);
  }

  if (loadError) return <p className="dashboard-message dashboard-error" role="alert">Не удалось загрузить заявки.</p>;
  if (leads === null) return <p className="dashboard-message" role="status">Загружаем заявки…</p>;

  const counts: Record<LeadStatus, number> = { new: 0, contacted: 0, estimate: 0, contract: 0, building: 0, done: 0 };
  for (const lead of leads) {
    if (isLeadStatus(lead.status)) counts[lead.status]++;
  }
  const today = dayFormat.format(now);
  const metrics = [
    { label: 'Всего заявок', value: leads.length },
    { label: 'Новых сегодня', value: leads.filter((lead) => formatDate(leadTime(lead)) === today).length },
    { label: 'В работе', value: counts.contacted + counts.estimate + counts.contract + counts.building },
    { label: 'Завершено', value: counts.done },
  ];
  const maximum = Math.max(1, ...Object.values(counts));
  const query = search.trim().toLocaleLowerCase('ru-RU');
  const matching = leads.filter((lead) => {
    if (canManage) return filter === null || lead.status === filter;
    return !query || ('#' + lead.id + ' ' + lead.name + ' ' + lead.phone + ' ' + (lead.project ?? ''))
      .toLocaleLowerCase('ru-RU').includes(query);
  });
  const latest = matching.toSorted((first, second) =>
    Number(second.pinned) - Number(first.pinned) ||
    (leadTime(second) || 0) - (leadTime(first) || 0) || second.id - first.id,
  ).slice(0, 20);

  return (
    <>
      <section aria-label="Сводка по заявкам">
        <dl className="dashboard-metrics">
          {metrics.map(({ label, value }) => (
            <div className="dashboard-metric" key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {canManage && (
        <section className="dashboard-funnel" aria-labelledby="dashboard-funnel-heading">
          <div className="dashboard-section-header">
            <h2 id="dashboard-funnel-heading">Воронка</h2>
            {filter !== null && (
              <button type="button" className="dashboard-button" onClick={() => setFilter(null)}>
                Все заявки
              </button>
            )}
          </div>
          <div className="dashboard-stages">
            {stages.map((status) => (
              <button
                key={status}
                type="button"
                className="dashboard-stage"
                data-status={status}
                aria-pressed={filter === status}
                onClick={() => setFilter(filter === status ? null : status)}
              >
                <span className="dashboard-stage-label">{statusLabels[status]}</span>
                <strong>{counts[status]}</strong>
                <span className="dashboard-stage-track" aria-hidden="true">
                  <span style={{ width: (counts[status] / maximum) * 100 + '%' }} />
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      <div className={canManage ? 'dashboard-columns' : 'dashboard-columns dashboard-columns-single'}>
        <section className="dashboard-panel" aria-labelledby="dashboard-leads-heading">
          <div className="dashboard-panel-header">
            <h2 id="dashboard-leads-heading">{canManage ? 'Заявки' : 'Завершённые заявки'}</h2>
            {canManage && filter && <StatusBadge status={filter} />}
            {!canManage && (
              <input
                className="dashboard-search"
                type="search"
                placeholder="Поиск по заявкам"
                aria-label="Поиск по завершённым заявкам"
                value={search}
                onChange={(event) => setSearch(event.currentTarget.value)}
              />
            )}
          </div>
          {latest.length === 0 && <p className="dashboard-panel-message">Заявок нет.</p>}
          {latest.length > 0 && (
            <ul className="dashboard-list">
              {latest.map((lead) => {
                const isExpanded = expanded === lead.id;
                return (
                  <li className="dashboard-lead" key={lead.id}>
                    <button
                      type="button"
                      className="dashboard-lead-row"
                      aria-expanded={isExpanded}
                      aria-controls={isExpanded ? 'dashboard-lead-' + lead.id : undefined}
                      onClick={() => setExpanded(isExpanded ? null : lead.id)}
                    >
                      <span className="dashboard-lead-id">#{lead.id}</span>
                      <span className="dashboard-lead-contact">
                        <strong>{lead.name}</strong>
                        <span>{lead.phone}</span>
                        {lead.pinned && <span className="dashboard-pin-label">Закреплена</span>}
                      </span>
                      <span className="dashboard-lead-project">{lead.project}</span>
                      <span className="dashboard-lead-status"><StatusBadge status={lead.status} /></span>
                      <span className="dashboard-lead-date">{formatDate(leadTime(lead))}</span>
                    </button>
                    {isExpanded && (
                      <LeadDetails
                        lead={lead}
                        token={token}
                        canManage={canManage}
                        canDelete={canDelete}
                        tasks={tasks[lead.id]}
                        onUpdated={updateLead}
                        onDeleted={removeLead}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {matching.length > latest.length && (
            <p className="dashboard-panel-message">Показано {latest.length} из {matching.length}</p>
          )}
        </section>
        {canManage && <UpcomingTasks leads={leads} tasks={tasks} loading={tasksLoading} now={now} />}
      </div>
    </>
  );
}

export default function Dashboard() {
  const [user, setUser] = useState<DashboardUser | null>(null);
  const [error, setError] = useState(false);
  const token = window.localStorage.getItem('token');

  useEffect(() => {
    if (!token) {
      leaveDashboard();
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;

    void requestDashboard<DashboardUser>('/api/users/me', token, { signal })
      .then((profile) => { if (!signal.aborted) setUser(profile); })
      .catch(() => { if (!signal.aborted) setError(true); });

    return () => controller.abort();
  }, [token]);

  const canManage = user?.role === 'admin' || user?.role === 'manager';
  const canView = canManage || user?.role === 'accountant';

  return (
    <div className="dashboard">
      <header className="dashboard-header">
        <div className="dashboard-container dashboard-header-content">
          <div>
            <h1>{user?.name || 'Дашборд'}</h1>
            {user && <p>{roleLabels[user.role] ?? user.role}</p>}
          </div>
          {token && (
            <button
              className="dashboard-button"
              type="button"
              onClick={() => {
                window.localStorage.clear();
                window.location.replace('/login');
              }}
            >
              Выйти
            </button>
          )}
        </div>
      </header>
      <main className="dashboard-container dashboard-content">
        {!user && !error && <p className="dashboard-message" role="status">Загружаем профиль…</p>}
        {error && <p className="dashboard-message dashboard-error" role="alert">Не удалось загрузить профиль.</p>}
        {user && token && canView && <DashboardOverview token={token} canManage={canManage} canDelete={user.role === 'admin'} />}
        {user?.role === 'referral' && <p className="dashboard-message">Личный кабинет партнёра — скоро</p>}
        {user && !canView && user.role !== 'referral' && (
          <p className="dashboard-message">Дашборд недоступен для этой роли.</p>
        )}
      </main>
    </div>
  );
}
