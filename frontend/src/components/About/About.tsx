import { useRef, useState, useSyncExternalStore } from 'react';
import { motion, stagger, type Variants } from 'framer-motion';
import './About.css';

const videoSrc = '/media/house-assembly.mp4';
const posterSrc = '/media/house-assembly-poster.webp';
const reducedMotionQuery = '(prefers-reduced-motion: reduce)';

const subscribeToReducedMotion = (onChange: () => void) => {
  const preference = window.matchMedia(reducedMotionQuery);
  preference.addEventListener('change', onChange);
  return () => preference.removeEventListener('change', onChange);
};

const prefersReducedMotion = () => window.matchMedia(reducedMotionQuery).matches;

const textSequence: Variants = {
  visible: { transition: { delayChildren: stagger(0.1) } },
};

const riseIn: Variants = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: 'easeOut' } },
  still: { opacity: 1, y: 0, transition: { duration: 0 } },
};

const revealVideo: Variants = {
  hidden: { opacity: 0, '--about-video-offset': '48px' },
  visible: {
    opacity: 1,
    '--about-video-offset': '0px',
    transition: { duration: 0.7, ease: 'easeOut' },
  },
  still: { opacity: 1, '--about-video-offset': '0px', transition: { duration: 0 } },
};

const stages = [
  {
    num: '01',
    title: 'Знакомство',
    subtitle: 'Узнаём ваш участок, бюджет и как вы хотите жить.',
  },
  {
    num: '02',
    title: 'Проект',
    subtitle: 'Проектируем дом под вас: планировка, фасад, материалы.',
  },
  {
    num: '03',
    title: 'Расчёт',
    subtitle: 'Составляем смету. Фиксируем сроки, стоимость и объём работ в договоре.',
  },
  {
    num: '04',
    title: 'Строительство',
    subtitle: 'Показываем ход работ. Вместе с вами принимаем дом и передаём ключи.',
  },
];

const About = () => {
  const [highlightedStep, setHighlightedStep] = useState<number | null>(null);
  const activeStep = highlightedStep ?? 1;
  const reduceMotion = useSyncExternalStore(subscribeToReducedMotion, prefersReducedMotion);
  const video = useRef<HTMLVideoElement>(null);
  const playbackStarted = useRef(false);

  return (
    <section id="about" className="about-section" aria-labelledby="about-heading">
      <motion.div
        className="about-container"
        variants={textSequence}
        initial={reduceMotion ? false : 'hidden'}
        animate={reduceMotion ? 'still' : undefined}
        whileInView={reduceMotion ? undefined : 'visible'}
        viewport={{ once: true, amount: 'some' }}
      >
        <div className="about-text">
          <motion.h2 id="about-heading" variants={riseIn}>Ваш дом: от идеи до ключей</motion.h2>
          <motion.p variants={riseIn} className="about-lead">
            Показываем состав проекта, этапы работ и решения до начала строительства.
          </motion.p>
          <motion.p variants={riseIn}>
            Проектирование и планирование, производство панелей, строительство и контроль качества.
          </motion.p>
          <motion.div variants={riseIn} className="about-stats">
            <div className="stat-item">
              <span className="stat-num">8</span>
              <span className="stat-label">лет на рынке</span>
            </div>
            <div className="stat-item">
              <span className="stat-num">100+</span>
              <span className="stat-label">выполненных проектов</span>
            </div>
          </motion.div>
        </div>

        <div className="clean-timeline" onMouseLeave={() => setHighlightedStep(null)}>
          <div className="timeline-track" aria-hidden="true">
            <div
              className="timeline-fill"
              style={{ width: `${(activeStep / stages.length) * 100}%` }}
            />
          </div>

          <ol className="timeline-grid">
            {stages.map(({ num, title, subtitle }, index) => {
              const stepNumber = index + 1;
              return (
                <li
                  className={`timeline-col${activeStep >= stepNumber ? ' active' : ''}`}
                  data-current={highlightedStep === stepNumber || undefined}
                  key={num}
                  onMouseEnter={() => setHighlightedStep(stepNumber)}
                  onClick={() => setHighlightedStep(stepNumber)}
                >
                  <div className="timeline-node" aria-hidden="true" />
                  <motion.div className="timeline-copy" variants={riseIn}>
                    <div className="timeline-num" aria-hidden="true">{num}</div>
                    <h3 className="timeline-title">{title}</h3>
                    <p className="timeline-subtitle">{subtitle}</p>
                  </motion.div>
                </li>
              );
            })}
          </ol>
        </div>

        <motion.div
          className="about-video-card"
          variants={revealVideo}
          initial={reduceMotion ? false : 'hidden'}
          animate={reduceMotion ? 'still' : undefined}
          whileInView={reduceMotion ? undefined : 'visible'}
          viewport={{ once: true, amount: 0.25 }}
          onAnimationComplete={(animation) => {
            const player = video.current;
            if (animation !== 'visible' || reduceMotion || playbackStarted.current || !player) return;

            playbackStarted.current = true;
            void player.play().catch(() => {
              // Leave the poster visible when autoplay is blocked.
            });
          }}
        >
          {reduceMotion ? (
            <img src={posterSrc} alt="3D-модель дома" loading="lazy" />
          ) : (
            <video
              ref={video}
              src={videoSrc}
              poster={posterSrc}
              preload="none"
              muted
              playsInline
              aria-label="3D-модель дома разбирается на панели"
            />
          )}
        </motion.div>
      </motion.div>
    </section>
  );
};

export default About;
