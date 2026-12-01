import React, { useState, useEffect } from 'react';
import Header from './components/Header.jsx';
import Footer from './components/Footer.jsx';
import HomePage from './components/HomePage.jsx';
import AnalyzePage from './components/AnalyzePage.jsx';
import AboutPage from './components/AboutPage.jsx';
import ContactPage from './components/ContactPage.jsx';

const PAGE_TITLES = {
  home: '01 Home — NeuraGlance | The Review Dossier',
  analyze: '02 Analyze — NeuraGlance | Case Docket',
  about: '03 About — NeuraGlance | Forensic Manifesto',
  contact: '04 Contact — NeuraGlance | Transmission Desk',
};

export default function App() {
  const [currentPage, setCurrentPage] = useState('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    document.title = PAGE_TITLES[currentPage] || 'NeuraGlance — The Review Dossier';
  }, [currentPage]);

  const navigateTo = (page) => {
    setCurrentPage(page);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  return (
    <div className="bg-surface font-body-md text-on-surface min-h-screen flex flex-col antialiased selection:bg-secondary-container selection:text-primary">
      <a href="#main-content" className="skip-link">
        Skip to dossier content
      </a>

      <Header
        currentPage={currentPage}
        onNavigate={navigateTo}
        mobileMenuOpen={mobileMenuOpen}
        setMobileMenuOpen={setMobileMenuOpen}
      />

      <main id="main-content" tabIndex={-1} className="w-full bg-surface flex-1 flex flex-col focus:outline-none">
        <div key={currentPage} className="w-full flex-1 flex flex-col dossier-page-enter">
          {currentPage === 'home' && <HomePage onNavigate={navigateTo} />}
          {currentPage === 'analyze' && <AnalyzePage />}
          {currentPage === 'about' && <AboutPage onNavigate={navigateTo} />}
          {currentPage === 'contact' && <ContactPage onNavigate={navigateTo} />}
        </div>
      </main>

      <Footer onNavigate={navigateTo} />
    </div>
  );
}
