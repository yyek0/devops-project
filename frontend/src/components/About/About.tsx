import { Fragment, useRef, useSyncExternalStore } from 'react';
import { motion, stagger, type Variants } from 'framer-motion';
import './About.css';

const videoSrc = '/media/house-assembly.mp4';
const posterSrc = '/media/house-assembly-poster.webp';
const reducedMotionQuery = '(prefers-reduced-motion: reduce)';
const headingWords = 'Показываем состав проекта, этапы работ и решения до начала строительства.'.split(' ');

const subscribeToReducedMotion = (onChange: () => void) => {
  const preference = window.matchMedia(reducedMotionQuery);
  preference.addEventListener('change', onChange);
  return () => preference.removeEventListener('change', onChange);
};

const prefersReducedMotion = () => window.matchMedia(reducedMotionQuery).matches;

const revealHeading: Variants = {
  visible: { transition: { delayChildren: stagger(0.075) } },
};

const revealWord: Variants = {
  hidden: { opacity: 0, y: 18 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.48, ease: 'easeOut' } },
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

const About = () => {
  const reduceMotion = useSyncExternalStore(subscribeToReducedMotion, prefersReducedMotion);
  const video = useRef<HTMLVideoElement>(null);
  const playbackStarted = useRef(false);

  return (
    <section id="about" className="about-section" aria-labelledby="about-heading">
      <div className="about-container">
        <motion.h2
          id="about-heading"
          className="about-heading"
          variants={revealHeading}
          initial={reduceMotion ? false : 'hidden'}
          animate={reduceMotion ? 'still' : undefined}
          whileInView={reduceMotion ? undefined : 'visible'}
          viewport={{ once: true, amount: 0.35 }}
        >
          {headingWords.map((word, index) => (
            <Fragment key={`${word}-${index}`}>
              {index > 0 && ' '}
              <motion.span className="about-heading-word" variants={revealWord}>
                {word}
              </motion.span>
            </Fragment>
          ))}
        </motion.h2>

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
      </div>
    </section>
  );
};

export default About;
