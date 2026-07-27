import './Footer.css';
import { Logo } from '../Logo/Logo';
import { useState, useEffect } from 'react';



const Footer = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  
    useEffect(() => {
      const handleScroll = () => {
        setIsScrolled(window.scrollY > 50);
      };
      window.addEventListener('scroll', handleScroll);
      return () => window.removeEventListener('scroll', handleScroll);
    }, []);
  
    const closeMenu = () => {
      setIsMenuOpen(false);
      document.body.style.overflow = 'auto';
    };
  
    const scrollToTop = (e: React.MouseEvent) => {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      closeMenu();
    };

  return (
    <footer className="footer" id="contact">
      <div className="footer-container">
      <a href="#" onClick={scrollToTop} className="logo-wrapper" aria-label="Домобетон Главная">
          <Logo />
        </a>
        <div className="footer-copyright">
          &copy; 2026 ДОМОБЕТОН. Все права защищены.
        </div>
      </div>
    </footer>
  );
};

export default Footer;