import { useRef, useEffect } from 'react';
import './Reviews.css';

const reviewsData = [
  {
    id: 1,
    name: 'Елизавета',
    role: 'Заказчик виллы «Модерн»',
    text: 'Долго искали команду, которая сможет реализовать сложный архитектурный проект без отступлений от изначальной задумки. Ребята справились на все сто. Прозрачная смета, постоянные отчеты со стройки и идеальное качество монолита.',
    rating: 5,
    image: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?ixlib=rb-4.0.3&auto=format&fit=crop&w=800&q=80'
  },
  {
    id: 2,
    name: 'Меркулов А.',
    role: 'Инвестор',
    text: 'Сотрудничаем уже по третьему объекту. Очень радует подход к контрактной документации и строгое соблюдение сроков. Все этапы, от заливки фундамента до интеграции инженерных систем, под строгим контролем.',
    rating: 5,
    image: 'https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?ixlib=rb-4.0.3&auto=format&fit=crop&w=800&q=80'
  },
  {
    id: 3,
    name: 'Виктория',
    role: 'Заказчик индивидуального проекта',
    text: 'Нашей мечтой был современный дом на побережье Черногории с панорамным видом. Бюро разработало потрясающий проект, учтя все особенности сложного рельефа. Архитектура просто захватывает дух, получилось даже лучше, чем на рендерах!',
    rating: 5,
    image: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?ixlib=rb-4.0.3&auto=format&fit=crop&w=800&q=80'
  }
];

const Reviews = () => {
  // 1. Размножаем массив 10 раз (получаем 30 карточек).
  // Для React отрендерить 30 элементов — это доли миллисекунды, на производительность не повлияет.
  const infiniteReviews = Array(10).fill(reviewsData).flat();
  
  // 2. Создаем ссылку на обертку скролла
  const sliderRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // 3. При загрузке на мобилке сразу перематываем ленту в середину
    if (window.innerWidth <= 768 && sliderRef.current) {
      const slider = sliderRef.current;
      // Вычисляем идеальный центр, чтобы карточка встала ровно посередине
      slider.scrollLeft = (slider.scrollWidth - slider.clientWidth) / 2;
    }
  }, []);

  return (
    <section id="reviews" className="reviews-section">
      <div className="reviews-container">
        
        <div className="section-header">
          <h2>РЕПУТАЦИЯ И ОТЗЫВЫ</h2>
          <p>Слова тех, кто уже доверил нам строительство своего будущего.</p>
        </div>

        {/* Вешаем ref на нашу скролл-обертку */}
        <div className="slider-wrapper" ref={sliderRef}>
          <div className="reviews-track">
            {infiniteReviews.map((review, index) => (
              <div className="review-card" key={`${review.id}-${index}`}>
                
                <div 
                  className="review-card-bg" 
                  style={{ backgroundImage: `url(${review.image})` }}
                ></div>
                <div className="review-card-overlay"></div>

                <div className="review-content">
                  <div className="quote-icon">“</div>
                  <div className="stars">
                    {[...Array(review.rating)].map((_, i) => (
                      <span key={i} className="star">★</span>
                    ))}
                  </div>
                  <p className="review-text">{review.text}</p>
                  <div className="review-author">
                    <h4>{review.name}</h4>
                    <span>{review.role}</span>
                  </div>
                </div>

              </div>
            ))}
          </div>
        </div>
        
      </div>
    </section>
  );
};

export default Reviews;