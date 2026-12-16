export function leaveDashboard() {
  window.localStorage.removeItem('token');
  window.location.replace('/login');
}

export class DashboardRequestError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function requestDashboard<T>(path: string, token: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Authorization', 'Bearer ' + token);
  const response = await fetch(path, { ...options, headers });

  if (response.status === 401 && !options.signal?.aborted && window.localStorage.getItem('token') === token) {
    leaveDashboard();
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { message?: unknown } | null;
    throw new DashboardRequestError(typeof body?.message === 'string' ? body.message : 'Не удалось выполнить запрос.', response.status);
  }
  return response.json();
}
