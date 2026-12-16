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
import PrivateRoute from './components/PrivateRoute';
import Dashboard from './pages/Dashboard';
import Login from './pages/Login';
import Privacy from './pages/Privacy';
import Consent from './pages/Consent';

function App() {
  const [leadProject, setLeadProject] = useState('');
  const path = window.location.pathname.replace(/\/+$/, '');

  if (path === '/privacy') return <Privacy />;
  if (path === '/consent') return <Consent />;

  if (path === '/login') {
    return <Login />;
  }

  if (path === '/dashboard') {
    return (
      <PrivateRoute>
        <Dashboard />
      </PrivateRoute>
    );
  }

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
