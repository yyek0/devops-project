import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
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

const manualSources = {
  phone: 'Звонок', whatsapp: 'WhatsApp', office: 'Офис', avito: 'Авито', vk: 'VK', other: 'Другое',
} as const;

const sourceLabels: Record<string, string> = { site: 'Сайт', ...manualSources };

function sourceLabel(source?: string) {
  if (!source) return 'Сайт';
  const key = source.toLowerCase();
  return Object.hasOwn(sourceLabels, key) ? sourceLabels[key] : source;
}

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
  id: number;
  name: string;
  role: string;
}

interface ManagedUser extends DashboardUser {
  phone: string;
  is_active: boolean;
  created_at: string;
}

interface UserInvite {
  id: number;
  role: string;
  link: string;
  expires_at: string;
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

interface UpcomingLeadTask {
  id: number;
  lead_id: number;
  lead_name: string;
  text: string;
  due_at: string;
}

interface DashboardSummary {
  total: number;
  today: number;
  statuses: Partial<Record<LeadStatus, number>>;
  upcoming: UpcomingLeadTask[];
}

interface LeadListQuery {
  text: string;
  status: LeadStatus | null;
  offset: number;
}

interface LeadPage {
  query: LeadListQuery;
  leads: Lead[];
  hasMore: boolean;
  error: boolean;
}

const leadPageSize = 20;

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
  lead_created: 'Создана заявка',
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
  if (action === 'lead_created') return sourceLabel(value);
  if (action === 'status_changed' && isLeadStatus(value)) return statusLabels[value];
  if (action === 'pinned_changed') return value === 'true' ? 'Закреплена' : 'Не закреплена';
  return value;
}

function LeadDetails({ lead, token, canManage, canDelete, onUpdated, onDeleted }: {
  lead: Lead;
  token: string;
  canManage: boolean;
  canDelete: boolean;
  onUpdated: (lead: Lead) => void;
  onDeleted: (id: number) => void;
}) {
  const [draft, setDraft] = useState<LeadDraft | null>(null);
  const [tasks, setTasks] = useState<LeadTask[] | null>();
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
    if (!canManage) return;
    const controller = new AbortController();
    const { signal } = controller;
    void requestDashboard<LeadTask[]>('/api/tasks?lead_id=' + leadId, token, { signal })
      .then((items) => { if (!signal.aborted) setTasks(items); })
      .catch(() => { if (!signal.aborted) setTasks(null); });
    return () => controller.abort();
  }, [canManage, leadId, token]);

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
        <div><dt>Источник</dt><dd>{sourceLabel(lead.source)}</dd></div>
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

function formatPhoneDigits(digits: string) {
  return [digits.slice(0, 3), digits.slice(3, 6), digits.slice(6, 8), digits.slice(8, 10)].filter(Boolean).join(' ');
}

function skipPhoneSeparator(event: KeyboardEvent<HTMLInputElement>) {
  const input = event.currentTarget;
  const caret = input.selectionStart;
  if (caret === null || caret !== input.selectionEnd) return;
  if (event.key === 'Backspace' && input.value[caret - 1] === ' ') input.setSelectionRange(caret - 1, caret - 1);
  if (event.key === 'Delete' && input.value[caret] === ' ') input.setSelectionRange(caret + 1, caret + 1);
}

interface DuplicateCheck {
  phone: string;
  matches: { id: number; name: string }[] | null;
}

function NewLeadForm({ token, onCancel, onCreated }: { token: string; onCancel: () => void; onCreated: (lead: Lead) => void }) {
  const [digits, setDigits] = useState('');
  const [duplicateCheck, setDuplicateCheck] = useState<DuplicateCheck>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const phone = /^9[0-9]{9}$/.test(digits) ? '+7' + digits : '';
  const check = duplicateCheck?.phone === phone ? duplicateCheck : undefined;

  useEffect(() => {
    if (!phone) return;
    const controller = new AbortController();
    const { signal } = controller;
    const params = new URLSearchParams({ phone });
    void requestDashboard<DuplicateCheck['matches']>('/api/leads/check-phone?' + params, token, { signal })
      .then((matches) => { if (!signal.aborted) setDuplicateCheck({ phone, matches: matches ?? [] }); })
      .catch(() => { if (!signal.aborted) setDuplicateCheck({ phone, matches: null }); });
    return () => controller.abort();
  }, [phone, token]);

  function updatePhone(input: HTMLInputElement) {
    const allDigits = input.value.replace(/\D/g, '');
    const prefixLength = /^[78]9[0-9]{9}$/.test(allDigits) ? 1 : 0;
    const next = allDigits.slice(prefixLength, prefixLength + 10);
    if (next && !next.startsWith('9')) return;
    const formatted = formatPhoneDigits(next);
    if (formatted !== input.value) {
      const before = input.value.slice(0, input.selectionStart ?? input.value.length).replace(/\D/g, '').length;
      const caret = formatPhoneDigits(next.slice(0, Math.max(0, before - prefixLength))).length;
      input.value = formatted;
      input.setSelectionRange(caret, caret);
    }
    setDigits(next);
  }

  async function submitLead(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !phone) return;
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError('');
    try {
      const result = await requestDashboard<{ data: Lead }>('/api/leads/manual', token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: form.get('name'), phone, project: form.get('project'), source: form.get('source') }),
      });
      onCreated(result.data);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Не удалось создать заявку.');
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="dashboard-card-form dashboard-new-lead" aria-label="Новая заявка" onSubmit={submitLead}>
      <label>Имя<input name="name" minLength={2} maxLength={20} autoFocus required disabled={pending} /></label>
      <label>
        Телефон
        <span className="dashboard-phone-input">
          <span aria-hidden="true">+7</span>
          <input name="phone" type="tel" inputMode="numeric" autoComplete="tel-national" pattern="9[0-9]{2} [0-9]{3} [0-9]{2} [0-9]{2}"
            title="Введите 10 цифр, начиная с 9" value={formatPhoneDigits(digits)} onChange={(event) => updatePhone(event.currentTarget)}
            onKeyDown={skipPhoneSeparator} required disabled={pending} />
        </span>
      </label>
      <label>Проект<input name="project" maxLength={100} disabled={pending} /></label>
      <label>
        Источник
        <select name="source" defaultValue="phone" disabled={pending}>
          {Object.entries(manualSources).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <div className="dashboard-duplicate" aria-live="polite">
        {check?.matches === null && <p>Не удалось проверить номер телефона.</p>}
        {check?.matches?.map(({ id, name }) => <p key={id}>Клиент с этим номером уже есть: заявка №{id} ({name})</p>)}
      </div>
      {error && <p className="dashboard-error dashboard-form-error" role="alert">{error}</p>}
      <div className="dashboard-card-actions">
        <button className="dashboard-button" type="submit" disabled={pending || !phone}>Создать заявку</button>
        <button className="dashboard-button" type="button" disabled={pending} onClick={onCancel}>Отмена</button>
      </div>
    </form>
  );
}

function UpcomingTasks({ tasks, now }: { tasks: UpcomingLeadTask[] | null | undefined; now: number }) {

  return (
    <section className="dashboard-panel" aria-labelledby="dashboard-tasks-heading">
      <div className="dashboard-panel-header">
        <h2 id="dashboard-tasks-heading">Ближайшие задачи</h2>
      </div>
      {tasks && tasks.length > 0 && (
        <ul className="dashboard-list">
          {tasks.map((task) => {
            const deadline = Date.parse(task.due_at);
            const overdue = deadline < now;
            const urgent = deadline - now < 24 * 60 * 60 * 1000;
            return (
              <li className={urgent ? 'dashboard-upcoming dashboard-upcoming-urgent' : 'dashboard-upcoming'} key={task.id}>
                <strong className="dashboard-task-title">{task.text}</strong>
                <div className="dashboard-task-meta">
                  <span>#{task.lead_id} {task.lead_name}</span>
                  <time dateTime={task.due_at}>{formatDate(deadline, deadlineFormat)}</time>
                  {overdue && <span className="dashboard-overdue">Просрочена</span>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {tasks === undefined && <p className="dashboard-panel-message" role="status">Загружаем задачи…</p>}
      {tasks?.length === 0 && (
        <p className="dashboard-panel-message">Незавершённых задач со сроком нет.</p>
      )}
      {tasks === null && <p className="dashboard-panel-message dashboard-error" role="alert">Не удалось загрузить задачи.</p>}
    </section>
  );
}

function DashboardOverview({ token, canManage, canDelete }: { token: string; canManage: boolean; canDelete: boolean }) {
  const [page, setPage] = useState<LeadPage | null>(null);
  const [query, setQuery] = useState<LeadListQuery>({ text: '', status: null, offset: 0 });
  const [summary, setSummary] = useState<DashboardSummary | null>();
  const [summaryRevision, setSummaryRevision] = useState(0);
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState<number | null>(null);
  const [showNewLead, setShowNewLead] = useState(false);
  const [createdId, setCreatedId] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now);
  const today = dayFormat.format(now);
  const filter = query.status;

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const text = search.trim();
    const timer = window.setTimeout(() => {
      setQuery((current) => current.text === text ? current : { text, status: null, offset: 0 });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void requestDashboard<DashboardSummary>('/api/leads?view=overview', token, { signal })
      .then((data) => { if (!signal.aborted) setSummary(data); })
      .catch(() => { if (!signal.aborted) setSummary(null); });
    return () => controller.abort();
  }, [today, summaryRevision, token]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const params = new URLSearchParams({ limit: String(leadPageSize + 1), offset: String(query.offset) });
    if (query.text) params.set('q', query.text);
    if (query.status) params.set('status', query.status);
    void requestDashboard<Lead[] | null>('/api/leads?' + params, token, { signal })
      .then((received) => {
        if (signal.aborted) return;
        const rows = received ?? [];
        setPage((previous) => {
          const existing = query.offset > 0 ? previous?.leads ?? [] : [];
          const ids = new Set(existing.map((lead) => lead.id));
          const batch = rows.slice(0, leadPageSize).filter((lead) => !ids.has(lead.id));
          return { query, leads: [...existing, ...batch], hasMore: rows.length > leadPageSize, error: false };
        });
      })
      .catch(() => {
        if (signal.aborted) return;
        setPage((previous) => ({ query, leads: query.offset > 0 ? previous?.leads ?? [] : [], hasMore: false, error: true }));
      });
    return () => controller.abort();
  }, [query, token]);

  function setFilter(status: LeadStatus | null) {
    setSearch('');
    setQuery({ text: '', status, offset: 0 });
  }

  function refreshLeads() {
    setQuery((current) => ({ ...current, offset: 0 }));
    setSummaryRevision((revision) => revision + 1);
  }

  function updateLead(updated: Lead) {
    setPage((current) => current && { ...current, leads: current.leads.map((lead) => lead.id === updated.id ? updated : lead) });
    refreshLeads();
  }

  function removeLead(id: number) {
    setPage((current) => current && { ...current, leads: current.leads.filter((lead) => lead.id !== id) });
    setExpanded((current) => current === id ? null : current);
    setCreatedId((current) => current === id ? null : current);
    refreshLeads();
  }

  function handleCreated(lead: Lead) {
    setCreatedId(lead.id);
    setShowNewLead(false);
    setFilter(null);
    setSummaryRevision((revision) => revision + 1);
  }

  const currentPage = page?.query.status === query.status && page.query.text === query.text ? page : null;
  const leads = currentPage?.leads ?? [];
  const loading = currentPage?.query !== query;
  const counts = { new: 0, contacted: 0, estimate: 0, contract: 0, building: 0, done: 0, ...summary?.statuses };
  const metrics = summary && [
    { label: 'Всего заявок', value: summary.total },
    { label: 'Новых сегодня', value: summary.today },
    { label: 'В работе', value: counts.contacted + counts.estimate + counts.contract + counts.building },
    { label: 'Завершено', value: counts.done },
  ];
  const maximum = Math.max(1, ...Object.values(counts));

  return (
    <>
      {metrics && (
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
      )}
      {summary === undefined && <p className="dashboard-message" role="status">Загружаем сводку…</p>}
      {summary === null && <p className="dashboard-message dashboard-error" role="alert">Не удалось загрузить сводку.</p>}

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
            {canManage && !showNewLead && (
              <button type="button" className="dashboard-button" onClick={() => { setCreatedId(null); setShowNewLead(true); }}>Новая заявка</button>
            )}
          </div>
          {showNewLead && <NewLeadForm token={token} onCancel={() => setShowNewLead(false)} onCreated={handleCreated} />}
          {createdId !== null && <p className="dashboard-panel-message" role="status">Заявка №{createdId} создана.</p>}
          <div className="dashboard-list-tools">
            <input className="dashboard-search" type="search" placeholder="Имя или телефон" aria-label="Поиск по заявкам" maxLength={100}
              value={search} onChange={(event) => setSearch(event.currentTarget.value)} />
          </div>
          {loading && leads.length === 0 && <p className="dashboard-panel-message" role="status">Загружаем заявки…</p>}
          {!loading && !currentPage?.error && leads.length === 0 && <p className="dashboard-panel-message">Заявок нет.</p>}
          {leads.length > 0 && (
            <ul className="dashboard-list">
              {leads.map((lead) => {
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
                      <span className="dashboard-lead-project">
                        {lead.project && <span>{lead.project}</span>}
                        <span className="dashboard-lead-source">{sourceLabel(lead.source)}</span>
                      </span>
                      <span className="dashboard-lead-status"><StatusBadge status={lead.status} /></span>
                      <span className="dashboard-lead-date">{formatDate(leadTime(lead))}</span>
                    </button>
                    {isExpanded && (
                      <LeadDetails
                        lead={lead}
                        token={token}
                        canManage={canManage}
                        canDelete={canDelete}
                        onUpdated={updateLead}
                        onDeleted={removeLead}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {currentPage?.hasMore && (
            <div className="dashboard-list-footer">
              <button type="button" className="dashboard-button" disabled={loading}
                onClick={() => setQuery((current) => ({ ...current, offset: current.offset + leadPageSize }))}>
                {loading ? 'Загружаем…' : 'Показать ещё'}
              </button>
            </div>
          )}
          {!loading && currentPage?.error && (
            <div className="dashboard-list-footer">
              <p className="dashboard-error" role="alert">Не удалось загрузить заявки.</p>
              <button type="button" className="dashboard-button" onClick={() => setQuery((current) => ({ ...current }))}>Повторить</button>
            </div>
          )}
        </section>
        {canManage && <UpcomingTasks tasks={summary === null ? null : summary?.upcoming} now={now} />}
      </div>
    </>
  );
}

function CopyValue({ value }: { value: string }) {
  const [message, setMessage] = useState('');

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setMessage('Скопировано.');
    } catch {
      setMessage('Выделите и скопируйте текст вручную.');
    }
  }

  return (
    <>
      <button className="dashboard-button" type="button" onClick={() => void copy()}>Скопировать</button>
      {message && <span className="dashboard-help" role="status">{message}</span>}
    </>
  );
}

function UsersPanel({ token, currentUserId, onCurrentUserChanged }: {
  token: string;
  currentUserId: number;
  onCurrentUserChanged: (user: ManagedUser) => void;
}) {
  const [users, setUsers] = useState<ManagedUser[] | null>();
  const [invites, setInvites] = useState<UserInvite[] | null>();
  const [inviteRole, setInviteRole] = useState('manager');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [resetUser, setResetUser] = useState<ManagedUser | null>(null);
  const [password, setPassword] = useState('');
  const [resetError, setResetError] = useState('');
  const passwordDialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void requestDashboard<ManagedUser[]>('/api/users', token, { signal })
      .then((items) => { if (!signal.aborted) setUsers(items); })
      .catch(() => { if (!signal.aborted) setUsers(null); });
    void requestDashboard<UserInvite[]>('/api/invites', token, { signal })
      .then((items) => { if (!signal.aborted) setInvites(items); })
      .catch(() => { if (!signal.aborted) setInvites(null); });
    return () => controller.abort();
  }, [token]);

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

  function updateUser(id: number, patch: Partial<Pick<ManagedUser, 'role' | 'is_active'>>) {
    void mutate(async () => {
      const updated = await requestDashboard<ManagedUser>('/api/users?id=' + id, token, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      setUsers((current) => current?.map((user) => user.id === updated.id ? updated : user));
      if (updated.id === currentUserId) onCurrentUserChanged(updated);
    });
  }

  function createInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void mutate(async () => {
      const invite = await requestDashboard<UserInvite>('/api/invites', token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: inviteRole }),
      });
      setInvites((current) => [invite, ...(current ?? [])]);
    });
  }

  function revokeInvite(id: number) {
    void mutate(async () => {
      await requestDashboard('/api/invites?id=' + id, token, { method: 'DELETE' });
      setInvites((current) => current?.filter((invite) => invite.id !== id));
    });
  }

  function resetPassword(id: number) {
    void mutate(async () => {
      const result = await requestDashboard<{ password: string }>('/api/users/reset-password?id=' + id, token, { method: 'POST' });
      setPassword(result.password);
    }, setResetError);
  }

  const roles = Object.entries(roleLabels);

  return (
    <>
      {error && <p className="dashboard-message dashboard-error" role="alert">{error}</p>}
      <section className="dashboard-panel" aria-labelledby="dashboard-users-heading">
        <div className="dashboard-panel-header"><h2 id="dashboard-users-heading">Пользователи</h2></div>
        {users === undefined && <p className="dashboard-panel-message" role="status">Загружаем пользователей…</p>}
        {users === null && <p className="dashboard-panel-message dashboard-error" role="alert">Не удалось загрузить пользователей.</p>}
        {users && (
          <ul className="dashboard-list">
            {users.map((user) => (
              <li className="dashboard-user-row" key={user.id}>
                <div className="dashboard-user-info">
                  <strong>{user.name || 'Пользователь #' + user.id}</strong>
                  <span>{user.phone}</span>
                  <time dateTime={user.created_at}>{formatDate(Date.parse(user.created_at))}</time>
                </div>
                <label className="dashboard-admin-field">
                  Роль
                  <select value={user.role} disabled={busy} onChange={(event) => updateUser(user.id, { role: event.currentTarget.value })}>
                    {!Object.hasOwn(roleLabels, user.role) && <option value={user.role}>{user.role}</option>}
                    {roles.map(([role, label]) => <option key={role} value={role}>{label}</option>)}
                  </select>
                </label>
                <span className="dashboard-user-state" data-active={user.is_active}>{user.is_active ? 'Активен' : 'Заблокирован'}</span>
                <div className="dashboard-admin-actions">
                  <button className="dashboard-button" type="button" disabled={busy || user.id === currentUserId}
                    onClick={() => updateUser(user.id, { is_active: !user.is_active })}>
                    {user.is_active ? 'Заблокировать' : 'Разблокировать'}
                  </button>
                  <button className="dashboard-button" type="button" disabled={busy}
                    onClick={() => { setResetUser(user); passwordDialog.current?.showModal(); }}>
                    Сбросить пароль
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="dashboard-panel" aria-labelledby="dashboard-invites-heading">
        <div className="dashboard-panel-header"><h2 id="dashboard-invites-heading">Приглашения</h2></div>
        <form className="dashboard-invite-form" onSubmit={createInvite}>
          <label className="dashboard-admin-field">
            Роль для приглашения
            <select value={inviteRole} disabled={busy} onChange={(event) => setInviteRole(event.currentTarget.value)}>
              {roles.map(([role, label]) => <option key={role} value={role}>{label}</option>)}
            </select>
          </label>
          <button className="dashboard-button" type="submit" disabled={busy}>Создать приглашение</button>
        </form>
        {invites === undefined && <p className="dashboard-panel-message" role="status">Загружаем приглашения…</p>}
        {invites === null && <p className="dashboard-panel-message dashboard-error" role="alert">Не удалось загрузить приглашения.</p>}
        {invites?.length === 0 && <p className="dashboard-panel-message">Активных приглашений нет.</p>}
        {invites && invites.length > 0 && (
          <ul className="dashboard-list">
            {invites.map((invite) => (
              <li className="dashboard-invite-row" key={invite.id}>
                <div className="dashboard-user-info">
                  <strong>{roleLabels[invite.role] ?? invite.role}</strong>
                  <a href={invite.link}>{invite.link}</a>
                  <span>Действует до <time dateTime={invite.expires_at}>{formatDate(Date.parse(invite.expires_at), deadlineFormat)}</time></span>
                </div>
                <div className="dashboard-admin-actions">
                  <CopyValue value={invite.link} />
                  <button className="dashboard-button dashboard-button-danger" type="button" disabled={busy} onClick={() => revokeInvite(invite.id)}>Отозвать</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      <dialog className="dashboard-delete-dialog" ref={passwordDialog} aria-labelledby="dashboard-password-heading"
        onCancel={(event) => { if (busy) event.preventDefault(); }}
        onClose={() => { setPassword(''); setResetError(''); setResetUser(null); }}>
        <h3 id="dashboard-password-heading">{password ? 'Временный пароль' : 'Сбросить пароль?'}</h3>
        {password ? (
          <>
            <p><code className="dashboard-temporary-password">{password}</code></p>
            <p className="dashboard-help">Скопируйте пароль перед закрытием окна.</p>
            <div className="dashboard-card-actions"><CopyValue value={password} /></div>
          </>
        ) : <p>{resetUser?.name || resetUser?.phone}. После сброса прежний пароль перестанет действовать.</p>}
        {resetError && <p className="dashboard-error" role="alert">{resetError}</p>}
        <div className="dashboard-card-actions">
          <button className="dashboard-button" type="button" autoFocus disabled={busy} onClick={() => passwordDialog.current?.close()}>
            {password ? 'Закрыть' : 'Отмена'}
          </button>
          {!password && resetUser && (
            <button className="dashboard-button dashboard-button-danger" type="button" disabled={busy} onClick={() => resetPassword(resetUser.id)}>Сбросить пароль</button>
          )}
        </div>
      </dialog>
    </>
  );
}

export default function Dashboard() {
  const [user, setUser] = useState<DashboardUser | null>(null);
  const [error, setError] = useState(false);
  const [section, setSection] = useState<'leads' | 'users'>('leads');
  const token = window.localStorage.getItem('token');

  useEffect(() => {
    if (!token) {
      leaveDashboard();
      return;
    }
    let controller: AbortController | undefined;
    function loadProfile() {
      if (!token) return;
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      void requestDashboard<DashboardUser>('/api/users/me', token, { signal })
        .then((profile) => { if (!signal.aborted) { setUser(profile); setError(false); } })
        .catch(() => { if (!signal.aborted) setError(true); });
    }
    loadProfile();
    window.addEventListener('focus', loadProfile);
    return () => {
      controller?.abort();
      window.removeEventListener('focus', loadProfile);
    };
  }, [token]);

  const canManage = user?.role === 'admin' || user?.role === 'manager';
  const canView = canManage || user?.role === 'accountant';
  const viewUsers = user?.role === 'admin' && section === 'users';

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
        {user?.role === 'admin' && (
          <nav className="dashboard-section-tabs" aria-label="Разделы дашборда">
            <button className="dashboard-button" type="button" aria-pressed={!viewUsers} onClick={() => setSection('leads')}>Заявки</button>
            <button className="dashboard-button" type="button" aria-pressed={viewUsers} onClick={() => setSection('users')}>Пользователи</button>
          </nav>
        )}
        {!user && !error && <p className="dashboard-message" role="status">Загружаем профиль…</p>}
        {error && <p className="dashboard-message dashboard-error" role="alert">Не удалось загрузить профиль.</p>}
        {user && token && canView && (viewUsers
          ? <UsersPanel token={token} currentUserId={user.id} onCurrentUserChanged={setUser} />
          : <DashboardOverview token={token} canManage={canManage} canDelete={user.role === 'admin'} />)}
        {user?.role === 'referral' && <p className="dashboard-message">Личный кабинет партнёра — скоро</p>}
        {user && !canView && user.role !== 'referral' && (
          <p className="dashboard-message">Дашборд недоступен для этой роли.</p>
        )}
      </main>
    </div>
  );
}
