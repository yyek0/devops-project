import './Contacts.css';

const Contacts = () => {
  return (
    <section id="contacts" className="contacts-section">
      <div className="contacts-container">
        
        {/* Левая колонка: Информация */}
        <div className="contacts-info">
          <h2>СВЯЗАТЬСЯ С НАМИ</h2>
          <p className="contacts-subtitle">
            Мы всегда на связи. Выберите удобный способ для обсуждения вашего будущего проекта.
          </p>

          <div className="contacts-list">
            
            {/* Телефон */}
            <a href="tel:+79603965280" className="contact-item">
              <div className="icon-wrapper">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>
              </div>
              <div className="contact-text">
                <span>Телефон</span>
                <strong>+7 (960) 396-52-80</strong>
              </div>
            </a>

            {/* Почта */}
            <a href="mailto:hello@domobeton.ru" className="contact-item">
              <div className="icon-wrapper">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"></rect><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"></path></svg>
              </div>
              <div className="contact-text">
                <span>Почта</span>
                <strong>hello@domobeton.ru</strong>
              </div>
            </a>

            {/* Адрес */}
            <div className="contact-item">
              <div className="icon-wrapper">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>
              </div>
              <div className="contact-text">
                <span>Офис</span>
                <strong>г. Нефтекамск, ул. Индустриальная 9Б стр.4, 2 этаж, офис 2.1</strong>
              </div>
            </div>

            {/* Режим работы */}
            <div className="contact-item align-top">
              <div className="icon-wrapper">
                {/* Чистая иконка круглых часов */}
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10"></circle>
                  <polyline points="12 6 12 12 16 14"></polyline>
                </svg>
              </div>
              <div className="contact-text work-hours">
                <span className="work-title">Режим работы</span>
                <span className="work-days">ПОНЕДЕЛЬНИК – ПЯТНИЦА</span>
                <strong className="work-time">09.00 – 18.00</strong>
                <span className="work-weekend">СУББОТА, ВОСКРЕСЕНЬЕ — ВЫХОДНОЙ</span>
              </div>
            </div>

          </div>

          <div className="social-section">
            <span>Мы в соцсетях:</span>
            <div className="social-links">
              {/* Telegram */}
              <a href="https://t.me/Aleksandr_Domobeton" target="_blank" rel="noopener noreferrer" className="social-btn" aria-label="Telegram">
                <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 00-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.36.74-.55 2.92-1.27 4.86-2.11 5.83-2.51 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06.01.24 0 .38z"/></svg>
              </a>
              {/* WhatsApp */}
              <a href="https://wa.me/79603965280" target="_blank" rel="noopener noreferrer" className="social-btn" aria-label="WhatsApp">
                <svg viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a5.8 5.8 0 00-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.82 9.82 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.82 11.82 0 00-3.48-8.413z"/></svg>
              </a>
              {/* VK */}
                <a href="https://vk.com/domobeton" target="_blank" rel="noreferrer" className="social-btn" aria-label="VKontakte">
                <svg viewBox="0 0 24 24" fill="currentColor">
                    <path d="M21.43 5.49c.14-.49 0-.85-.64-.85h-2.31c-.53 0-.78.27-.91.56 0 0-1.17 2.76-2.83 4.54-.53.51-.78.68-1.04.68-.13 0-.33-.17-.33-.56V5.49c0-.53-.15-.85-.63-.85h-3.45c-.35 0-.56.25-.56.48 0 .5.76.62.84 2.08v3.13c0 .67-.12.79-.38.79-.71 0-2.45-2.77-3.48-5.95C4.42 4.93 4.2 4.64 3.66 4.64H1.35c-.63 0-.76.27-.76.56 0 .52.8 3.57 3.84 7.68 2.04 2.83 4.93 4.35 7.56 4.35 1.57 0 1.77-.34 1.77-.92v-2.12c0-.6.13-.72.54-.72.31 0 .84.15 2.07 1.3 1.41 1.41 1.64 2.04 2.43 2.04h2.31c.63 0 .95-.31.77-.91-.2-.66-.92-1.51-1.87-2.54-.81-.89-1.33-1.57-1.33-2.16 0-.51.27-1.02.53-1.4l2.42-3.56c.39-.51.78-1.03.78-1.61z"/>
                </svg>
                </a>
              {/* Yandex Zen */}
              <a href="https://dzen.ru/domobeton" target="_blank" rel="noreferrer" className="social-btn" aria-label="Yandex Zen">
                <svg viewBox="0 0 24 24" fill="currentColor"><path d="M15.42 8.58 24 12l-8.58 3.42L12 24l-3.42-8.58L0 12l8.58-3.42L12 0l3.42 8.58z"/></svg>
              </a>
              {/* YouTube */}
              <a href="https://www.youtube.com/@DOMOBETON" target="_blank" rel="noreferrer" className="social-btn" aria-label="YouTube">
                <svg viewBox="0 0 24 24" fill="currentColor">
                  <path d="M21.58 6.19a2.63 2.63 0 0 0-1.85-1.85C18.1 3.9 12 3.9 12 3.9s-6.1 0-7.73.43a2.63 2.63 0 0 0-1.85 1.85C2 7.82 2 12 2 12s0 4.18.42 5.81a2.63 2.63 0 0 0 1.85 1.85C5.9 20.1 12 20.1 12 20.1s6.1 0 7.73-.43a2.63 2.63 0 0 0 1.85-1.85C22 16.18 22 12 22 12s0-4.18-.42-5.81zM10 15.42V8.58L15.42 12 10 15.42z"/>
                </svg>
              </a>

              {/* Твоя кастомная соцсеть */}
              <a href="https://rutube.ru/channel/8848877" target="_blank" rel="noreferrer" className="social-btn" aria-label="RuTube">
                
                <svg viewBox="0 0 17 15" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                  <path d="M9.24517 9.00647H3.43209V6.67665H9.24517C9.58472 6.67665 9.82082 6.73659 9.93931 6.84127C10.0578 6.94596 10.1312 7.14011 10.1312 7.42373V8.26028C10.1312 8.55911 10.0578 8.75326 9.93931 8.85794C9.82082 8.96263 9.58472 9.00736 9.24517 9.00736V9.00647ZM9.64397 4.48014H0.966797V14.4436H3.43209V11.2021H7.97538L10.1312 14.4436H12.8918L10.515 11.1869C11.3913 11.0553 11.7847 10.7834 12.1093 10.3351C12.4338 9.88686 12.5965 9.1702 12.5965 8.21376V7.46667C12.5965 6.89943 12.5372 6.45118 12.4338 6.10761C12.3303 5.76405 12.1535 5.46522 11.9024 5.1968C11.6371 4.94271 11.3417 4.76376 10.9871 4.64387C10.6326 4.53919 10.1896 4.47925 9.64397 4.47925V4.48014Z" />
                  <path d="M14.7866 4.4792C15.8326 4.4792 16.6805 3.63095 16.6805 2.58457C16.6805 1.5382 15.8326 0.689941 14.7866 0.689941C13.7405 0.689941 12.8926 1.5382 12.8926 2.58457C12.8926 3.63095 13.7405 4.4792 14.7866 4.4792Z" />
                </svg>
                
              </a>

              {/* Instagram */}
              <a href="https://instagram.com/domobeton" target="_blank" rel="noreferrer" className="social-btn" aria-label="Instagram">
                <svg viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z" />
                </svg>
              </a>
            </div>
          </div>
        </div>

        {/* Правая колонка: Карта */}
        <div className="contacts-map">
          <div className="map-wrapper">
            {/* Iframe Яндекс Карт. Можешь заменить src на свой адрес, создав виджет в конструкторе Яндекс Карт */}
            <iframe 
            src="https://yandex.ru/map-widget/v1/?um=constructor%3A2bc849deb3d97dc151498299c3c57b655435b414e87c7a6a614acdb97f524d03&amp;source=constructor" 
            width="100%" 
            height="100%" 
            frameBorder="0"
            title="Наш офис на карте"
            ></iframe>
          </div>
        </div>

      </div>
    </section>
  );
};

export default Contacts;