import React from 'react';

const NAV_ITEMS = [
  { id: 'home', label: '01 HOME' },
  { id: 'analyze', label: '02 ANALYZE' },
  { id: 'about', label: '03 ABOUT' },
  { id: 'contact', label: '04 CONTACT' },
];

export default function Header({ currentPage, onNavigate, mobileMenuOpen, setMobileMenuOpen }) {
  const handleLinkClick = (e, pageId) => {
    e.preventDefault();
    onNavigate(pageId);
  };

  return (
    <header className="sticky top-0 left-0 w-full z-50 bg-surface border-b-[1.5px] border-primary">
      <div className="h-14 w-full px-gutter flex items-center justify-between gap-space-sm">
        <div className="flex items-center gap-space-sm">
          <a
            href="#home"
            onClick={(e) => handleLinkClick(e, 'home')}
            className="font-brand-xeroda text-[25px] sm:text-[28px] leading-none tracking-normal text-primary font-bold dossier-link-sweep px-1.5 py-1"
          >
            NeuraGlance
          </a>
          <span className="hidden sm:inline-block px-space-xs py-0.5 border border-primary text-primary font-label-sm text-label-sm tracking-widest bg-surface-container-high transition-colors duration-200 hover:bg-secondary-container">
            [ DOSSIER SYS. 0427 ]
          </span>
        </div>

        <div className="flex items-center gap-space-sm">
          <nav
            id="primary-nav"
            aria-label="Primary"
            className={
              mobileMenuOpen
                ? 'dossier-drawer-enter flex md:flex items-stretch absolute top-14 left-0 w-full bg-surface border-b-[1.5px] border-primary md:static md:w-auto md:h-14 md:border-b-0 md:border-l md:border-r md:border-outline-variant shadow-[0_4px_0_#000000] md:shadow-none'
                : 'hidden md:flex items-stretch h-14 border-l border-r border-outline-variant'
            }
          >
            <ul className="flex flex-col md:flex-row w-full md:w-auto items-stretch list-none m-0 p-0">
              {NAV_ITEMS.map((item, idx) => {
                const isActive = currentPage === item.id;
                const isLast = idx === NAV_ITEMS.length - 1;
                return (
                  <li key={item.id} className="flex items-stretch">
                    <a
                      href={`#${item.id}`}
                      aria-current={isActive ? 'page' : undefined}
                      onClick={(e) => handleLinkClick(e, item.id)}
                      className={
                        isActive
                          ? 'w-full md:w-auto flex items-center px-space-md py-3 md:py-0 font-label-md text-label-md transition-all duration-200 uppercase bg-secondary-container text-primary font-bold border-b md:border-b-0 md:border-l md:border-r border-primary md:shadow-[inset_0_-3px_0_#000000]'
                          : `w-full md:w-auto flex items-center px-space-md py-3 md:py-0 font-label-md text-label-md text-on-surface-variant hover:text-primary hover:bg-surface-container transition-all duration-200 border-b border-outline-variant md:border-b-0 ${
                              isLast ? '' : 'md:border-r md:border-outline-variant'
                            } uppercase`
                      }
                    >
                      {item.label}
                    </a>
                  </li>
                );
              })}
            </ul>
          </nav>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((open) => !open)}
            aria-expanded={mobileMenuOpen}
            aria-controls="primary-nav"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden w-9 h-9 bg-surface-container-low text-primary flex items-center justify-center border-[1.5px] border-primary shadow-[2px_2px_0px_#000000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none dossier-btn-interactive"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              {mobileMenuOpen ? 'close' : 'menu'}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
