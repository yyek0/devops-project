import { useState } from 'react';
import Header from './components/Header/Header';
import Hero from './components/Hero/Hero';
import Intro from './components/Intro';
import Projects from './components/Projects/Projects';
import Technologies from './components/Technologies/Technologies';
import About from './components/About/About';
import Reviews from './components/Reviews/Reviews';
import Steps from './components/Steps';
import LeadForm from './components/LeadForm/LeadForm';
import FAQ from './components/FAQ';
import Footer from './components/Footer/Footer'; // <-- Добавили импорт футера
import Contacts from './components/Contacts/Contacts';

function App() {
  const [leadProject, setLeadProject] = useState('');

  return (
    <>
      <Header />
      <main>
        <Hero />
        <Intro />
        {/* Проекты со скроллом, которые мы сделали */}
        <Projects onRequestPrice={setLeadProject} />
        <Technologies /> 
        <About />
        <Reviews />
        <Steps />
        <LeadForm project={leadProject} />
        <FAQ />
        <Contacts />
      </main>
      <Footer /> {/* <-- Добавили в самый низ */}
    </>
  );
}

export default App;
