import { motion } from 'framer-motion';
import './Steps.css';

const steps = [
  {
    title: 'Первичная консультация',
    description: 'обсуждаем ваши пожелания, отвечаем на вопросы',
  },
  {
    title: 'Подбор или разработка проекта',
    description: 'выбираем готовый проект или разрабатываем по вашему заданию',
  },
  {
    title: 'Расчёт стоимости',
    description: 'составляем точную смету по выбранному проекту',
  },
  {
    title: 'Заключение договора',
    description: 'фиксируем сроки, стоимость и объём работ',
  },
  {
    title: 'Подготовка и устройство фундамента',
    description: 'готовим площадку и заливаем фундамент',
  },
  {
    title: 'Монтаж железобетонных панелей',
    description: 'устанавливаем стеновые конструкции',
  },
  {
    title: 'Устройство перекрытий и кровли',
    description: 'монтируем межэтажные перекрытия и крышу',
  },
  {
    title: 'Установка окон и предусмотренные комплектацией работы',
    description: 'окна, двери и другие работы по договору',
  },
  {
    title: 'Приёмка и передача объекта',
    description: 'принимаем дом вместе с вами и передаём ключи',
  },
];

function Steps() {
  return (
    <section id="steps" className="steps-section" aria-labelledby="steps-heading">
      <h2 id="steps-heading" className="steps-heading">Этапы строительства</h2>
      <ol className="steps-list" role="list">
        {steps.map(({ title, description }, index) => (
          <motion.li
            className="steps-item"
            key={title}
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, ease: 'easeOut', delay: index * 0.1 }}
          >
            <span className="steps-number" aria-hidden="true">
              {String(index + 1).padStart(2, '0')}
            </span>
            <div className="steps-content">
              <h3>{title}</h3>
              <p>{description}</p>
            </div>
          </motion.li>
        ))}
      </ol>
    </section>
  );
}

export default Steps;
