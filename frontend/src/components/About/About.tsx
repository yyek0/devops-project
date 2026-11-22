import { useState } from 'react';
import './About.css';

const stages = [
  {
    id: 1,
    num: '01',
    title: 'КОНЦЕПЦИЯ И СМЕТА',
    subtitle: 'Анализ рельефа и фиксация цены',
    desc: 'Создаем эскизный проект и утверждаем подробную смету. Итоговая сумма фиксируется в договоре и гарантированно не меняется до конца стройки.'
  },
  {
    id: 2,
    num: '02',
    title: 'ПРОЕКТИРОВАНИЕ',
    subtitle: 'Архитектура и инженерия',
    desc: 'Разрабатываем конструктивные решения и создаем точную 3D-модель со всеми скрытыми инженерными сетями (BIM-проектирование).'
  },
  {
    id: 3,
    num: '03',
    title: 'СТРОИТЕЛЬСТВО',
    subtitle: 'Монолит и строгий технадзор',
    desc: 'Возводим каркас из бетона класса B30, устанавливаем панорамные системы и выполняем черновую или премиальную отделку.'
  },
  {
    id: 4,
    num: '04',
    title: 'СДАЧА ОБЪЕКТА',
    subtitle: 'Ключи и гарантия',
    desc: 'Передаем вам ключи от полностью готового дома вместе с детальной исполнительной документацией и официальным гарантийным сертификатом.'
  }
];

const About = () => {
  // По умолчанию заполнен первый этап (1/4 линии)
  const [hoveredStep, setHoveredStep] = useState(1);

  return (
    <section id="about" className="about-section">
      <div className="about-watermark">LEGACY</div>
      
      <div className="about-container">
        
        {/* Верхняя часть (О компании) остается без изменений */}
        <div className="about-intro">
          <div className="about-text">
            <h2>СОЗДАЕМ АРХИТЕКТУРНОЕ НАСЛЕДИЕ</h2>
            <p className="about-lead">
              Мы — бутиковое строительное бюро, специализирующееся на монолитных домах премиум-класса в современном стиле.
            </p>
            <p>
              Наша философия проста: мы строим так, чтобы дом переходил по наследству. Никаких компромиссов в материалах, прозрачная документация на каждом этапе и команда перфекционистов, которая живет своим делом.
            </p>
            <div className="about-stats">
              <div className="stat-item">
                <span className="stat-num">8</span>
                <span className="stat-label">лет на рынке</span>
              </div>
              <div className="stat-item">
                <span className="stat-num">100+</span>
                <span className="stat-label">выполненных проектов</span>
              </div>
            </div>
          </div>
          <div className="about-image-wrapper">
            <div className="image-frame">
              <img 
                src="https://images.unsplash.com/photo-1503387762-592deb58ef4e?ixlib=rb-4.0.3&auto=format&fit=crop&w=1000&q=80" 
                alt="Проектирование архитектуры" 
              />
            </div>
          </div>
        </div>

        {/* --- ЧИСТАЯ ЛИНИЯ ЭТАПОВ РАБОТЫ --- */}
        <div className="about-stages-wrapper">
          <h3 className="stages-title">КАК МЫ РАБОТАЕМ</h3>
          
          {/* Если мышка уходит с блока, возвращаем заполнение к 1 этапу */}
          <div className="clean-timeline" onMouseLeave={() => setHoveredStep(1)}>
            
            {/* Та самая общая линия на фоне */}
            <div className="timeline-track">
              <div 
                className="timeline-fill" 
                style={{ width: `${(hoveredStep / stages.length) * 100}%` }}
              ></div>
            </div>

            <div className="timeline-grid">
              {stages.map((stage, index) => {
                const stepNumber = index + 1;
                // Этап считается "активным", если его номер меньше или равен текущему наведению
                const isActive = hoveredStep >= stepNumber;

                return (
                  <div 
                    className={`timeline-col ${isActive ? 'active' : ''}`} 
                    key={stage.id}
                    onMouseEnter={() => setHoveredStep(stepNumber)}
                    onClick={() => setHoveredStep(stepNumber)} // <--- ДОБАВЛЕНО ДЛЯ ТЕЛЕФОНОВ
                >
                    {/* Точка-узелок на линии */}
                    <div className="timeline-node"></div>
                    
                    <div className="timeline-num">{stage.num}</div>
                    <h4 className="timeline-title">{stage.title}</h4>
                    <p className="timeline-subtitle">{stage.subtitle}</p>
                    <p className="timeline-desc">{stage.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

      </div>
    </section>
  );
};

export default About;
