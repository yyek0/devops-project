import { isLeadStatus, statusLabels } from './leadModel';

export default function LeadStatusBadge({ status, variant = 'badge' }: { status: string; variant?: 'badge' | 'dot' }) {
  if (variant === 'dot') {
    return (
      <span className="lead-status" data-status={isLeadStatus(status) ? status : undefined}>
        <span className="lead-status-dot" aria-hidden="true" />
        {isLeadStatus(status) ? statusLabels[status] : 'Неизвестен'}
      </span>
    );
  }
  return isLeadStatus(status)
    ? <span className="dashboard-badge" data-status={status}>{statusLabels[status]}</span>
    : <span className="dashboard-badge" data-status="new">Неизвестен</span>;
}
