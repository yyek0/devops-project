import { motion, useReducedMotion } from 'framer-motion';
import LiquidGlass from './LiquidGlass';
import './Intro.css';

function Intro() {
  const shouldReduceMotion = useReducedMotion();

  return (
    <section id="intro" className="intro-section" aria-labelledby="intro-heading">
      <LiquidGlass className="intro-content" theme="light">
        <motion.h2
          id="intro-heading"
          className="intro-heading"
          initial={shouldReduceMotion ? false : { opacity: 0, y: 20 }}
          whileInView={shouldReduceMotion ? undefined : { opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.7, ease: [0.25, 0.1, 0.25, 1] }}
        >
          Технология, которую можно понять
        </motion.h2>
      </LiquidGlass>
    </section>
  );
}

export default Intro;
