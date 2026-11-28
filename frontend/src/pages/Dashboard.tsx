import { useEffect, useState } from 'react';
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
    throw new Error('Dashboard request failed');
  }
  return response.json();
}

function StatusBadge({ status }: { status: string }) {
  return isLeadStatus(status)
    ? <span className="dashboard-badge" data-status={status}>{statusLabels[status]}</span>
    : <span className="dashboard-badge" data-status="new">Неизвестен</span>;
}

function LeadDetails({ lead, canManage, tasks, changing, error, onChange }: {
  lead: Lead;
  canManage: boolean;
  tasks: LeadTask[] | null | undefined;
  changing: boolean;
  error: boolean;
  onChange: (status: LeadStatus) => void;
}) {
  const available = isLeadStatus(lead.status) ? transitions[lead.status] : [];

  return (
    <div className="dashboard-lead-details" id={'dashboard-lead-' + lead.id}>
      <dl className="dashboard-fields">
        <div><dt>Заявка</dt><dd>#{lead.id}</dd></div>
        <div><dt>Имя</dt><dd>{lead.name}</dd></div>
        <div><dt>Телефон</dt><dd><a href={'tel:' + lead.phone}>{lead.phone}</a></dd></div>
        <div><dt>Дата</dt><dd>{formatDate(leadTime(lead), deadlineFormat)}</dd></div>
        {lead.project && <div><dt>Проект</dt><dd>{lead.project}</dd></div>}
        {lead.source && <div><dt>Источник</dt><dd>{lead.source === 'site' ? 'Сайт' : lead.source}</dd></div>}
        <div><dt>Статус</dt><dd><StatusBadge status={lead.status} /></dd></div>
      </dl>

      {canManage && (
        <>
          {available.length > 0 && (
            <div className="dashboard-status-actions" aria-label="Сменить статус">
              {available.map((status) => (
                <button
                  key={status}
                  className="dashboard-button"
                  type="button"
                  aria-label={'Перевести в статус «' + statusLabels[status] + '»'}
                  disabled={changing}
                  onClick={() => onChange(status)}
                >
                  {statusLabels[status]}
                </button>
              ))}
            </div>
          )}
          {error && <p className="dashboard-error" role="alert">Не удалось сменить статус заявки.</p>}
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

function DashboardOverview({ token, canManage }: { token: string; canManage: boolean }) {
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [tasks, setTasks] = useState<TasksByLead>({});
  const [tasksLoading, setTasksLoading] = useState(canManage);
  const [loadError, setLoadError] = useState(false);
  const [filter, setFilter] = useState<LeadStatus | null>(null);
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState<number | null>(null);
  const [pendingUpdate, setPendingUpdate] = useState<number | null>(null);
  const [statusError, setStatusError] = useState<number | null>(null);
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

  async function changeStatus(id: number, status: LeadStatus) {
    if (pendingUpdate !== null) return;
    setPendingUpdate(id);
    setStatusError(null);

    try {
      await requestDashboard('/api/leads?id=' + id, token, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      setLeads((current) => current?.map((lead) => lead.id === id ? { ...lead, status } : lead) ?? null);
    } catch {
      setStatusError(id);
    } finally {
      setPendingUpdate(null);
    }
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
                      </span>
                      <span className="dashboard-lead-project">{lead.project}</span>
                      <span className="dashboard-lead-status"><StatusBadge status={lead.status} /></span>
                      <span className="dashboard-lead-date">{formatDate(leadTime(lead))}</span>
                    </button>
                    {isExpanded && (
                      <LeadDetails
                        lead={lead}
                        canManage={canManage}
                        tasks={tasks[lead.id]}
                        changing={pendingUpdate !== null}
                        error={statusError === lead.id}
                        onChange={(status) => void changeStatus(lead.id, status)}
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
        {user && token && canView && <DashboardOverview token={token} canManage={canManage} />}
        {user?.role === 'referral' && <p className="dashboard-message">Личный кабинет партнёра — скоро</p>}
        {user && !canView && user.role !== 'referral' && (
          <p className="dashboard-message">Дашборд недоступен для этой роли.</p>
        )}
      </main>
    </div>
  );
}
