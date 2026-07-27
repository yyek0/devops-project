import './Hero.css';

const Hero = () => {
  return (
    <section className="hero">
      {/* Анимированный фон вынесен в отдельный div */}
      <div className="hero-bg"></div>
      
      <div className="hero-content">
        <div className="hero-badge">Архитектура & Строительство</div>
        <h1>ДОМА, В КОТОРЫХ<br/>ЖИВЕТ БУДУЩЕЕ</h1>
        <p>
          Проектируем и возводим надежные дома для вашей семьи. 
          Безупречная эстетика и безопасность с использованием эскроу-счетов.
        </p>
        
        <div className="hero-actions">
          <a href="#projects" className="btn-primary">Выбрать проект</a>
          <a href="#lead-form" className="btn-secondary">Рассчитать стоимость</a>
        </div>

        <div className="hero-features">
          <div className="feature-item">
            <span className="feature-value">01</span>
            <span className="feature-text">СВОЕ ПРОЕКТНОЕ БЮРО</span>
          </div>
          <div className="feature-item">
            <span className="feature-value">02</span>
            <span className="feature-text">ФИКСИРОВАННАЯ СМЕТА</span>
          </div>
          <div className="feature-item">
            <span className="feature-value">03</span>
            <span className="feature-text">ОПЛАТА ПО ЭСКРОУ</span>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Hero;