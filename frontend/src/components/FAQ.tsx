import { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import './FAQ.css';

const questions = [
  {
    question: 'Тёплый ли дом из железобетона?',
    answer: 'Да. Железобетонные стены утепляются, после этого хорошо держат тепло — медленно остывают зимой и не перегреваются летом благодаря высокой тепловой инерционности массивных стен.',
  },
  {
    question: 'Сколько длится строительство?',
    answer: 'От начала до готового закрытого контура — 1–2 месяца. Общий срок зависит от подготовки фундамента, получения разрешений и, при ипотеке, открытия эскроу-счёта.',
  },
  {
    question: 'Можно ли строить по индивидуальному проекту?',
    answer: 'Да. У нас есть проектировочный отдел — адаптируем ваши пожелания под технологию и подготовим проект. Стоимость фиксируется в договоре и не меняется в процессе строительства.',
  },
  {
    question: 'Что входит в стоимость?',
    answer: 'В стоимость закрытого контура входят: фундамент, железобетонные стены и внутренние перегородки, перекрытия, стропильная система и кровля из металлочерепицы, окна и входная дверь. Итог — дом, готовый к утеплению и внутренней отделке.',
  },
  {
    question: 'Можно ли построить дом в ипотеку?',
    answer: 'Да. ДОМОБЕТОН — аккредитованный застройщик. Работаем с ипотечными программами, в том числе льготными. Деньги хранятся на эскроу-счёте и поступают нам только после выполнения условий договора.',
  },
  {
    question: 'Какую гарантию предоставляет компания?',
    answer: '5 лет на строительные работы и конструктивные элементы дома. Условия фиксируются в договоре подряда.',
  },
  {
    question: 'Можно ли посмотреть готовый или строящийся дом?',
    answer: 'Да. Наши объекты находятся в Нефтекамске, Агидели и Чайковском. Если вы из другого города — строим по всей России, оставьте заявку и мы подскажем ближайший объект.',
  },
];

function FAQ() {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const shouldReduceMotion = useReducedMotion();

  return (
    <section id="faq" className="faq-section" aria-labelledby="faq-heading">
      <h2 id="faq-heading" className="faq-heading">Часто задаваемые вопросы</h2>
      <div className="faq-list">
        {questions.map(({ question, answer }, index) => {
          const isOpen = openIndex === index;
          const questionId = `faq-question-${index + 1}`;
          const answerId = `faq-answer-${index + 1}`;

          return (
            <motion.div
              className="faq-item"
              key={question}
              initial={shouldReduceMotion ? false : { opacity: 0, y: 40 }}
              whileInView={shouldReduceMotion ? undefined : { opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, ease: 'easeOut', delay: index * 0.1 }}
            >
              <h3 className="faq-item-heading">
                <button
                  type="button"
                  id={questionId}
                  className="faq-question"
                  aria-expanded={isOpen}
                  aria-controls={answerId}
                  onClick={() => setOpenIndex(current => current === index ? null : index)}
                >
                  {question}
                  <span className="faq-toggle" aria-hidden="true">{isOpen ? '−' : '+'}</span>
                </button>
              </h3>
              <motion.div
                id={answerId}
                className="faq-answer"
                role="region"
                aria-labelledby={questionId}
                aria-hidden={!isOpen}
                initial={false}
                animate={isOpen ? { height: 'auto', opacity: 1 } : { height: 0, opacity: 0 }}
                transition={{ duration: shouldReduceMotion ? 0 : 0.3, ease: 'easeOut' }}
              >
                <p>{answer}</p>
              </motion.div>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}

export default FAQ;
