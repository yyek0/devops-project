export const statusLabels = {
  new: 'Новая',
  contacted: 'Связались',
  estimate: 'Расчёт',
  contract: 'Договор',
  building: 'Строим',
  done: 'Готово',
} as const;

export type LeadStatus = keyof typeof statusLabels;

export const stages = Object.keys(statusLabels) as LeadStatus[];

export const transitions: Record<LeadStatus, readonly LeadStatus[]> = {
  new: ['contacted'],
  contacted: ['estimate', 'new'],
  estimate: ['contract', 'contacted'],
  contract: ['building', 'estimate'],
  building: ['done', 'contract'],
  done: ['building'],
};

export const manualSources = {
  phone: 'Звонок', whatsapp: 'WhatsApp', office: 'Офис', avito: 'Авито', vk: 'VK', other: 'Другое',
} as const;

const sourceLabels: Record<string, string> = {
  site: 'Сайт', yandex_ads: 'Яндекс Директ', ads: 'Реклама', ...manualSources,
};

export const attributionLabels = {
  utm_source: 'Источник (utm_source)',
  utm_medium: 'Канал (utm_medium)',
  utm_campaign: 'Кампания (utm_campaign)',
  utm_content: 'Объявление (utm_content)',
  utm_term: 'Ключевая фраза (utm_term)',
  yclid: 'Клик Яндекс Директа (yclid)',
  referrer: 'Страница перехода',
  landing_page: 'Страница входа',
};

export type AttributionField = keyof typeof attributionLabels;

export function sourceLabel(source?: string) {
  if (!source) return 'Сайт';
  const key = source.toLowerCase();
  return Object.hasOwn(sourceLabels, key) ? sourceLabels[key] : source;
}

export interface Lead extends Partial<Record<AttributionField, string>> {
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

export interface LeadTask {
  id: number;
  text: string;
  due_at: string | null;
  done: boolean;
}

export interface UpcomingLeadTask {
  id: number;
  lead_id: number;
  lead_name: string;
  text: string;
  due_at: string;
}

export interface DashboardSummary {
  total: number;
  today: number;
  statuses: Partial<Record<LeadStatus, number>>;
  upcoming: UpcomingLeadTask[];
}

export interface LeadListQuery {
  text: string;
  status: LeadStatus | '';
  source: string;
  dateFrom: string;
  dateTo: string;
  sort: LeadSort;
  offset: number;
}

export const leadSortLabels = { newest: 'Сначала новые', oldest: 'Сначала ранние', name: 'По имени' } as const;
export type LeadSort = keyof typeof leadSortLabels;

export interface LeadPage {
  items: Lead[] | null;
  total: number;
  sources: string[] | null;
}

export type LeadDraft = { name: string; phone: string; project: string };
export type LeadPatch = Partial<LeadDraft & { status: LeadStatus; pinned: boolean }>;

export interface LeadComment {
  id: number;
  author: string;
  text: string;
  created_at: string;
}

export interface LeadEvent {
  id: number;
  actor_name: string;
  action: string;
  old_value: string | null;
  new_value: string | null;
  created_at: string;
}

export function isLeadStatus(status: string): status is LeadStatus {
  return Object.hasOwn(statusLabels, status);
}

export function leadTime(lead: Lead) {
  return Date.parse(lead.created_at || lead.time || '');
}

export function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0] ?? '').join('').toLocaleUpperCase('ru') || '—';
}
