import { useState, type FormEvent } from 'react';
import { CalendarDays, Trash2 } from 'lucide-react';
import { deadlineFormat, formatDate } from '../formatDate';
import { createLeadTask, deleteLeadTask, setLeadTaskDone } from './leadApi';
import type { LeadTask } from './leadModel';

export default function LeadTasks({ tasks, token, leadId, creating, busy, onCancel, onChanged, mutate }: {
  tasks: LeadTask[] | null | undefined;
  token: string;
  leadId: number;
  creating: boolean;
  busy: boolean;
  onCancel: () => void;
  onChanged: () => void;
  mutate: (action: () => Promise<void>, showError: (message: string) => void) => Promise<void>;
}) {
  const [text, setText] = useState('');
  const [due, setDue] = useState('');
  const [error, setError] = useState('');
  const [confirmId, setConfirmId] = useState<number | null>(null);

  function submitTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!text.trim()) return;
    void mutate(async () => {
      const dueAt = due ? new Date(due + ':00+05:00').toISOString() : null;
      await createLeadTask(token, leadId, text.trim(), dueAt);
      setText('');
      setDue('');
      onCancel();
      onChanged();
    }, setError);
  }

  return (
    <>
      {creating && (
        <form className="dashboard-card-form lead-task-form" aria-label="Новая задача" onSubmit={submitTask}>
          <label>Текст задачи<input required autoFocus value={text} onChange={(event) => setText(event.target.value)} disabled={busy} /></label>
          <label>Срок (Екатеринбург)<input type="datetime-local" value={due} onInput={(event) => setDue(event.currentTarget.value)} disabled={busy} /></label>
          <div className="dashboard-card-actions">
            <button type="submit" className="dashboard-button dashboard-button-primary leads-compact-button" disabled={busy || !text.trim()}>
              Добавить задачу
            </button>
            <button type="button" className="dashboard-button leads-compact-button" disabled={busy} onClick={onCancel}>Отмена</button>
          </div>
        </form>
      )}
      {error && <p className="dashboard-error" role="alert">{error}</p>}
      {tasks === undefined && <p className="dashboard-help" role="status">Загружаем задачи…</p>}
      {tasks === null && <p className="dashboard-error" role="alert">Не удалось загрузить задачи.</p>}
      {tasks?.length === 0 && <p className="dashboard-help">Задач нет.</p>}
      {tasks && tasks.length > 0 && (
        <ul className="lead-task-list">
          {tasks.map((task) => (
            <li key={task.id}>
              <label className="lead-task-text" data-done={task.done}>
                <input type="checkbox" checked={task.done} disabled={busy} onChange={(event) => {
                  const done = event.currentTarget.checked;
                  void mutate(async () => {
                    await setLeadTaskDone(token, task.id, done);
                    onChanged();
                  }, setError);
                }} />
                <span>{task.text}</span>
              </label>
              <span className="lead-task-date">
                {task.due_at && <><CalendarDays size={13} aria-hidden="true" /><time dateTime={task.due_at}>{formatDate(Date.parse(task.due_at), deadlineFormat)}</time></>}
              </span>
              <button type="button" className="leads-icon-button" title="Удалить задачу" aria-label={`Удалить задачу «${task.text}»`}
                disabled={busy} onClick={() => { setError(''); setConfirmId(task.id); }}><Trash2 size={15} aria-hidden="true" /></button>
              {confirmId === task.id && (
                <div className="lead-task-confirm">
                  <span>Удалить задачу?</span>
                  <button type="button" className="dashboard-button dashboard-button-danger leads-compact-button" disabled={busy}
                    onClick={() => void mutate(async () => {
                      await deleteLeadTask(token, task.id);
                      setConfirmId(null);
                      onChanged();
                    }, setError)}>Удалить</button>
                  <button type="button" className="dashboard-button leads-compact-button" disabled={busy}
                    onClick={() => setConfirmId(null)}>Отмена</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
