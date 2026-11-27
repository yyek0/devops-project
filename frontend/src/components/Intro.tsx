import { motion, useReducedMotion } from 'framer-motion';
import './Intro.css';

const lines = [
  'Технология, которую можно понять',
  'Дома из сборных железобетонных панелей. Покажем состав конструкции, этапы монтажа и решения для вашего проекта.',
  'Восемь лет на рынке',
  'Более ста готовых домов',
];

function Intro() {
  const shouldReduceMotion = useReducedMotion();

  return (
    <section id="intro" className="intro-section" aria-labelledby="intro-heading">
      <div className="intro-content">
        {lines.map((text, index) => {
          const isHeading = index === 0;
          const Line = isHeading ? motion.h2 : motion.p;

          return (
            <Line
              key={text}
              id={isHeading ? 'intro-heading' : undefined}
              className={isHeading ? 'intro-heading' : 'intro-line'}
              initial={shouldReduceMotion ? false : { opacity: 0, y: 60 }}
              whileInView={shouldReduceMotion ? undefined : { opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.7, ease: [0.25, 0.1, 0.25, 1], delay: index * 0.15 }}
            >
              {text}
            </Line>
          );
        })}
      </div>
    </section>
  );
}

export default Intro;
