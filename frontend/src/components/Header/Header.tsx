import { useState, useEffect } from 'react';
import { Logo } from '../Logo/Logo';
import './Header.css';

const Header = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 50);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const toggleMenu = () => {
    setIsMenuOpen(!isMenuOpen);
    document.body.style.overflow = !isMenuOpen ? 'hidden' : 'auto';
  };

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
    <header className={`header ${isScrolled ? 'scrolled' : ''}`}>
      <div className="header-container">
        
        {/* 2. Оставляем твой обработчик клика, а внутрь передаем компонент Logo */}
        <div onClick={scrollToTop} className="logo-wrapper" aria-label="Домобетон Главная">
          <Logo />
        </div>

        <nav className="desktop-nav">
          <a href="#projects">ПРОЕКТЫ</a>
          <a href="#technologies">ТЕХНОЛОГИИ</a>
          <a href="#about">О КОМПАНИИ</a> 
          <a href="#reviews">НАШИ КЛИЕНТЫ</a>
          <a href="#contacts">КОНТАКТЫ</a>
        </nav>

        <a href="#lead-form" className="btn-header">ОБСУДИТЬ ПРОЕКТ</a>

        <button 
          className={`hamburger ${isMenuOpen ? 'active' : ''}`} 
          onClick={toggleMenu}
        >
          <span></span><span></span><span></span>
        </button>
      </div>

      <div className={`mobile-menu ${isMenuOpen ? 'open' : ''}`}>
        <nav className="mobile-nav">
          <a href="#projects" onClick={closeMenu}>ПРОЕКТЫ</a>
          <a href="#technologies" onClick={closeMenu}>ТЕХНОЛОГИИ</a>
          <a href="#about" onClick={closeMenu}>О КОМПАНИИ</a>
          <a href="#reviews" onClick={closeMenu}>НАШИ КЛИЕНТЫ</a>
          <a href="#contacts" onClick={closeMenu}>КОНТАКТЫ</a>
          <a href="#lead-form" className="btn-mobile-nav" onClick={closeMenu}>ОБСУДИТЬ ПРОЕКТ</a>
        </nav>
      </div>
    </header>
  );
};

export default Header;