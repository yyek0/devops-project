import './Hero.css';

const Hero = () => {
  return (
    <section className="hero">
      <div className="hero-content">
        <h1>Дом под вас, а не из каталога</h1>
        <p className="hero-subtitle">Спроектируем и построим дом под ваш участок, бюджет и образ жизни</p>

        <div className="hero-actions">
          <a href="#lead-form" className="hero-primary">Спроектировать <strong>мой</strong> дом</a>
          <a href="#projects" className="hero-secondary">Построенные дома</a>
        </div>

        <p className="hero-trust">8 лет на рынке · 100+ домов · своё производство панелей</p>
      </div>
    </section>
  );
};

export default Hero;
