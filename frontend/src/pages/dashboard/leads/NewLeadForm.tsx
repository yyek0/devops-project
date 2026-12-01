import { useEffect, useState, type FormEvent, type KeyboardEvent } from 'react';
import { checkLeadPhone, createManualLead } from './leadApi';
import { manualSources, type Lead } from './leadModel';

function formatPhoneDigits(digits: string) {
  return [digits.slice(0, 3), digits.slice(3, 6), digits.slice(6, 8), digits.slice(8, 10)].filter(Boolean).join(' ');
}

function skipPhoneSeparator(event: KeyboardEvent<HTMLInputElement>) {
  const input = event.currentTarget;
  const caret = input.selectionStart;
  if (caret === null || caret !== input.selectionEnd) return;
  if (event.key === 'Backspace' && input.value[caret - 1] === ' ') input.setSelectionRange(caret - 1, caret - 1);
  if (event.key === 'Delete' && input.value[caret] === ' ') input.setSelectionRange(caret + 1, caret + 1);
}

interface DuplicateCheck {
  phone: string;
  matches: { id: number; name: string }[] | null;
}

export default function NewLeadForm({ token, onCancel, onCreated }: { token: string; onCancel: () => void; onCreated: (lead: Lead) => void }) {
  const [digits, setDigits] = useState('');
  const [duplicateCheck, setDuplicateCheck] = useState<DuplicateCheck>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const phone = /^9[0-9]{9}$/.test(digits) ? '+7' + digits : '';
  const check = duplicateCheck?.phone === phone ? duplicateCheck : undefined;

  useEffect(() => {
    if (!phone) return;
    const controller = new AbortController();
    const { signal } = controller;
    void checkLeadPhone(token, phone, signal)
      .then((matches) => { if (!signal.aborted) setDuplicateCheck({ phone, matches: matches ?? [] }); })
      .catch(() => { if (!signal.aborted) setDuplicateCheck({ phone, matches: null }); });
    return () => controller.abort();
  }, [phone, token]);

  function updatePhone(input: HTMLInputElement) {
    const allDigits = input.value.replace(/\D/g, '');
    const prefixLength = /^[78]9[0-9]{9}$/.test(allDigits) ? 1 : 0;
    const next = allDigits.slice(prefixLength, prefixLength + 10);
    if (next && !next.startsWith('9')) return;
    const formatted = formatPhoneDigits(next);
    if (formatted !== input.value) {
      const before = input.value.slice(0, input.selectionStart ?? input.value.length).replace(/\D/g, '').length;
      const caret = formatPhoneDigits(next.slice(0, Math.max(0, before - prefixLength))).length;
      input.value = formatted;
      input.setSelectionRange(caret, caret);
    }
    setDigits(next);
  }

  async function submitLead(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !phone) return;
    const form = new FormData(event.currentTarget);
    const source = form.get('source');
    if (typeof source !== 'string' || !Object.hasOwn(manualSources, source)) {
      setError('Выберите источник заявки');
      return;
    }
    setPending(true);
    setError('');
    try {
      const result = await createManualLead(token, {
        name: String(form.get('name') ?? ''),
        phone,
        project: String(form.get('project') ?? ''),
        source: source as keyof typeof manualSources,
      });
      onCreated(result.data);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Не удалось создать заявку.');
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="dashboard-card-form dashboard-new-lead" aria-label="Новая заявка" onSubmit={submitLead}>
      <label>Имя<input name="name" minLength={2} maxLength={20} autoFocus required disabled={pending} /></label>
      <label>
        Телефон
        <span className="dashboard-phone-input">
          <span aria-hidden="true">+7</span>
          <input name="phone" type="tel" inputMode="numeric" autoComplete="tel-national" pattern="9[0-9]{2} [0-9]{3} [0-9]{2} [0-9]{2}"
            title="Введите 10 цифр, начиная с 9" value={formatPhoneDigits(digits)} onChange={(event) => updatePhone(event.currentTarget)}
            onKeyDown={skipPhoneSeparator} required disabled={pending} />
        </span>
      </label>
      <label>Проект<input name="project" maxLength={100} disabled={pending} /></label>
      <label>
        Источник
        <select name="source" defaultValue="phone" disabled={pending}>
          {Object.entries(manualSources).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <div className="dashboard-duplicate" aria-live="polite">
        {check?.matches === null && <p>Не удалось проверить номер телефона.</p>}
        {check?.matches?.map(({ id, name }) => <p key={id}>Клиент с этим номером уже есть: заявка №{id} ({name})</p>)}
      </div>
      {error && <p className="dashboard-error dashboard-form-error" role="alert">{error}</p>}
      <div className="dashboard-card-actions">
        <button className="dashboard-button dashboard-button-primary" type="submit" disabled={pending || !phone}>Создать заявку</button>
        <button className="dashboard-button" type="button" disabled={pending} onClick={onCancel}>Отмена</button>
      </div>
    </form>
  );
}
