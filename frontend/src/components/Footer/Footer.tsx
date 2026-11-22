import './Footer.css';
import { Logo } from '../Logo/Logo';
const Footer = () => {
  const scrollToTop = (e: React.MouseEvent) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    document.body.style.overflow = 'auto';
  };

  return (
    <footer className="footer" id="contact">
      <div className="footer-container">
      <div onClick={scrollToTop} className="logo-wrapper" aria-label="Домобетон Главная">
          <Logo />
        </div>
        <div className="footer-copyright">
          &copy; 2026 ДОМОБЕТОН. Все права защищены.
        </div>
      </div>
    </footer>
  );
};

export default Footer;
