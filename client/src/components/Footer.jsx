import React from 'react';

export default function Footer({ onNavigate }) {
  const handleHomeClick = (e) => {
    e.preventDefault();
    if (onNavigate) onNavigate('home');
  };

  return (
    <footer className="w-full bg-surface border-t-[1.5px] border-primary py-2.5">
      <div className="w-full px-gutter flex flex-col md:flex-row items-start md:items-center justify-between gap-space-sm font-label-sm text-label-sm text-on-surface-variant">
        <div className="flex items-center gap-space-xs flex-wrap">
          <span className="inline-block w-2 h-2 bg-secondary-container border border-primary dossier-beacon" aria-hidden="true" />
          <a
            href="#home"
            onClick={handleHomeClick}
            className="font-brand-xeroda text-[16px] leading-none text-primary font-bold dossier-link-sweep px-1 py-0.5"
          >
            NeuraGlance
          </a>
          <span className="text-outline" aria-hidden="true">//</span>
          <span className="uppercase tracking-wider text-primary">
            Turning reviews into clear, actionable insights.
          </span>
        </div>
        <div className="uppercase tracking-wider text-outline">
          © 2025 NEURAGLANCE. ALL RIGHTS RESERVED. CASE RECORDS PRESERVED ON-DEVICE.
        </div>
      </div>
    </footer>
  );
}
