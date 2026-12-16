import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { CalendarPlus, Ellipsis, Pencil, Phone, Pin, Trash2 } from 'lucide-react';
import { deadlineFormat, formatDate } from '../formatDate';
import LeadActivity from './LeadActivity';
import LeadHeader from './LeadHeader';
import LeadStatusBadge from './LeadStatusBadge';
import LeadTasks from './LeadTasks';
import { deleteLead, getLeadTasks, patchLead } from './leadApi';
import {
  attributionLabels, isLeadStatus, sourceLabel, stages, statusLabels, transitions,
  type AttributionField, type Lead, type LeadDraft, type LeadPatch, type LeadTask,
} from './leadModel';

const tabs = [
  { id: 'activity', label: 'Активность', manageOnly: false },
  { id: 'tasks', label: 'Задачи', manageOnly: true },
] as const;
type LeadTab = typeof tabs[number]['id'];

export default function LeadDetails({ lead, token, canManage, canDelete, onUpdated, onDeleted, onTasksChanged }: {
  lead: Lead;
  token: string;
  canManage: boolean;
  canDelete: boolean;
  onUpdated: (lead: Lead) => void;
  onDeleted: (id: number) => void;
  onTasksChanged: () => void;
}) {
  const [draft, setDraft] = useState<LeadDraft | null>(null);
  const [activityVersion, setActivityVersion] = useState(0);
  const [tasksVersion, setTasksVersion] = useState(0);
  const [tasks, setTasks] = useState<LeadTask[] | null>();
  const [tab, setTab] = useState<LeadTab>('activity');
  const [creatingTask, setCreatingTask] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const confirmDelete = useRef<HTMLDialogElement>(null);
  const menu = useRef<HTMLDetailsElement>(null);
  const leadId = lead.id;
  const available = isLeadStatus(lead.status) ? transitions[lead.status] : [];
  const visibleTabs = tabs.filter((item) => canManage || !item.manageOnly);
  const stageIndex = isLeadStatus(lead.status) ? stages.indexOf(lead.status) : -1;
  const nextTask = canManage ? tasks?.find((task) => !task.done) : undefined;

  useEffect(() => {
    if (!canManage) return;
    const controller = new AbortController();
    const { signal } = controller;
    void getLeadTasks(token, leadId, signal)
      .then((items) => { if (!signal.aborted) setTasks(items); })
      .catch(() => { if (!signal.aborted) setTasks(null); });
    return () => controller.abort();
  }, [canManage, leadId, tasksVersion, token]);

  async function mutate(action: () => Promise<void>, showError: (message: string) => void = setError) {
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
    const response = await patchLead(token, leadId, patch);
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

  function confirmLeadDeletion() {
    void mutate(async () => {
      await deleteLead(token, leadId);
      confirmDelete.current?.close();
      onDeleted(leadId);
    }, setDeleteError);
  }

  function refreshTasks() {
    setTasksVersion((version) => version + 1);
    setActivityVersion((version) => version + 1);
    onTasksChanged();
  }

  function moveTabFocus(event: KeyboardEvent<HTMLDivElement>) {
    const index = visibleTabs.findIndex((item) => item.id === tab);
    let next: number;
    switch (event.key) {
      case 'ArrowLeft': next = (index + visibleTabs.length - 1) % visibleTabs.length; break;
      case 'ArrowRight': next = (index + 1) % visibleTabs.length; break;
      case 'Home': next = 0; break;
      case 'End': next = visibleTabs.length - 1; break;
      default: return;
    }
    event.preventDefault();
    setTab(visibleTabs[next].id);
    event.currentTarget.querySelectorAll('button')[next]?.focus();
  }

  return (
    <>
      <div className="leads-detail-bar">
        <span>Заявка <strong>№{leadId}</strong></span>
        <div className="lead-detail-tools">
          {canManage ? (
            <button type="button" className="leads-icon-button" aria-label="Закрепление заявки" aria-pressed={lead.pinned}
              title={lead.pinned ? 'Открепить заявку' : 'Закрепить заявку'} disabled={busy}
              onClick={() => void mutate(() => applyPatch({ pinned: !lead.pinned }))}><Pin size={16} aria-hidden="true" /></button>
          ) : lead.pinned && <span className="leads-pin"><Pin size={14} aria-hidden="true" /> Закреплена</span>}
          {canDelete && (
            <details className="lead-context-menu" ref={menu} onKeyDown={(event) => {
              if (event.key !== 'Escape') return;
              event.preventDefault();
              event.currentTarget.open = false;
              event.currentTarget.querySelector('summary')?.focus();
            }}>
              <summary className="leads-icon-button" aria-label="Действия с заявкой" title="Действия с заявкой">
                <Ellipsis size={18} aria-hidden="true" />
              </summary>
              <div className="lead-context-popover">
                <button type="button" className="dashboard-button dashboard-button-danger leads-compact-button" disabled={busy}
                  onClick={() => {
                    setDeleteError('');
                    if (menu.current) menu.current.open = false;
                    confirmDelete.current?.showModal();
                  }}><Trash2 size={15} aria-hidden="true" /> Удалить заявку</button>
              </div>
            </details>
          )}
        </div>
      </div>
      <div className="leads-pane-scroll">
        <div className="lead-detail-content">
          <LeadHeader lead={lead} />
          <div className="lead-quick-actions">
            <a className="dashboard-button leads-compact-button" href={'tel:' + lead.phone}><Phone size={15} aria-hidden="true" /> Позвонить</a>
            {canManage && (
              <>
                <button className="dashboard-button leads-compact-button" type="button" disabled={busy}
                  onClick={() => { setTab('tasks'); setCreatingTask(true); }}><CalendarPlus size={16} aria-hidden="true" /> Создать задачу</button>
                <button className="dashboard-button leads-compact-button" type="button" disabled={busy || draft !== null}
                  onClick={startEdit}><Pencil size={14} aria-hidden="true" /> Редактировать</button>
              </>
            )}
          </div>
          {error && <p className="dashboard-error" role="alert">{error}</p>}
          <section className="lead-pipeline" aria-label="Статус заявки">
            <div className="lead-pipeline-heading">
              <h3>Статус</h3>
              <LeadStatusBadge status={lead.status} variant="dot" />
              {canManage && available.length > 0 && (
                <select aria-label="Сменить статус" value="" disabled={busy} onChange={(event) => {
                  const value = event.target.value;
                  if (isLeadStatus(value)) void mutate(() => applyPatch({ status: value }));
                }}>
                  <option value="" disabled>Сменить статус</option>
                  {available.map((status) => <option value={status} key={status}>{statusLabels[status]}</option>)}
                </select>
              )}
            </div>
            <ol className="lead-pipeline-track" aria-label="Этапы сделки">
              {stages.map((status, index) => (
                <li key={status} data-status={status} data-reached={index <= stageIndex}
                  aria-current={index === stageIndex ? 'step' : undefined}><span />{statusLabels[status]}</li>
              ))}
            </ol>
          </section>

          {draft ? (
            <form className="dashboard-card-form lead-edit-form" aria-label="Редактирование заявки" onSubmit={saveEdit}>
              <label>Имя<input required autoFocus value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} disabled={busy} /></label>
              <label>Телефон<input required type="tel" value={draft.phone} onChange={(event) => setDraft({ ...draft, phone: event.target.value })} disabled={busy} /></label>
              <label>Проект<input value={draft.project} onChange={(event) => setDraft({ ...draft, project: event.target.value })} disabled={busy} /></label>
              <div className="dashboard-card-actions">
                <button className="dashboard-button dashboard-button-primary leads-compact-button" type="submit" disabled={busy}>Сохранить</button>
                <button className="dashboard-button leads-compact-button" type="button" disabled={busy}
                  onClick={() => { setDraft(null); setError(''); }}>Отмена</button>
              </div>
            </form>
          ) : (
            <dl className="lead-facts">
              <div><dt>Проект</dt><dd>{lead.project || '—'}</dd></div>
              <div><dt>Источник</dt><dd>{sourceLabel(lead.source)}</dd></div>
            </dl>
          )}
          {(Object.keys(attributionLabels) as AttributionField[]).some((field) => lead[field]) && (
            <details className="lead-attribution">
              <summary>Рекламные метки</summary>
              <dl className="lead-facts">
                {(Object.keys(attributionLabels) as AttributionField[]).map((field) => lead[field] && (
                  <div key={field}><dt>{attributionLabels[field]}</dt><dd>{lead[field]}</dd></div>
                ))}
              </dl>
            </details>
          )}

          {nextTask && (
            <section className="lead-next-action" aria-labelledby="lead-next-action-title">
              <CalendarPlus size={17} aria-hidden="true" />
              <div>
                <h3 id="lead-next-action-title">Следующее действие</h3>
                <p>{nextTask.text}</p>
              </div>
              {nextTask.due_at && <time dateTime={nextTask.due_at}>{formatDate(Date.parse(nextTask.due_at), deadlineFormat)}</time>}
            </section>
          )}

          <div className="lead-work-tabs" role="tablist" aria-label="Работа с заявкой" onKeyDown={moveTabFocus}>
            {visibleTabs.map((item) => (
              <button type="button" key={item.id} id={`lead-tab-${item.id}`} role="tab" aria-selected={tab === item.id}
                tabIndex={tab === item.id ? 0 : -1} aria-controls={`lead-tab-panel-${item.id}`} onClick={() => setTab(item.id)}>
                {item.label}{item.id === 'tasks' && tasks && <span>{tasks.length}</span>}
              </button>
            ))}
          </div>
          <div className="lead-work-panel" id="lead-tab-panel-activity" role="tabpanel" aria-labelledby="lead-tab-activity" hidden={tab !== 'activity'}>
            <LeadActivity leadId={leadId} token={token} canManage={canManage} busy={busy} activityVersion={activityVersion} mutate={mutate} />
          </div>
          {canManage && (
            <div className="lead-work-panel" id="lead-tab-panel-tasks" role="tabpanel" aria-labelledby="lead-tab-tasks" hidden={tab !== 'tasks'}>
              <LeadTasks tasks={tasks} token={token} leadId={leadId} creating={creatingTask} busy={busy}
                onCancel={() => setCreatingTask(false)} onChanged={refreshTasks} mutate={mutate} />
            </div>
          )}
        </div>
      </div>

      {canDelete && (
        <dialog ref={confirmDelete} className="dashboard-delete-dialog" aria-labelledby={'dashboard-delete-' + leadId}
          onCancel={(event) => { if (busy) event.preventDefault(); }}
          onClose={() => menu.current?.querySelector('summary')?.focus()}>
          <h3 id={'dashboard-delete-' + leadId}>Удалить заявку №{leadId}?</h3>
          <p>Заявка, её задачи, комментарии и история будут удалены.</p>
          {deleteError && <p className="dashboard-error" role="alert">{deleteError}</p>}
          <div className="dashboard-card-actions">
            <button className="dashboard-button" type="button" autoFocus disabled={busy} onClick={() => confirmDelete.current?.close()}>Отмена</button>
            <button className="dashboard-button dashboard-button-danger" type="button" disabled={busy} onClick={confirmLeadDeletion}>Удалить заявку</button>
          </div>
        </dialog>
      )}
    </>
  );
}
