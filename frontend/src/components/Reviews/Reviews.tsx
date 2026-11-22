import './Reviews.css';

const clients = [
  { photo: 'borisovy.jpg', name: 'Давид и Камилла Борисовы' },
  { photo: 'alekseevy.jpg', name: 'Сергей и Диана Алексеевы' },
  { photo: 'gainiyatovy.jpg', name: 'Арсений и Оксана Гайниятовы' },
  { photo: 'timiryanova.jpg', name: 'Юлия Тимирьянова' },
  { photo: 'yangildiny.jpg', name: 'Аяз и Ванесса Янгильдины' },
];

const Reviews = () => (
  <section id="reviews" className="reviews-section">
    <div className="reviews-container">
      <h2>Наши клиенты</h2>

      <div className="clients-grid">
        {clients.map((client) => (
          <article className="client-card" key={client.photo}>
            <img
              src={`/images/clients/${client.photo}`}
              alt={client.name}
              loading="lazy"
            />
            <div className="client-card-details">
              <h3>{client.name}</h3>
              <p>Нефтекамск</p>
            </div>
          </article>
        ))}
      </div>
    </div>
  </section>
);

export default Reviews;
