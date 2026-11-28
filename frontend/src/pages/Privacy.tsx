import type { ReactNode } from 'react';
import { operator } from '../legal/operator';

function OperatorValue({ value }: { value: string }) {
  return value.startsWith('[')
    ? <mark style={{ backgroundColor: '#ffe470', color: 'var(--primary-color)', paddingInline: '0.2em' }}>{value}</mark>
    : <>{value}</>;
}

export function OperatorEmail() {
  return operator.email.startsWith('[')
    ? <OperatorValue value={operator.email} />
    : <a href={'mailto:' + operator.email} style={{ color: 'var(--emerald-color)', textDecoration: 'underline' }}>{operator.email}</a>;
}

export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main style={{ width: 'min(calc(100% - 32px), 760px)', margin: '0 auto', paddingBlock: 'clamp(28px, 7vw, 80px)', lineHeight: 1.65, overflowWrap: 'anywhere' }}>
      <nav aria-label="Навигация">
        <a href="/" style={{ color: 'var(--emerald-color)', textDecoration: 'underline' }}>На главную</a>
      </nav>
      <article aria-labelledby="legal-title">
        <h1 id="legal-title" style={{ fontSize: 'clamp(1.65rem, 5vw, 2.625rem)', lineHeight: 1.2, marginBlock: '22px' }}>{title}</h1>
        <div style={{ background: 'var(--surface-color)', border: '1px solid #dedbd6', borderLeft: '3px solid var(--accent-color)', borderRadius: '8px', padding: 'clamp(14px, 3vw, 24px)' }}>
          <h2 style={{ fontSize: '1.15rem', margin: 0 }}>Оператор персональных данных</h2>
          <dl style={{ display: 'grid', gridTemplateColumns: 'max-content minmax(0, 1fr)', gap: '4px 14px', marginBottom: 0 }}>
            <dt>Организация</dt><dd style={{ margin: 0 }}><OperatorValue value={operator.name} /></dd>
            <dt>ИНН</dt><dd style={{ margin: 0 }}><OperatorValue value={operator.inn} /></dd>
            <dt>ОГРН</dt><dd style={{ margin: 0 }}><OperatorValue value={operator.ogrn} /></dd>
            <dt>Адрес</dt><dd style={{ margin: 0 }}><OperatorValue value={operator.address} /></dd>
            <dt>Email</dt><dd style={{ margin: 0 }}><OperatorEmail /></dd>
          </dl>
        </div>
        {children}
      </article>
    </main>
  );
}

export default function Privacy() {
  return (
    <LegalPage title="Политика обработки персональных данных">
      <p>
        Политика описывает, как обрабатываются данные посетителей сайта domobeton.ru в соответствии с Федеральным законом
        от 27.07.2006 № 152-ФЗ «О персональных данных».
      </p>

      <h2>Какие данные мы обрабатываем</h2>
      <ul>
        <li>Имя, телефон и выбранный проект из формы заявки.</li>
        <li>Метки UTM, идентификатор рекламного перехода yclid, адрес страницы входа и адрес перехода, если они доступны.</li>
        <li>Дата и время, когда вы дали согласие при отправке заявки.</li>
      </ul>

      <h2>Зачем мы обрабатываем данные</h2>
      <p>
        Мы используем данные, чтобы связаться с вами, уточнить запрос и подобрать проект. Метки и адреса страниц помогают
        определить, откуда пришла заявка, и оценить эффективность рекламы. Данные из формы обрабатываются на основании
        <a href="/consent" style={{ color: 'var(--emerald-color)', textDecoration: 'underline', marginInlineStart: '0.25em' }}>согласия на обработку персональных данных</a>.
      </p>

      <h2>Где хранятся данные и кому они доступны</h2>
      <p>
        Основная база заявок находится на сервере в России. Защищённая резервная копия хранится также на сервере в Нидерландах.
        Для обработки заявок уполномоченные сотрудники используют Google Таблицы и получают уведомления в Telegram.
        В таблицу и уведомления передаются сведения, необходимые для работы с заявкой, включая имя, телефон и проект.
      </p>

      <h2>Срок хранения</h2>
      <p>
        Срок хранения ограничен временем, необходимым для обработки заявки. Вы можете отозвать согласие раньше.
        При достижении цели или получении отзыва мы прекращаем обработку и удаляем данные в сроки, установленные законом,
        как правило, в течение 30 дней, если у нас больше нет законного основания их хранить.
        Резервные копии обновляются ежедневно и хранятся 14 дней.
      </p>

      <h2>Рекламные метки и cookie</h2>
      <p>
        Сайт хранит метки перехода и адрес страницы входа в локальном хранилище браузера (localStorage) до 30 дней.
        Новый переход с рекламными метками заменяет прежние сведения. Их можно удалить в настройках браузера.
        В разделе «Контакты» встроен виджет Яндекс Карт. При его загрузке Яндекс может использовать собственные cookie.
        Отдельный счётчик Яндекс Метрики на сайте отсутствует.
      </p>

      <h2>Ваши права и отзыв согласия</h2>
      <p>
        Вы можете запросить сведения об обработке и потребовать уточнения, блокирования или удаления данных
        в предусмотренных законом случаях. Если вы считаете, что ваши права нарушены, вы вправе обратиться
        в Роскомнадзор или в суд.
      </p>
      <p>
        Для отзыва согласия или запроса о данных напишите на <OperatorEmail /> либо направьте обращение по указанному выше адресу.
        Укажите имя, телефон из заявки и суть обращения, чтобы мы могли найти заявку.
      </p>
    </LegalPage>
  );
}
