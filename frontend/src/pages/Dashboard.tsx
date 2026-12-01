import { useEffect, useRef, useState, type FormEvent } from 'react';
import { leaveDashboard, requestDashboard } from '../api/dashboard';
import DashboardNavigation, { type DashboardSection } from './DashboardNavigation';
import { deadlineFormat, formatDate } from './dashboard/formatDate';
import { sourceLabel, type LeadStatus } from './dashboard/leads/leadModel';
import LeadStatusBadge from './dashboard/leads/LeadStatusBadge';
import LeadsWorkspace from './dashboard/leads/LeadsWorkspace';
import './Dashboard.css';

const roleLabels: Record<string, string> = {
  admin: 'Администратор',
  manager: 'Менеджер',
  accountant: 'Бухгалтер',
  referral: 'Партнёр',
};

interface DashboardUser {
  id: number;
  name: string;
  role: string;
}

type DashboardTheme = 'light' | 'dark';

interface DashboardProfile extends DashboardUser {
  dashboard_theme: DashboardTheme;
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
          <button className="dashboard-button dashboard-button-primary" type="submit" disabled={busy}>Создать приглашение</button>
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

const aiTaskLabels = {
  avito_message: 'Сообщения Авито', call_summary: 'Разбор звонков', vk_reply: 'Ответы VK', lead_analysis: 'Анализ заявок',
} as const;

type AITask = keyof typeof aiTaskLabels;

interface AIProvider {
  id: number;
  name: string;
  base_url: string;
  key_tail: string;
  model: string;
  is_default: boolean;
  is_active: boolean;
}

interface AIPrompt {
  id: number;
  version: number;
  text: string;
  is_active: boolean;
  created_at: string;
}

interface AITestResult {
  status: 'success' | 'error';
  error?: string;
  duration_ms: number;
}

interface AILog extends AITestResult {
  id: number;
  provider_id: number | null;
  task_key: string;
  model: string;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  created_at: string;
}

function AIConnections({ token, providers, onChanged, onLogged }: {
  token: string;
  providers: AIProvider[] | null | undefined;
  onChanged: () => void;
  onLogged: () => void;
}) {
  const [editor, setEditor] = useState<AIProvider | 'create' | null>(null);
  const [testResults, setTestResults] = useState<Record<number, AITestResult>>({});
  const [testing, setTesting] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState<AIProvider | null>(null);
  const removeDialog = useRef<HTMLDialogElement>(null);

  async function change(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Не удалось выполнить операцию.');
    } finally {
      setBusy(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;
    const form = new FormData(event.currentTarget);
    const endpoint = editor === 'create' ? '/api/ai/providers' : '/api/ai/providers?id=' + editor.id;
    void change(async () => {
      await requestDashboard(endpoint, token, {
        method: editor === 'create' ? 'POST' : 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: form.get('name'), base_url: form.get('base_url'), model: form.get('model'),
          api_key: form.get('api_key'), is_active: form.has('is_active') }),
      });
      setEditor(null);
      onChanged();
    });
  }

  function setDefault(id: number) {
    void change(async () => {
      await requestDashboard('/api/ai/providers?id=' + id, token, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ is_default: true }),
      });
      onChanged();
    });
  }

  async function testProvider(id: number) {
    setError('');
    setTesting(id);
    try {
      const result = await requestDashboard<AITestResult>('/api/ai/providers/test?id=' + id, token, { method: 'POST' });
      setTestResults((previous) => ({ ...previous, [id]: result }));
      onLogged();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Не удалось проверить подключение.');
    } finally {
      setTesting(null);
    }
  }

  function deleteProvider(id: number) {
    void change(async () => {
      await requestDashboard('/api/ai/providers?id=' + id, token, { method: 'DELETE' });
      if (editor !== 'create' && editor?.id === id) setEditor(null);
      removeDialog.current?.close();
      onChanged();
      onLogged();
    });
  }

  const editing = editor === 'create' ? null : editor;
  const locked = busy || testing !== null;

  return (
    <section className="dashboard-panel" aria-labelledby="dashboard-ai-connections">
      <div className="dashboard-panel-header">
        <h2 id="dashboard-ai-connections">Подключения</h2>
        <button className="dashboard-button dashboard-button-primary" type="button" disabled={locked} onClick={() => { setError(''); setEditor('create'); }}>Добавить подключение</button>
      </div>
      {editor && (
        <form className="dashboard-card-form dashboard-ai-form" key={editing?.id ?? 'create'} onSubmit={save}
          aria-label={editing ? 'Изменить подключение' : 'Добавить подключение'}>
          <label>Название<input name="name" defaultValue={editing?.name} maxLength={120} required disabled={locked} /></label>
          <label>Адрес API<input name="base_url" type="url" placeholder="https://example.com/v1" defaultValue={editing?.base_url} required disabled={locked} /></label>
          <label>Модель<input name="model" defaultValue={editing?.model} maxLength={200} required disabled={locked} /></label>
          <label>API-ключ<input name="api_key" type="password" autoComplete="new-password" minLength={5} maxLength={4096} required={!editing}
            placeholder={editing ? 'Оставьте пустым, чтобы сохранить ключ' : undefined} disabled={locked} /></label>
          <label className="dashboard-ai-checkbox"><input name="is_active" type="checkbox" defaultChecked={editing?.is_active ?? true} disabled={locked} />Активно</label>
          <div className="dashboard-card-actions">
            <button className="dashboard-button" type="submit" disabled={locked}>Сохранить</button>
            <button className="dashboard-button" type="button" disabled={locked} onClick={() => { setError(''); setEditor(null); }}>Отмена</button>
          </div>
        </form>
      )}
      {error && !deleting && <p className="dashboard-panel-message dashboard-error" role="alert">{error}</p>}
      {providers === undefined && <p className="dashboard-panel-message" role="status">Загружаем подключения…</p>}
      {providers === null && <p className="dashboard-panel-message dashboard-error" role="alert">Не удалось загрузить подключения.</p>}
      {providers?.length === 0 && <p className="dashboard-panel-message">Подключений пока нет.</p>}
      {providers && providers.length > 0 && (
        <ul className="dashboard-list">
          {providers.map((provider) => {
            const result = testResults[provider.id];
            return (
              <li className="dashboard-ai-provider" key={provider.id}>
                <div className="dashboard-user-info">
                  <strong>{provider.name}</strong>
                  <span>{provider.base_url}</span>
                  <span>{provider.model}</span>
                  <span>API-ключ <code>…{provider.key_tail}</code></span>
                  <span className="dashboard-user-state" data-active={provider.is_active}>
                    {provider.is_default ? 'Основное' : provider.is_active ? 'Активно' : 'Отключено'}
                  </span>
                </div>
                <div className="dashboard-admin-actions">
                  <button className="dashboard-button" type="button" disabled={locked} onClick={() => { setError(''); setEditor(provider); }}>Изменить</button>
                  {!provider.is_default && <button className="dashboard-button" type="button" disabled={locked || !provider.is_active} onClick={() => setDefault(provider.id)}>Сделать основным</button>}
                  <button className="dashboard-button" type="button" disabled={locked} onClick={() => void testProvider(provider.id)}>{testing === provider.id ? 'Проверяем…' : 'Проверить'}</button>
                  <button className="dashboard-button dashboard-button-danger" type="button" disabled={locked}
                    onClick={() => { setError(''); setDeleting(provider); removeDialog.current?.showModal(); }}>Удалить</button>
                </div>
                {result && <p className={result.status === 'error' ? 'dashboard-error' : 'dashboard-help'} role="status">
                  {result.status === 'success' ? 'Подключение работает.' : result.error} Время ответа {result.duration_ms} мс.
                </p>}
              </li>
            );
          })}
        </ul>
      )}
      <dialog ref={removeDialog} className="dashboard-delete-dialog" aria-labelledby="dashboard-ai-delete"
        onCancel={(event) => { if (busy) event.preventDefault(); }} onClose={() => { setDeleting(null); setError(''); }}>
        <h3 id="dashboard-ai-delete">Удалить подключение?</h3>
        <p>{deleting?.name}</p>
        {error && <p className="dashboard-error" role="alert">{error}</p>}
        <div className="dashboard-card-actions">
          <button className="dashboard-button" type="button" autoFocus disabled={busy} onClick={() => removeDialog.current?.close()}>Отмена</button>
          {deleting && <button className="dashboard-button dashboard-button-danger" type="button" disabled={busy} onClick={() => deleteProvider(deleting.id)}>Удалить</button>}
        </div>
      </dialog>
    </section>
  );
}

function AIPromptHistory({ token, task }: { token: string; task: AITask }) {
  const [history, setHistory] = useState<AIPrompt[] | null>();
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const active = history?.find((version) => version.is_active);
  const text = draft ?? active?.text ?? '';

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void requestDashboard<AIPrompt[]>('/api/ai/prompts?task_key=' + task, token, { signal })
      .then((items) => { if (!signal.aborted) setHistory(items); })
      .catch(() => { if (!signal.aborted) setHistory(null); });
    return () => controller.abort();
  }, [task, token]);

  async function saveVersion(id?: number) {
    setBusy(true);
    setError('');
    try {
      const item = await requestDashboard<AIPrompt>(id === undefined ? '/api/ai/prompts' : '/api/ai/prompts/activate?id=' + id, token, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: id === undefined ? JSON.stringify({ task_key: task, text }) : undefined,
      });
      setHistory((previous) => [item, ...(previous ?? []).filter((version) => version.id !== item.id).map((version) => ({ ...version, is_active: false }))]
        .sort((first, second) => second.version - first.version));
      setDraft(null);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Не удалось сохранить промпт.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {history === undefined && <p className="dashboard-panel-message" role="status">Загружаем промпт…</p>}
      {history === null && <p className="dashboard-panel-message dashboard-error" role="alert">Не удалось загрузить промпт.</p>}
      {history && (
        <>
          <form className="dashboard-card-form dashboard-ai-prompt-form" onSubmit={(event) => { event.preventDefault(); void saveVersion(); }}>
            <p className="dashboard-help" role="status">{active ? 'Активная версия ' + active.version : 'Активной версии пока нет.'}</p>
            <label>Текст промпта<textarea rows={7} maxLength={20000} value={text} onChange={(event) => setDraft(event.currentTarget.value)} disabled={busy} required /></label>
            <div className="dashboard-card-actions"><button className="dashboard-button" type="submit" disabled={busy || !text.trim()}>Сохранить как новую версию</button></div>
          </form>
          {error && <p className="dashboard-panel-message dashboard-error" role="alert">{error}</p>}
          <details className="dashboard-history dashboard-ai-history">
            <summary>История версий</summary>
            {history.length === 0 && <p className="dashboard-help">Версий пока нет.</p>}
            <ul className="dashboard-activity-list">
              {history.map((version) => (
                <li key={version.id}>
                  <div className="dashboard-task-meta">
                    <strong>Версия {version.version}{version.is_active ? ' · активна' : ''}</strong>
                    <time dateTime={version.created_at}>{formatDate(Date.parse(version.created_at), deadlineFormat)}</time>
                  </div>
                  <p>{version.text}</p>
                  {!version.is_active && <button className="dashboard-button" type="button" disabled={busy} onClick={() => void saveVersion(version.id)}>Вернуть эту версию</button>}
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
    </>
  );
}

const aiLogPageSize = 20;

function AILogTable({ token, providers }: { token: string; providers: AIProvider[] | null | undefined }) {
  const [offset, setOffset] = useState(0);
  const [page, setPage] = useState<{ offset: number; logs: AILog[] | null }>();
  const logs = page?.offset === offset ? page.logs : undefined;
  const names = new Map(providers?.map((provider) => [provider.id, provider.name]));

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void requestDashboard<AILog[]>('/api/ai/logs?limit=' + (aiLogPageSize + 1) + '&offset=' + offset, token, { signal })
      .then((items) => { if (!signal.aborted) setPage({ offset, logs: items }); })
      .catch(() => { if (!signal.aborted) setPage({ offset, logs: null }); });
    return () => controller.abort();
  }, [offset, token]);

  return (
    <section className="dashboard-panel" aria-labelledby="dashboard-ai-logs">
      <div className="dashboard-panel-header"><h2 id="dashboard-ai-logs">Журнал</h2></div>
      {logs === undefined && <p className="dashboard-panel-message" role="status">Загружаем журнал…</p>}
      {logs === null && <p className="dashboard-panel-message dashboard-error" role="alert">Не удалось получить журнал.</p>}
      {logs?.length === 0 && <p className="dashboard-panel-message">Обращений пока нет.</p>}
      {logs && logs.length > 0 && (
        <div className="dashboard-ai-table" tabIndex={0} role="region" aria-label="Обращения к нейросетям">
          <table>
            <thead><tr><th>Время</th><th>Подключение</th><th>Задача</th><th>Модель</th><th>Токены вход / выход</th><th>Длительность</th><th>Результат</th></tr></thead>
            <tbody>{logs.slice(0, aiLogPageSize).map((log) => (
              <tr key={log.id}>
                <td><time dateTime={log.created_at}>{formatDate(Date.parse(log.created_at), deadlineFormat)}</time></td>
                <td>{log.provider_id === null ? '—' : names.get(log.provider_id) ?? '#' + log.provider_id}</td>
                <td>{log.task_key === 'provider_test' ? 'Проверка подключения' : aiTaskLabels[log.task_key as AITask] ?? log.task_key}</td>
                <td>{log.model || '—'}</td>
                <td>{log.prompt_tokens ?? '—'} / {log.completion_tokens ?? '—'}</td>
                <td>{log.duration_ms} мс</td>
                <td className={log.status === 'error' ? 'dashboard-error' : undefined}>{log.status === 'success' ? 'Успешно' : log.error || 'Ошибка'}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {(offset > 0 || (logs && logs.length > aiLogPageSize)) && (
        <div className="dashboard-admin-actions dashboard-ai-pagination">
          <button className="dashboard-button" type="button" disabled={offset === 0} onClick={() => setOffset((value) => value - aiLogPageSize)}>Назад</button>
          <button className="dashboard-button" type="button" disabled={!logs || logs.length <= aiLogPageSize} onClick={() => setOffset((value) => value + aiLogPageSize)}>Далее</button>
        </div>
      )}
    </section>
  );
}

function AIAdminPanel({ token }: { token: string }) {
  const [providers, setProviders] = useState<AIProvider[] | null>();
  const [version, setVersion] = useState(0);
  const [logVersion, setLogVersion] = useState(0);
  const [task, setTask] = useState<AITask>('avito_message');

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void requestDashboard<AIProvider[]>('/api/ai/providers', token, { signal })
      .then((items) => { if (!signal.aborted) setProviders(items); })
      .catch(() => { if (!signal.aborted) setProviders(null); });
    return () => controller.abort();
  }, [token, version]);

  return (
    <>
      <AIConnections token={token} providers={providers} onChanged={() => setVersion((value) => value + 1)} onLogged={() => setLogVersion((value) => value + 1)} />
      <section className="dashboard-panel" aria-labelledby="dashboard-ai-prompts">
        <div className="dashboard-panel-header">
          <h2 id="dashboard-ai-prompts">Промпты</h2>
          <label className="dashboard-admin-field">Задача
            <select value={task} onChange={(event) => setTask(event.currentTarget.value as AITask)}>
              {Object.entries(aiTaskLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
        </div>
        <AIPromptHistory key={task} token={token} task={task} />
      </section>
      <AILogTable key={logVersion} token={token} providers={providers} />
    </>
  );
}

const analyticsPeriods = [7, 30, 90] as const;
type AnalyticsPeriod = typeof analyticsPeriods[number];

interface AnalyticsReport {
  daily: { day: string; count: number }[];
  sources: { source: string; count: number }[];
  campaigns: { campaign: string | null; count: number; contracts: number }[];
  funnel: { status: LeadStatus; count: number; reached: number; conversion: number | null }[];
}

const analyticsDate = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const analyticsPercent = new Intl.NumberFormat('ru-RU', { style: 'percent', maximumFractionDigits: 1 });

function DailyLeadsChart({ daily }: { daily: AnalyticsReport['daily'] }) {
  const max = Math.max(1, ...daily.map(({ count }) => count));
  const top = Math.ceil(max / 4) * 4;
  const ticks = [top, top * 0.75, top * 0.5, top * 0.25, 0];
  const labels = [daily[0], daily[Math.floor(daily.length / 2)], daily.at(-1)!];

  return (
    <>
      <div className="dashboard-analytics-chart" aria-hidden="true">
        <div className="dashboard-analytics-axis">{ticks.map((tick) => <span key={tick}>{tick}</span>)}</div>
        <svg viewBox={`0 0 ${daily.length * 10} 100`} preserveAspectRatio="none">
          {ticks.map((tick) => (
            <line key={tick} x1="0" x2="100%" y1={100 - 100 * tick / top} y2={100 - 100 * tick / top} />
          ))}
          {daily.map(({ day, count }, index) => (
            <rect key={day} x={index * 10 + 1} y={100 - 100 * count / top} width="8" height={100 * count / top}>
              <title>{analyticsDate.format(new Date(day))} — {count}</title>
            </rect>
          ))}
        </svg>
        <div className="dashboard-analytics-dates">{labels.map(({ day }) => (
          <span key={day}>{analyticsDate.format(new Date(day))}</span>
        ))}</div>
      </div>
      <details className="dashboard-analytics-data">
        <summary>Данные по дням</summary>
        <dl>{daily.map(({ day, count }) => (
          <div key={day}><dt><time dateTime={day}>{analyticsDate.format(new Date(day))}</time></dt><dd>{count}</dd></div>
        ))}</dl>
      </details>
    </>
  );
}

function AnalyticsPanel({ token }: { token: string }) {
  const [period, setPeriod] = useState<AnalyticsPeriod>(30);
  const [result, setResult] = useState<{ period: AnalyticsPeriod; report: AnalyticsReport | null }>();
  const report = result?.period === period ? result.report : undefined;

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void requestDashboard<AnalyticsReport>('/api/analytics?days=' + period, token, { signal })
      .then((report) => { if (!signal.aborted) setResult({ period, report }); })
      .catch(() => { if (!signal.aborted) setResult({ period, report: null }); });
    return () => controller.abort();
  }, [period, token]);

  const total = report?.daily.reduce((sum, day) => sum + day.count, 0) ?? 0;

  return (
    <>
      <section className="dashboard-panel" aria-labelledby="dashboard-analytics-daily">
        <div className="dashboard-panel-header dashboard-analytics-header">
          <h2 id="dashboard-analytics-daily">Заявки по дням</h2>
          <div className="dashboard-section-tabs" role="group" aria-label="Период">
            {analyticsPeriods.map((days) => (
              <button key={days} type="button" className="dashboard-button" aria-pressed={period === days}
                onClick={() => { if (days !== period) { setResult(undefined); setPeriod(days); } }}>
                {days} дней
              </button>
            ))}
          </div>
        </div>
        {report === undefined && <p className="dashboard-panel-message" role="status">Загружаем аналитику…</p>}
        {report === null && <p className="dashboard-panel-message dashboard-error" role="alert">Не удалось получить аналитику.</p>}
        {report && <DailyLeadsChart daily={report.daily} />}
      </section>
      {report && (
        <>
          <div className="dashboard-analytics-columns">
            <section className="dashboard-panel" aria-labelledby="dashboard-analytics-sources">
              <div className="dashboard-panel-header"><h2 id="dashboard-analytics-sources">Источники</h2></div>
              {total === 0 ? <p className="dashboard-panel-message">За этот период заявок нет.</p> : (
                <ul className="dashboard-analytics-sources">
                  {report.sources.map(({ source, count }) => (
                    <li key={source}>
                      <span>{sourceLabel(source)}</span><strong>{count}</strong>
                      <progress value={count} max={total} aria-label={sourceLabel(source) + ', доля заявок'} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="dashboard-panel" aria-labelledby="dashboard-analytics-campaigns">
              <div className="dashboard-panel-header"><h2 id="dashboard-analytics-campaigns">Кампании</h2></div>
              {report.campaigns.length === 0 ? <p className="dashboard-panel-message">За этот период заявок нет.</p> : (
                <table className="dashboard-analytics-table" aria-labelledby="dashboard-analytics-campaigns">
                  <thead><tr><th>Кампания</th><th>Заявки</th><th>Дошли до договора</th></tr></thead>
                  <tbody>{report.campaigns.map(({ campaign, count, contracts }) => (
                    <tr key={campaign === null ? 'missing' : 'campaign:' + campaign}>
                      <th scope="row">{campaign ?? 'Без метки'}</th><td>{count}</td><td>{contracts}</td>
                    </tr>
                  ))}</tbody>
                </table>
              )}
            </section>
          </div>
          <section className="dashboard-panel" aria-labelledby="dashboard-analytics-funnel">
            <div className="dashboard-panel-header"><h2 id="dashboard-analytics-funnel">Воронка</h2></div>
            <p className="dashboard-panel-message">
              Переход — доля заявок предыдущего этапа, дошедших до следующего. Откаты не уменьшают число дошедших.
            </p>
            <ol className="dashboard-analytics-funnel">
              {report.funnel.map(({ status, count, reached, conversion }) => (
                <li key={status} data-status={status}>
                  <LeadStatusBadge status={status} />
                  <dl>
                    <div><dt>Сейчас на этапе</dt><dd>{count}</dd></div>
                    <div><dt>Дошли до этапа</dt><dd>{reached}</dd></div>
                    {status !== 'new' && <div><dt>Переход</dt><dd>{conversion === null ? '—' : analyticsPercent.format(conversion / 100)}</dd></div>}
                  </dl>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}
    </>
  );
}

export default function Dashboard() {
  const [user, setUser] = useState<DashboardProfile | null>(null);
  const [error, setError] = useState(false);
  const [section, setSection] = useState<DashboardSection>('leads');
  const [pendingTheme, setPendingTheme] = useState<DashboardTheme | null>(null);
  const [themeError, setThemeError] = useState(false);
  const token = window.localStorage.getItem('token');
  const theme = pendingTheme ?? user?.dashboard_theme ?? 'light';
  const darkTheme = theme === 'dark';

  useEffect(() => {
    if (!token) {
      leaveDashboard();
      return;
    }
    if (pendingTheme) return;
    let controller: AbortController | undefined;
    function loadProfile() {
      if (!token) return;
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      void requestDashboard<DashboardProfile>('/api/users/me', token, { signal })
        .then((profile) => { if (!signal.aborted) { setUser(profile); setError(false); } })
        .catch(() => { if (!signal.aborted) setError(true); });
    }
    loadProfile();
    window.addEventListener('focus', loadProfile);
    return () => {
      controller?.abort();
      window.removeEventListener('focus', loadProfile);
    };
  }, [token, pendingTheme]);

  async function toggleTheme() {
    if (!token || !user || pendingTheme) return;
    const nextTheme = darkTheme ? 'light' : 'dark';
    setPendingTheme(nextTheme);
    setThemeError(false);
    try {
      const saved = await requestDashboard<Pick<DashboardProfile, 'dashboard_theme'>>('/api/users/me/theme', token, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dashboard_theme: nextTheme }),
        keepalive: true,
      });
      setUser((profile) => profile && { ...profile, dashboard_theme: saved.dashboard_theme });
    } catch {
      setThemeError(true);
    } finally {
      setPendingTheme(null);
    }
  }

  const canManage = user?.role === 'admin' || user?.role === 'manager';
  const canView = canManage || user?.role === 'accountant';
  const isAdmin = user?.role === 'admin';
  const visibleSection = isAdmin || (canManage && section === 'analytics') ? section : 'leads';

  return (
    <div className="dashboard" data-theme={theme} data-section={canView ? visibleSection : undefined}>
      <header className="dashboard-header">
        <div className="dashboard-container dashboard-header-content">
          <div>
            <h1>{user?.name || 'Дашборд'}</h1>
            {user && <p>{roleLabels[user.role] ?? user.role}</p>}
          </div>
          {token && (
            <div className="dashboard-header-actions">
              <button
                className="dashboard-theme-switch"
                type="button"
                role="switch"
                aria-label="Тёмная тема"
                aria-checked={darkTheme}
                title="Тёмная тема"
                disabled={!user || pendingTheme !== null}
                onClick={() => void toggleTheme()}
              >
                <span className="dashboard-theme-track" aria-hidden="true">
                  <span className="dashboard-theme-thumb">{darkTheme ? '☾' : '☀︎'}</span>
                </span>
              </button>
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
            </div>
          )}
        </div>
      </header>
      <main className="dashboard-container dashboard-content">
        {canManage && <DashboardNavigation section={visibleSection} isAdmin={isAdmin} onSelect={setSection} />}
        {!user && !error && <p className="dashboard-message" role="status">Загружаем профиль…</p>}
        {error && <p className="dashboard-message dashboard-error" role="alert">Не удалось загрузить профиль.</p>}
        {themeError && <p className="dashboard-message dashboard-error" role="alert">Не удалось сохранить тему. Попробуйте ещё раз.</p>}
        {user && token && canView && (
          <div
            className="dashboard-section-panel"
            id={canManage ? 'dashboard-section-panel' : undefined}
            role={canManage ? 'tabpanel' : undefined}
            aria-labelledby={canManage ? `dashboard-tab-${visibleSection}` : undefined}
            tabIndex={canManage ? 0 : undefined}
          >
            {isAdmin && visibleSection === 'overview' && (
              <section className="dashboard-panel" aria-labelledby="dashboard-overview-heading">
                <div className="dashboard-panel-header"><h2 id="dashboard-overview-heading">Обзор</h2></div>
                <p className="dashboard-panel-message">Раздел в разработке.</p>
              </section>
            )}
            {isAdmin && visibleSection === 'users' && (
              <UsersPanel token={token} currentUserId={user.id} onCurrentUserChanged={(updated) => {
                setUser((profile) => profile && { ...profile, ...updated });
              }} />
            )}
            {isAdmin && visibleSection === 'ai' && <AIAdminPanel token={token} />}
            {canManage && visibleSection === 'analytics' && <AnalyticsPanel token={token} />}
            {visibleSection === 'leads' && <LeadsWorkspace key={user.id + ':' + user.role} token={token} canManage={canManage} canDelete={isAdmin} />}
          </div>
        )}
        {user?.role === 'referral' && <p className="dashboard-message">Личный кабинет партнёра — скоро</p>}
        {user && !canView && user.role !== 'referral' && (
          <p className="dashboard-message">Дашборд недоступен для этой роли.</p>
        )}
      </main>
    </div>
  );
}
