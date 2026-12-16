import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { deadlineFormat, formatDate } from '../formatDate';
import { initials, leadTime, type Lead } from './leadModel';

export default function LeadHeader({ lead }: { lead: Lead }) {
  const [copied, setCopied] = useState('');
  const [copyError, setCopyError] = useState(false);

  async function copyPhone() {
    try {
      await navigator.clipboard.writeText(lead.phone);
      setCopied(lead.phone);
      setCopyError(false);
    } catch {
      setCopied('');
      setCopyError(true);
    }
  }

  return (
    <header className="lead-client-header">
      <span className="lead-avatar" aria-hidden="true">{initials(lead.name)}</span>
      <div className="lead-client-info">
        <h2>{lead.name}</h2>
        <div className="lead-client-meta">
          <span>
            <a href={'tel:' + lead.phone}>{lead.phone}</a>
            <button type="button" className="leads-icon-button" onClick={() => void copyPhone()}
              title={copied === lead.phone ? 'Номер скопирован' : 'Копировать телефон'}
              aria-label={copied === lead.phone ? 'Номер скопирован' : 'Копировать телефон'}>
              {copied === lead.phone ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
            </button>
          </span>
          <time dateTime={lead.created_at || lead.time}>{formatDate(leadTime(lead), deadlineFormat)}</time>
        </div>
        {copyError && <p className="dashboard-error" role="alert">Не удалось скопировать телефон.</p>}
        {copied === lead.phone && <span className="leads-sr-only" role="status">Номер скопирован</span>}
      </div>
    </header>
  );
}
