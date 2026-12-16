const storageKey = 'domobeton.attribution';
const lifetime = 30 * 24 * 60 * 60 * 1000;
const tags = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'yclid'] as const;
type Attribution = Partial<Record<typeof tags[number] | 'referrer' | 'landing_page', string>>;
interface Visit {
  fields: Attribution;
  expires: number;
}
let memoryVisit: Visit | undefined;

function savedVisit(): Visit | undefined {
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const visit: Visit = JSON.parse(raw);
      if (visit?.expires > Date.now() && typeof visit.fields?.landing_page === 'string') return visit;
      localStorage.removeItem(storageKey);
    }
  } catch {
    // The current page can still attribute a lead when storage is unavailable.
  }
  return memoryVisit && memoryVisit.expires > Date.now() ? memoryVisit : undefined;
}

export function captureAttribution() {
  const url = new URL(window.location.href);
  if (/^\/(login|dashboard)(\/|$)/i.test(url.pathname)) return;

  const fields: Attribution = {};
  for (const key of tags) {
    const value = url.searchParams.get(key)?.trim();
    if (value) fields[key] = value;
  }
  const previous = savedVisit();
  if (previous) {
    if (!Object.keys(fields).length) return;
    const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    if (previous.fields.landing_page === url.href &&
        (navigation?.type === 'reload' || navigation?.type === 'back_forward')) return;
  }

  fields.landing_page = url.href;
  if (document.referrer) fields.referrer = document.referrer;
  memoryVisit = { fields, expires: Date.now() + lifetime };
  try {
    localStorage.setItem(storageKey, JSON.stringify(memoryVisit));
  } catch {
    // Keep the visit in memory for submissions on this page.
  }
}

export function getAttribution(): Attribution {
  return savedVisit()?.fields ?? {};
}
