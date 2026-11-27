import { useEffect, useState } from 'react';
import './DashboardPages.css';

interface DashboardUser {
  name: string;
  role: string;
}

export default function Dashboard() {
  const [user, setUser] = useState<DashboardUser | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const token = window.localStorage.getItem('token');
    if (!token) {
      window.location.replace('/login');
      return;
    }

    async function loadProfile() {
      try {
        const response = await fetch('/api/users/me', {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;

        if (response.status === 401) {
          window.localStorage.removeItem('token');
          window.location.replace('/login');
          return;
        }
        if (!response.ok) {
          throw new Error('Profile request failed');
        }
        const profile = await response.json();
        if (!controller.signal.aborted) {
          setUser({ name: profile.name, role: profile.role });
        }
      } catch {
        if (!controller.signal.aborted) {
          setError('Не удалось загрузить профиль. Обновите страницу.');
        }
      }
    }

    void loadProfile();
    return () => controller.abort();
  }, []);

  return (
    <main className="account-page">
      <div className="account-panel">
        <h1>{user?.name ?? 'Дашборд'}</h1>
        {user && (
          <>
            <p>Роль: {user.role}</p>
            <p className="account-placeholder">Дашборд в разработке</p>
          </>
        )}
        {!user && !error && <p role="status">Загружаем профиль…</p>}
        {error && <p className="account-error" role="alert">{error}</p>}
      </div>
    </main>
  );
}
