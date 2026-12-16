import { useEffect, useState, type FormEvent } from 'react';
import { Send } from 'lucide-react';
import { deadlineFormat, formatDate } from '../formatDate';
import { addLeadComment, getLeadComments, getLeadEvents } from './leadApi';
import { initials, isLeadStatus, sourceLabel, statusLabels, type LeadComment, type LeadEvent } from './leadModel';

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

function eventValue(action: string, value: string | null) {
  if (!value) return '—';
  if (action === 'lead_created') return sourceLabel(value);
  if (action === 'status_changed' && isLeadStatus(value)) return statusLabels[value];
  if (action === 'pinned_changed') return value === 'true' ? 'Закреплена' : 'Не закреплена';
  return value;
}

export default function LeadActivity({ leadId, token, canManage, busy, activityVersion, mutate }: {
  leadId: number;
  token: string;
  canManage: boolean;
  busy: boolean;
  activityVersion: number;
  mutate: (action: () => Promise<void>, showError: (message: string) => void) => Promise<void>;
}) {
  const [comments, setComments] = useState<LeadComment[] | null>();
  const [commentText, setCommentText] = useState('');
  const [commentError, setCommentError] = useState('');
  const [commentsVersion, setCommentsVersion] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState<LeadEvent[] | null>();

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void getLeadComments(token, leadId, signal)
      .then((items) => { if (!signal.aborted) setComments(items); })
      .catch(() => { if (!signal.aborted) setComments(null); });
    return () => controller.abort();
  }, [leadId, token, commentsVersion]);

  useEffect(() => {
    if (!historyOpen) return;
    const controller = new AbortController();
    const { signal } = controller;
    void getLeadEvents(token, leadId, signal)
      .then((items) => { if (!signal.aborted) setHistory(items); })
      .catch(() => { if (!signal.aborted) setHistory(null); });
    return () => controller.abort();
  }, [leadId, token, historyOpen, activityVersion, commentsVersion]);

  function addComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = commentText.trim();
    if (!text) return;
    void mutate(async () => {
      await addLeadComment(token, leadId, text);
      setCommentText('');
      setCommentsVersion((version) => version + 1);
    }, setCommentError);
  }

  return (
    <>
      <h3 className="lead-activity-heading">Комментарии</h3>
      {comments === undefined && <p className="dashboard-help" role="status">Загружаем комментарии…</p>}
      {comments === null && <p className="dashboard-error" role="alert">Не удалось загрузить комментарии.</p>}
      {comments?.length === 0 && <p className="dashboard-help">Комментариев пока нет.</p>}
      {comments && comments.length > 0 && (
        <ol className="lead-comments">
          {comments.map((comment) => (
            <li key={comment.id}>
              <span className="lead-avatar" aria-hidden="true">{initials(comment.author)}</span>
              <div>
                <div className="lead-comment-meta">
                  <strong>{comment.author || 'Автор неизвестен'}</strong>
                  <time dateTime={comment.created_at}>{formatDate(Date.parse(comment.created_at), deadlineFormat)}</time>
                </div>
                <p>{comment.text}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
      {canManage && (
        <form className="lead-comment-form" onSubmit={addComment}>
          <div className="lead-comment-input" data-content={commentText}>
            <textarea rows={1} maxLength={4000} value={commentText} placeholder="Написать комментарий…"
              aria-label="Новый комментарий" aria-keyshortcuts="Control+Enter Meta+Enter" disabled={busy}
              onChange={(event) => setCommentText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey) || event.nativeEvent.isComposing) return;
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }} />
          </div>
          <button className="dashboard-button dashboard-button-primary leads-compact-button lead-comment-send" type="submit"
            title="Отправить комментарий (Ctrl/⌘ + Enter)" aria-label="Отправить комментарий" disabled={busy || !commentText.trim()}>
            <Send size={15} aria-hidden="true" />
          </button>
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
    </>
  );
}
