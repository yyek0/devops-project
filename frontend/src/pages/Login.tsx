import { useState, type FormEvent } from 'react';
import './DashboardPages.css';

export default function Login() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const phone = String(data.get('phone') ?? '').trim();
    const password = String(data.get('password') ?? '');

    setError('');
    setPending(true);
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, password }),
      });

      if (response.status === 401) {
        setError('Неверный телефон или пароль.');
        return;
      }
      if (response.status === 400) {
        setError('Проверьте телефон и пароль.');
        return;
      }
      if (!response.ok) {
        throw new Error('Login request failed');
      }

      const { token } = await response.json();
      if (typeof token !== 'string' || !token) {
        throw new Error('Missing login token');
      }
      window.localStorage.setItem('token', token);
      window.location.replace('/dashboard');
    } catch {
      setError('Не удалось войти. Попробуйте ещё раз.');
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="account-page">
      <div className="account-panel">
        <h1>Вход</h1>
        <form className="account-form" onSubmit={handleSubmit}>
          <label>
            Телефон
            <input name="phone" type="tel" autoComplete="username" required />
          </label>
          <label>
            Пароль
            <input name="password" type="password" autoComplete="current-password" required />
          </label>
          {error && <p className="account-error" role="alert">{error}</p>}
          <button type="submit" disabled={pending}>
            {pending ? 'Входим…' : 'Войти'}
          </button>
        </form>
      </div>
    </main>
  );
}
