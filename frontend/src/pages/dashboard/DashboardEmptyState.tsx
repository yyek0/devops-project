import type { LucideIcon } from 'lucide-react';

export default function DashboardEmptyState({ icon: Icon, title, description }: {
  icon: LucideIcon;
  title: string;
  description: string;
}) {
  return (
    <div className="dashboard-empty-state">
      <Icon className="dashboard-empty-icon" aria-hidden="true" size={20} strokeWidth={1.6} />
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
  );
}
