import { CalendarCheck } from 'lucide-react';
import DashboardEmptyState from '../DashboardEmptyState';
import { deadlineFormat, formatDate } from '../formatDate';
import type { UpcomingLeadTask } from './leadModel';

export default function UpcomingTasks({ tasks, now }: { tasks: UpcomingLeadTask[] | null | undefined; now: number }) {
  return (
    <section className="dashboard-panel" aria-label="Ближайшие задачи" tabIndex={0}>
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
        <DashboardEmptyState
          icon={CalendarCheck}
          title="Нет ближайших задач"
          description="Запланированные задачи будут отображаться здесь"
        />
      )}
      {tasks === null && <p className="dashboard-panel-message dashboard-error" role="alert">Не удалось загрузить задачи.</p>}
    </section>
  );
}
