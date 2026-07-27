import { useState } from 'react';
import './Technologies.css';

const techData = [
  {
    id: 1,
    num: '01',
    title: 'МОНОЛИТНЫЙ КАРКАС',
    desc: 'Используем бетон класса B30. Сейсмоустойчивость до 9 баллов, идеальная геометрия стен и срок службы более 150 лет.',
    bgImage: 'https://images.unsplash.com/photo-1518005020951-eccb494ad742?ixlib=rb-4.0.3&auto=format&fit=crop&w=1920&q=80' 
  },
  {
    id: 2,
    num: '02',
    title: 'ПАНОРАМНОЕ ОСТЕКЛЕНИЕ',
    desc: 'Алюминиевые профили Schuco и стеклопакеты Guardian Glass. Максимум света без теплопотерь даже зимой.',
    bgImage: 'https://images.unsplash.com/photo-1497366216548-37526070297c?ixlib=rb-4.0.3&auto=format&fit=crop&w=1920&q=80'
  },
  {
    id: 3,
    num: '03',
    title: 'УМНЫЙ ДОМ (KNX)',
    desc: 'Система управления климатом, освещением и безопасностью с доступом со смартфона из любой точки мира.',
    bgImage: 'https://images.unsplash.com/photo-1558002038-1055907df827?ixlib=rb-4.0.3&auto=format&fit=crop&w=1920&q=80'
  },
  {
    id: 4,
    num: '04',
    title: 'ПРЕМИУМ ОТДЕЛКА',
    desc: 'Натуральный камень, керамогранит крупного формата и ценные породы дерева в базовой комплектации.',
    bgImage: 'https://images.unsplash.com/photo-1600607686527-6fb886090705?ixlib=rb-4.0.3&auto=format&fit=crop&w=1920&q=80'
  }
];

const Technologies = () => {
  // Используем индекс (0, 1, 2, 3) для удобной работы слайдера
  const [activeIndex, setActiveIndex] = useState(0);

  // Функции для переключения стрелочками
  const nextSlide = () => setActiveIndex((prev) => (prev + 1) % techData.length);
  const prevSlide = () => setActiveIndex((prev) => (prev - 1 + techData.length) % techData.length);

  return (
    <section id="technologies" className="tech-section">
      
      {/* Фоны */}
      <div className="tech-backgrounds">
        {techData.map((item, index) => (
          <div 
            key={`bg-${item.id}`}
            className={`tech-bg-image ${activeIndex === index ? 'active' : ''}`}
            style={{ backgroundImage: `url(${item.bgImage})` }}
          />
        ))}
        <div className="tech-bg-overlay"></div>
      </div>

      <div className="tech-container">
        <div className="tech-header">
          <h2>БЕЗУПРЕЧНОСТЬ В ДЕТАЛЯХ</h2>
          <p>Мы не экономим на скрытых работах и используем только те материалы, в которых уверены лично.</p>
        </div>

        {/* --- СЕТКА ДЛЯ ПК --- */}
        <div className="tech-grid">
          {techData.map((item, index) => (
            <div 
              className={`tech-card ${activeIndex === index ? 'active' : ''}`} 
              key={item.id}
              onMouseEnter={() => setActiveIndex(index)}
            >
              <div className="tech-num">{item.num}</div>
              <h3>{item.title}</h3>
              <p>{item.desc}</p>
            </div>
          ))}
        </div>

        {/* --- СЛАЙДЕР ДЛЯ ТЕЛЕФОНОВ (которого не хватало) --- */}
        <div className="tech-slider">
          <div className="tech-card active">
            <div className="tech-num">{techData[activeIndex].num}</div>
            <h3>{techData[activeIndex].title}</h3>
            <p>{techData[activeIndex].desc}</p>
          </div>

          <div className="tech-controls">
            <button onClick={prevSlide} className="nav-arrow">←</button>
            <div className="progress-dots">
              {techData.map((_, i) => (
                <span 
                  key={i} 
                  className={`dot ${activeIndex === i ? 'active' : ''}`}
                  onClick={() => setActiveIndex(i)}
                ></span>
              ))}
            </div>
            <button onClick={nextSlide} className="nav-arrow">→</button>
          </div>
        </div>

      </div>
    </section>
  );
};

export default Technologies;