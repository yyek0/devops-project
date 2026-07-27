import { useRef, useEffect } from 'react';
import './Projects.css';

const projectsData = [
  { id: 'modern', name: 'ВИЛЛА «МОДЕРН»', area: '245 м²', floors: '2 этажа', price: 'от 24 млн ₽', image: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?ixlib=rb-4.0.3&auto=format&fit=crop&w=800&q=80' },
  { id: 'sever', name: 'УСАДЬБА «СЕВЕР»', area: '310 м²', floors: '2 этажа', price: 'от 32 млн ₽', image: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?ixlib=rb-4.0.3&auto=format&fit=crop&w=800&q=80' },
  { id: 'panorama', name: 'ШАЛЕ «ПАНОРАМА»', area: '180 м²', floors: '1 этаж', price: 'от 18 млн ₽', image: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?ixlib=rb-4.0.3&auto=format&fit=crop&w=800&q=80' },
  { id: 'horizon', name: 'РЕЗИДЕНЦИЯ «ГОРИЗОНТ»', area: '420 м²', floors: '3 этажа', price: 'от 55 млн ₽', image: 'https://images.unsplash.com/photo-1600607686527-6fb886090705?ixlib=rb-4.0.3&auto=format&fit=crop&w=800&q=80' },
  { id: 'eco', name: 'ЭКО-ДОМ «ЛЕСНОЙ»', area: '150 м²', floors: '1 этаж', price: 'от 15 млн ₽', image: 'https://images.unsplash.com/photo-1510798831971-661eb04b3739?ixlib=rb-4.0.3&auto=format&fit=crop&w=800&q=80' },
  { id: 'grand', name: 'ВИЛЛА «ГРАНД»', area: '500 м²', floors: '3 этажа', price: 'от 70 млн ₽', image: 'https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?ixlib=rb-4.0.3&auto=format&fit=crop&w=800&q=80' }
];

// 60 карточек для иллюзии бесконечности
const infiniteProjects = Array(10).fill(projectsData).flat().map((item, index) => ({
  ...item,
  uniqueId: `${item.id}-${index}`
}));

const Projects = () => {
  const sliderRef = useRef<HTMLDivElement>(null);

  const updateCenterCard = () => {
    const slider = sliderRef.current;
    if (!slider) return;

    const sliderRect = slider.getBoundingClientRect();
    const sliderCenter = sliderRect.left + sliderRect.width / 2;
    const cards = slider.querySelectorAll('.project-poster');

    cards.forEach((card) => {
      const rect = card.getBoundingClientRect();
      const cardCenter = rect.left + rect.width / 2;

      // Идеальная точность: если центр карточки совпадает с центром экрана
      if (Math.abs(sliderCenter - cardCenter) < rect.width / 2) {
        card.classList.add('active-3d');
      } else {
        card.classList.remove('active-3d');
      }
    });
  };

  useEffect(() => {
    const slider = sliderRef.current;
    if (!slider) return;

    // Идеальное стартовое центрирование
    setTimeout(() => {
      const cards = slider.querySelectorAll('.project-poster');
      // Берем карточку ровно из середины массива
      const middleCard = cards[Math.floor(cards.length / 2)] as HTMLElement;
      
      // Скроллим так, чтобы именно эта карточка встала по центру
      slider.scrollLeft = middleCard.offsetLeft - slider.clientWidth / 2 + middleCard.clientWidth / 2;
      
      updateCenterCard(); 
    }, 50);
    
    window.addEventListener('resize', updateCenterCard);
    return () => window.removeEventListener('resize', updateCenterCard);
  }, []);

  const scroll = (direction: 'left' | 'right') => {
    if (!sliderRef.current) return;
    const slider = sliderRef.current;
    // Новая ширина карточки (420px) + отступ (50px) = 470px
    const scrollAmount = 470; 

    if (direction === 'right') {
      slider.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    } else {
      slider.scrollBy({ left: -scrollAmount, behavior: 'smooth' });
    }
  };

  return (
    <section id="projects" className="projects-section">
      <div className="projects-container">
        
        <div className="projects-header">
          <h2>ВЫБЕРИТЕ СВОЙ ДОМ</h2>
          <p>Продуманные планировки, панорамное остекление и безупречный стиль в каждом метре.</p>
        </div>

        <div className="slider-main-wrapper">
          
          <button onClick={() => scroll('left')} className="slider-arrow left">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 18l-6-6 6-6"/></svg>
          </button>

          <div className="projects-scroll-wrapper" ref={sliderRef} onScroll={updateCenterCard}>
            {infiniteProjects.map((project) => (
              <div className="project-poster" key={project.uniqueId}>
                <img src={project.image} alt={project.name} className="poster-bg" />
                <div className="poster-info">
                  <div className="project-meta">
                    <span>{project.area}</span>
                    <span className="dot">•</span>
                    <span>{project.floors}</span>
                  </div>
                  <h3>{project.name}</h3>
                  <div className="project-price">{project.price}</div>
                </div>
                <div className="project-hover-overlay">
                  <a href="#lead-form" className="btn-details">
                    ОБСУДИТЬ ПРОЕКТ
                  </a>
                </div>
              </div>
            ))}
          </div>

          <button onClick={() => scroll('right')} className="slider-arrow right">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 18l6-6-6-6"/></svg>
          </button>

        </div>
      </div>
    </section>
  );
};

export default Projects;