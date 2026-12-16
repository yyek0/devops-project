import { useEffect, useRef, useState, type CSSProperties } from 'react';
import './Reviews.css';

const clients = [
  { photo: 'borisovy.jpg', name: 'Давид и Камилла Борисовы' },
  { photo: 'alekseevy.jpg', name: 'Сергей и Диана Алексеевы' },
  { photo: 'gainiyatovy.jpg', name: 'Арсений и Оксана Гайниятовы' },
  { photo: 'timiryanova.jpg', name: 'Юлия Тимирьянова' },
  { photo: 'yangildiny.jpg', name: 'Аяз и Ванесса Янгильдины' },
  { photo: 'sagirova.jpg', name: 'Сагирова Лилия' },
  { photo: 'vostretsovy.jpg', name: 'Вострецовы Александр и Лилия' },
];

const Reviews = () => {
  const windowRef = useRef<HTMLDivElement>(null);
  const [nearViewport, setNearViewport] = useState(false);
  const [finishedPhotos, setFinishedPhotos] = useState(0);

  useEffect(() => {
    const viewport = windowRef.current;
    if (!viewport) return;

    // The copy starts offscreen, so native lazy loading alone may leave it blank.
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;

      setNearViewport(true);
      observer.disconnect();
    }, { rootMargin: '600px' });

    observer.observe(viewport);
    return () => observer.disconnect();
  }, []);

  const markPhotoFinished = () => setFinishedPhotos((count) => count + 1);

  return (
    <section id="reviews" className="reviews-section">
      <div className="reviews-container">
        <h2>Наши клиенты</h2>

        <div
          className="clients-window"
          ref={windowRef}
          style={{ '--clients-count': clients.length } as CSSProperties}
        >
          <div className="clients-track" data-ready={finishedPhotos >= clients.length * 2}>
            {[false, true].map((isCopy) => (
              <div className="clients-group" key={String(isCopy)} aria-hidden={isCopy || undefined}>
                {clients.map((client) => (
                  <article className="client-card" key={client.photo}>
                    <img
                      src={`/images/clients/${client.photo}`}
                      alt={client.name}
                      width={1200}
                      height={1600}
                      loading={nearViewport ? 'eager' : 'lazy'}
                      onLoad={markPhotoFinished}
                      onError={markPhotoFinished}
                    />
                    <div className="client-card-details">
                      <h3>{client.name}</h3>
                      <p>Нефтекамск</p>
                    </div>
                  </article>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

export default Reviews;
