import './Technologies.css';

const constructionSteps = [
  'Изготовление панелей',
  'Доставка на участок',
  'Монтаж конструкций',
  'Проверка геометрии',
];

const Technologies = () => {
  return (
    <section id="technologies" className="tech-section" aria-labelledby="technologies-heading">
      <div className="tech-container">
        <h2 id="technologies-heading" className="tech-heading">Технология строительства</h2>

        <ol className="tech-grid" role="list">
          {constructionSteps.map((title, index) => (
            <li className="tech-card" key={title}>
              <span className="tech-num" aria-hidden="true">
                {String(index + 1).padStart(2, '0')}
              </span>
              <h3>{title}</h3>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
};

export default Technologies;
