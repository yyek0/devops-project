import { requestDashboard } from '../../../api/dashboard';
import type {
  DashboardSummary, Lead, LeadComment, LeadDraft, LeadEvent, LeadListQuery, LeadPage, LeadPatch, LeadTask, manualSources,
} from './leadModel';

type LeadResult = { status: 'success'; data: Lead };
type ManualLead = LeadDraft & { source: keyof typeof manualSources };
type PhoneMatch = Pick<Lead, 'id' | 'name'>;

const jsonHeaders = { 'Content-Type': 'application/json' };

export function getLeads(token: string, query: LeadListQuery, limit: number, signal: AbortSignal) {
  const params = new URLSearchParams({ view: 'page', limit: String(limit), offset: String(query.offset), sort: query.sort });
  if (query.text) params.set('q', query.text);
  if (query.status) params.set('status', query.status);
  if (query.source) params.set('source', query.source);
  if (query.dateFrom) params.set('date_from', query.dateFrom);
  if (query.dateTo) params.set('date_to', query.dateTo);
  return requestDashboard<LeadPage>('/api/leads?' + params, token, { signal });
}

export function getLead(token: string, leadId: number, signal: AbortSignal) {
  return requestDashboard<Lead>('/api/leads?id=' + leadId, token, { signal });
}

export function getLeadOverview(token: string, signal: AbortSignal) {
  return requestDashboard<DashboardSummary>('/api/leads?view=overview', token, { signal });
}

export function checkLeadPhone(token: string, phone: string, signal: AbortSignal) {
  return requestDashboard<PhoneMatch[] | null>('/api/leads/check-phone?' + new URLSearchParams({ phone }), token, { signal });
}

export function createManualLead(token: string, input: ManualLead) {
  return requestDashboard<LeadResult>('/api/leads/manual', token, {
    method: 'POST',
    headers: jsonHeaders,
    body: JSON.stringify(input),
  });
}

export function patchLead(token: string, leadId: number, patch: LeadPatch) {
  return requestDashboard<LeadResult>('/api/leads?id=' + leadId, token, {
    method: 'PATCH',
    headers: jsonHeaders,
    body: JSON.stringify(patch),
  });
}

export function deleteLead(token: string, leadId: number) {
  return requestDashboard<{ status: 'success' }>('/api/leads?id=' + leadId, token, { method: 'DELETE' });
}

export function getLeadTasks(token: string, leadId: number, signal: AbortSignal) {
  return requestDashboard<LeadTask[]>('/api/tasks?lead_id=' + leadId, token, { signal });
}

export function createLeadTask(token: string, leadId: number, text: string, dueAt: string | null) {
  return requestDashboard<LeadTask>('/api/tasks', token, {
    method: 'POST',
    headers: jsonHeaders,
    body: JSON.stringify({ lead_id: leadId, text, due_at: dueAt }),
  });
}

export function setLeadTaskDone(token: string, taskId: number, done: boolean) {
  return requestDashboard<{ status: 'success' }>('/api/tasks?id=' + taskId, token, {
    method: 'PATCH',
    headers: jsonHeaders,
    body: JSON.stringify({ done }),
  });
}

export function deleteLeadTask(token: string, taskId: number) {
  return requestDashboard<{ status: 'success' }>('/api/tasks?id=' + taskId, token, { method: 'DELETE' });
}

export function getLeadComments(token: string, leadId: number, signal: AbortSignal) {
  return requestDashboard<LeadComment[]>('/api/leads/comments?lead_id=' + leadId, token, { signal });
}

export function addLeadComment(token: string, leadId: number, text: string) {
  return requestDashboard<LeadComment>('/api/leads/comments?lead_id=' + leadId, token, {
    method: 'POST',
    headers: jsonHeaders,
    body: JSON.stringify({ text }),
  });
}

export function getLeadEvents(token: string, leadId: number, signal: AbortSignal) {
  return requestDashboard<LeadEvent[]>('/api/leads/events?lead_id=' + leadId, token, { signal });
}
