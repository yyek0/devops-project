import { useState, type FormEvent, type KeyboardEvent } from 'react';
import './DashboardPages.css';

const loginStyles = `
  .login-phone {
    display: flex;
    align-items: center;
    padding-left: 12px;
    border: 1px solid #888;
    border-radius: 8px;
    background: var(--surface-color);
  }

  .login-phone:focus-within {
    outline: 2px solid var(--emerald-color);
    outline-offset: 2px;
  }

  .account-form .login-phone input {
    min-width: 0;
    padding-left: 6px;
    border: 0;
    outline: none;
    background: transparent;
  }

  .account-form .login-invite-toggle {
    width: auto;
    min-height: 0;
    margin-top: 6px;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: transparent;
    color: #666;
    font: inherit;
    font-size: 0.8125rem;
  }

  .login-invite-toggle:hover {
    text-decoration: underline;
  }

  .login-invite {
    display: grid;
    grid-template-rows: 0fr;
    opacity: 0;
    transition: grid-template-rows 220ms ease, opacity 220ms ease;
  }

  .login-invite[data-open='true'] {
    grid-template-rows: 1fr;
    opacity: 1;
  }

  .login-invite-inner {
    min-height: 0;
    overflow: hidden;
  }

  .login-invite-inner label {
    margin-top: 12px;
  }

  .account-panel .login-error {
    margin-top: 12px;
  }

  @media (prefers-reduced-motion: reduce) {
    .login-invite { transition: none; }
  }
`;

function formatPhoneDigits(digits: string) {
  return [digits.slice(0, 3), digits.slice(3, 6), digits.slice(6, 8), digits.slice(8, 10)]
    .filter(Boolean)
    .join(' ');
}

export default function Login() {
  const [phoneDigits, setPhoneDigits] = useState('');
  const [initialInviteCode] = useState(() => new URLSearchParams(window.location.search).get('code')?.trim() ?? '');
  const [inviteOpen, setInviteOpen] = useState(Boolean(initialInviteCode));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  function updatePhone(input: HTMLInputElement) {
    const digits = input.value.replace(/\D/g, '').slice(0, 10);
    if (digits && !digits.startsWith('9')) return;

    const formatted = formatPhoneDigits(digits);
    if (input.value !== formatted) {
      const digitsBeforeCaret = input.value.slice(0, input.selectionStart ?? input.value.length)
        .replace(/\D/g, '').length;
      const caret = formatPhoneDigits(digits.slice(0, digitsBeforeCaret)).length;
      input.value = formatted;
      input.setSelectionRange(caret, caret);
    }
    setPhoneDigits(digits);
  }

  function skipPhoneSeparator(event: KeyboardEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const caret = input.selectionStart;
    if (caret === null || caret !== input.selectionEnd) return;

    if (event.key === 'Backspace' && input.value[caret - 1] === ' ') {
      input.setSelectionRange(caret - 1, caret - 1);
    } else if (event.key === 'Delete' && input.value[caret] === ' ') {
      input.setSelectionRange(caret + 1, caret + 1);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const digits = String(data.get('phone') ?? '').replaceAll(' ', '');
    if (!/^9[0-9]{9}$/.test(digits)) {
      setError('Введите 10 цифр номера, начиная с 9.');
      return;
    }
    const phone = `+7${digits}`;
    const name = String(data.get('name') ?? '').trim();
    const password = String(data.get('password') ?? '');
    const inviteCode = String(data.get('invite_code') ?? '').trim();
    const registering = inviteOpen;
    if (registering && (!name || !inviteCode)) {
      setError('Введите имя и код приглашения.');
      return;
    }
    let registered = false;
    let token: unknown;
    const rateLimitMessage = 'Слишком много попыток. Подождите минуту.';

    setError('');
    setPending(true);
    try {
      if (registering) {
        const registration = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, phone, password, invite_code: inviteCode }),
        });
        if (registration.status === 429) {
          setError(rateLimitMessage);
          return;
        }
        const result = await registration.json().catch(() => null);
        if (!registration.ok) {
          setError(typeof result?.message === 'string' && result.message
            ? result.message
            : 'Не удалось зарегистрироваться. Попробуйте ещё раз.');
          return;
        }
        registered = true;
        token = result?.token;
        setInviteOpen(false);
      }

      if (typeof token !== 'string' || !token) {
        const response = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone, password }),
        });

        if (response.status === 429) {
          setError(rateLimitMessage);
          return;
        }
        if (!registered && response.status === 401) {
          setError('Неверный телефон или пароль.');
          return;
        }
        if (!registered && response.status === 400) {
          setError('Проверьте телефон и пароль.');
          return;
        }
        if (!response.ok) {
          throw new Error('Login request failed');
        }

        token = (await response.json()).token;
      }

      if (typeof token !== 'string' || !token) {
        throw new Error('Missing login token');
      }
      window.localStorage.setItem('token', token);
      window.location.replace('/dashboard');
    } catch {
      if (registered) {
        setError('Учётная запись создана. Войдите с теми же данными.');
      } else if (registering) {
        setError('Не удалось зарегистрироваться. Попробуйте ещё раз.');
      } else {
        setError('Не удалось войти. Попробуйте ещё раз.');
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="account-page">
      <style>{loginStyles}</style>
      <div className="account-panel">
        <h1>Вход</h1>
        <form className="account-form" onSubmit={handleSubmit}>
          <div>
            <label>
              Телефон
              <span className="login-phone">
                <span aria-hidden="true" style={{ whiteSpace: 'nowrap' }}>+7</span>
                <input
                  name="phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="username"
                  pattern="9[0-9]{2} [0-9]{3} [0-9]{2} [0-9]{2}"
                  title="Введите 10 цифр, начиная с 9"
                  value={formatPhoneDigits(phoneDigits)}
                  onChange={(event) => updatePhone(event.currentTarget)}
                  onKeyDown={skipPhoneSeparator}
                  required
                />
              </span>
            </label>
            <button
              className="login-invite-toggle"
              type="button"
              aria-expanded={inviteOpen}
              aria-controls="login-invite"
              onClick={() => setInviteOpen((open) => !open)}
            >
              У меня есть код
            </button>
            <div id="login-invite" className="login-invite" data-open={inviteOpen} aria-hidden={!inviteOpen}>
              <div className="login-invite-inner">
                <label>
                  Код приглашения
                  <input name="invite_code" type="text" defaultValue={initialInviteCode} maxLength={32} disabled={!inviteOpen} required={inviteOpen} />
                </label>
                <label>
                  Имя
                  <input name="name" type="text" autoComplete="name" maxLength={255} disabled={!inviteOpen} required={inviteOpen} />
                </label>
              </div>
            </div>
          </div>
          <label>
            Пароль
            <input name="password" type="password" autoComplete={inviteOpen ? 'new-password' : 'current-password'} required />
          </label>
          <button type="submit" disabled={pending}>
            {pending ? 'Подождите…' : inviteOpen ? 'Зарегистрироваться' : 'Войти'}
          </button>
        </form>
        {error && <p className="account-error login-error" role="alert">{error}</p>}
      </div>
    </main>
  );
}
