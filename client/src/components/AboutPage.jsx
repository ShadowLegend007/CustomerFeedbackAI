import React, { useState } from 'react';

const OWNER_RESPONSIBILITIES = [
  'Project conceptualisation and initial backend development.',
  'Complete backend redevelopment.',
  'Frontend redesign and implementation.',
  'System integration, refinement, and final implementation.',
];

const ORIGINAL_CONTRIBUTORS = [
  {
    id: 'abhirup',
    name: 'Abhirup Dutta Khan',
    contributions: [
      'Suggested the name NeuraGlance.',
      'Developed the primary frontend of the initial project.',
    ],
  },
  {
    id: 'bhaskar',
    name: 'Bhaskar Das',
    contributions: [
      "Assisted in developing the initial frontend and contributed to building the project's first interface.",
    ],
  },
  {
    id: 'samayeeta',
    name: 'Samayeeta Maitra',
    contributions: [
      'Prepared the project presentation and helped communicate the concept and proposed implementation during the hackathon.',
    ],
  },
];

const METHODOLOGY_PILLARS = [
  {
    title: '01 / REVIEW ANALYSIS',
    badge: 'NLP PIPELINE',
    badgeClass: 'bg-primary text-primary-fixed',
    desc: 'Collects public Amazon and Flipkart customer reviews from product queries or direct links and evaluates sentence polarity using a local Naive Bayes classifier paired with lexicon scoring.',
    metaLabel: 'CLASSIFICATION:',
    metaValue: 'NAIVE BAYES + LEXICON',
    barColor: 'bg-primary',
  },
  {
    title: '02 / AUTHENTICITY ASSESSMENT',
    badge: 'SOURCE FILTERING',
    badgeClass: 'bg-secondary-container text-primary border border-primary',
    desc: 'Verifies listing provenance, drops search snippets, non-review domains, ads, and non-English text, deduplicates repeated entries, and withholds results when verified review volume is too low.',
    metaLabel: 'MINIMUM GATE:',
    metaValue: '5 VERIFIED REVIEWS',
    barColor: 'bg-secondary-container',
  },
  {
    title: '03 / PRODUCT INSIGHT',
    badge: 'ASPECT & TOPICS',
    badgeClass: 'bg-surface text-primary border border-primary',
    desc: 'Applies part-of-speech noun-phrase tagging and TF-IDF term extraction to group recurring topics into aspect-based sentiment breakdowns, highlights, and drawbacks.',
    metaLabel: 'OUTPUT:',
    metaValue: 'TOP ASPECTS · PROS & CONS',
    barColor: 'bg-primary',
  },
];

export default function AboutPage({ onNavigate }) {
  const [expandedContributors, setExpandedContributors] = useState({});

  const handleAnalyzeClick = (e) => {
    e.preventDefault();
    if (onNavigate) onNavigate('analyze');
  };

  const toggleContributor = (id) => {
    setExpandedContributors((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  return (
    <div className="flex flex-col w-full flex-1 justify-between">
      {/* TOP DOSSIER MARGIN INDEX — No overflow-hidden so the rubber stamp sits freely over the section border */}
      <section className="relative w-full px-gutter-mobile md:px-6 py-2 border-b-[1.5px] border-primary bg-surface-container-low flex flex-wrap items-center justify-between gap-2">
        <span className="dossier-shimmer-layer" aria-hidden="true" />
        <div className="relative z-10 flex flex-wrap items-center gap-space-xs font-label-sm text-label-sm uppercase tracking-wider text-primary">
          <span className="w-2 h-2 bg-primary inline-block dossier-beacon" aria-hidden="true" />
          <span className="font-bold">DOSSIER ARCHIVE // SEC. 03</span>
          <span className="text-outline" aria-hidden="true">•</span>
          <span className="text-on-surface-variant hidden sm:inline">PROJECT HISTORY &amp; METHODOLOGY</span>
          <span className="bg-surface-container-high px-1.5 border border-primary text-[10px]">
            AIGNITE 23 → V4 REBUILD
          </span>
        </div>

        {/* Physical-style overlapping stamp floating cleanly across section divider */}
        <div className="relative z-30 md:translate-y-2.5 -rotate-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-[#D8E6D5] border-[2px] border-double border-[#1F6B45] text-[#1F6B45] font-label-sm text-[10px] uppercase font-bold tracking-widest shadow-[2px_2px_0px_#1F6B45] dossier-stamp-slam">
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
            verified
          </span>
          <span>REVIEW TRANSPARENCY // UNBIASED INSIGHT</span>
        </div>
      </section>

      {/* PROJECT INTRODUCTION + ORIGIN CHRONOLOGY */}
      <section className="w-full px-gutter-mobile md:px-6 py-3.5 border-b-[1.5px] border-primary bg-surface">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Left Introduction */}
          <div className="lg:col-span-7 flex flex-col justify-between gap-3 lg:pr-5 lg:border-r-[1.5px] border-primary">
            <div>
              <div className="flex items-center gap-2 font-label-sm text-[10px] text-outline uppercase tracking-widest mb-1.5 dossier-text-line">
                <span>[ ORIGIN // 2ND YEAR → 4TH YEAR ]</span>
                <span className="w-6 h-[1px] bg-outline" aria-hidden="true" />
                <span>AIGNITE 23 · HIT KOLKATA</span>
              </div>
              <h1 className="font-headline-lg text-[24px] sm:text-[28px] xl:text-[34px] font-extrabold uppercase tracking-tight text-primary leading-[1.06] m-0">
                <span className="dossier-text-line inline-block mb-1">
                  REVIEWS AREN&apos;T ALWAYS{' '}
                  <span className="sm:whitespace-nowrap">WHAT THEY SEEM.</span>
                </span>{' '}
                <span className="relative inline-block px-2.5 py-0.5 border border-primary overflow-hidden dossier-text-line dossier-line-delay-1">
                  <span
                    className="absolute -inset-1 bg-secondary-container z-0 dossier-highlight-swipe"
                    aria-hidden="true"
                  />
                  <span className="relative z-10">WE LOOK BEYOND THE STARS.</span>
                </span>
              </h1>
            </div>

            <div className="pl-3.5 dossier-quote-bar">
              <p className="font-body-md text-[15px] text-primary italic leading-snug m-0 dossier-text-line dossier-line-delay-2">
                NeuraGlance is a consumer-review analysis project designed to examine product feedback, identify
                potentially misleading or unreliable reviews, and help users make more informed purchasing decisions.
              </p>
            </div>

            <div className="p-2.5 bg-surface-container border border-primary grid grid-cols-1 sm:grid-cols-3 gap-2 font-label-sm text-[10px]">
              <div>
                <span className="text-outline uppercase">INITIAL IDEA:</span>{' '}
                <span className="font-bold text-primary">2ND YEAR HACKATHON</span>
              </div>
              <div className="sm:border-l sm:border-outline-variant sm:pl-2">
                <span className="text-outline uppercase">SHOWCASED:</span>{' '}
                <span className="font-bold text-primary">AIGNITE 23 · HIT KOLKATA</span>
              </div>
              <div className="sm:border-l sm:border-outline-variant sm:pl-2">
                <span className="text-outline uppercase">CURRENT BUILD:</span>{' '}
                <span className="font-bold text-primary">4TH-YEAR REDEVELOPMENT</span>
              </div>
            </div>
          </div>

          {/* Right Exhibit A Timeline + Revision Record */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-2.5">
            <div className="border-[1.5px] border-primary bg-surface-container-low shadow-[3px_3px_0px_#000000] flex-1 flex flex-col">
              <div className="bg-primary px-2.5 py-1 flex items-center justify-between font-label-sm text-[10px] text-primary-fixed uppercase tracking-wider">
                <span>EXHIBIT A // PROJECT CHRONOLOGY</span>
                <span>2ND → 4TH YR</span>
              </div>
              <div className="p-2.5 grid grid-cols-12 gap-3 items-center flex-1">
                <div className="col-span-5 h-24 border border-outline relative overflow-hidden bg-surface-container-high">
                  <img
                    className="w-full h-full object-cover grayscale contrast-125 transition-[filter] duration-300 hover:grayscale-0"
                    alt="Archival evidence stacked consumer review documentation"
                    src="https://lh3.googleusercontent.com/aida-public/AB6AXuCE2ykjBnxGxdxSm0eN1I6zHxD-jNFR3cf7eG2_DuTDUarOgtKtoOggt_ume5y9WgHh26ahBKQrx1L0WOloS10tP89pUC773wHIbRpCuZ4PStkX9JqhrkTT62lXscroTv2zyqGfW55lEJ5Fo6W6gFYpwEsQcaN_vvGPl4bBudRPCAmdWfolnknsb4sALUQdgLXiXWXlEeeaWWQxtszh-Uas_A-nQBM-AobAHFtCdMY"
                  />
                </div>
                <div className="col-span-7 font-label-sm text-[10px] space-y-1.5 text-on-surface-variant">
                  <div className="flex justify-between gap-2 border-b border-outline-variant pb-1.5">
                    <span>INITIAL V1</span>
                    <span className="font-bold text-primary text-right">2ND YEAR HACKATHON</span>
                  </div>
                  <div className="flex justify-between gap-2 border-b border-outline-variant pb-1.5">
                    <span>EVENT</span>
                    <span className="font-bold text-primary text-right">AIGNITE 23 (HIT KOLKATA)</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>CURRENT V4</span>
                    <span className="font-bold text-[#1F6B45] text-right">4TH-YEAR REDEVELOPMENT</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="p-2.5 bg-[#F0D5D0] border-[2px] border-double border-[#C22E19] flex items-center gap-2 relative z-20 rotate-[0.5deg]">
              <span className="material-symbols-outlined text-[#C22E19] text-[18px] shrink-0" aria-hidden="true">
                gavel
              </span>
              <div className="font-label-sm text-[10px] text-[#C22E19] uppercase tracking-wide leading-tight">
                <strong>PROJECT RECORD:</strong> Originally built in my 2nd year for AIGNITE 23 with friends;
                extensively redeveloped in my 4th year with an all-new frontend and backend.
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* METHODOLOGY & TECHNICAL FOUNDATION: 3-COL HORIZONTAL MATRIX */}
      <section className="w-full px-gutter-mobile md:px-6 py-3 border-b-[1.5px] border-primary bg-surface-container-low">
        <div className="flex items-center justify-between mb-2">
          <h2 className="font-headline-sm text-[16px] uppercase tracking-tight text-primary font-bold m-0 dossier-text-line">
            METHODOLOGY &amp; TECHNICAL FOUNDATION
          </h2>
          <span className="font-label-sm text-[10px] text-outline uppercase hidden sm:inline">
            [ WORKING PRINCIPLES ]
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 border-[1.5px] border-primary shadow-[3px_3px_0px_#000000] bg-surface">
          {METHODOLOGY_PILLARS.map((pillar, idx) => (
            <div
              key={pillar.title}
              className={`p-3 flex flex-col justify-between gap-2 dossier-row-interactive ${
                idx < METHODOLOGY_PILLARS.length - 1 ? 'border-b md:border-b-0 md:border-r border-primary' : ''
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-headline-sm text-[15px] font-bold text-primary dossier-text-line">
                    {pillar.title}
                  </span>
                  <span className={`px-1.5 py-0.5 font-label-sm text-[9px] uppercase font-bold ${pillar.badgeClass}`}>
                    {pillar.badge}
                  </span>
                </div>
                <p className="font-body-md text-[13px] text-primary leading-snug m-0 dossier-text-line dossier-line-delay-1">
                  {pillar.desc}
                </p>
              </div>

              <div className="font-label-sm text-[10px] space-y-1">
                <div className="flex justify-between text-on-surface-variant gap-2">
                  <span>{pillar.metaLabel}</span>
                  <span className="font-bold text-primary text-right">{pillar.metaValue}</span>
                </div>
                <div className="w-full bg-surface-container-high h-1.5 border border-primary overflow-hidden" aria-hidden="true">
                  <div className={`${pillar.barColor} h-full dossier-bar-fill`} style={{ width: '100%' }} />
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* PROJECT HISTORY & ACKNOWLEDGEMENTS */}
      <section className="w-full px-gutter-mobile md:px-6 py-3.5 bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <span className="font-label-sm text-[10px] text-outline uppercase tracking-widest block">
              [ DEVELOPMENT RECORD // 2ND YEAR → 4TH YEAR ]
            </span>
            <h2 className="font-headline-sm text-[16px] uppercase tracking-tight text-primary font-bold m-0 dossier-text-line">
              PROJECT HISTORY &amp; ACKNOWLEDGEMENTS
            </h2>
          </div>

          <a
            href="#analyze"
            onClick={handleAnalyzeClick}
            className="inline-flex items-center px-3 py-1.5 bg-primary text-primary-fixed font-label-sm text-[10px] font-bold uppercase tracking-wider border border-primary shadow-[3px_3px_0px_#fdd01c] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[2px_2px_0px_#fdd01c] active:translate-x-[3px] active:translate-y-[3px] active:shadow-none dossier-btn-interactive"
          >
            LAUNCH INVESTIGATION [02] →
          </a>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
          {/* Left Panel: Subhodeep Mondal */}
          <article className="lg:col-span-6 border-[1.5px] border-primary bg-surface-container-low shadow-[3px_3px_0px_#000000] flex flex-col">
            <div className="min-h-[38px] px-3.5 py-1.5 flex flex-wrap items-center justify-between gap-2 border-b border-primary bg-secondary-container text-primary">
              <span className="font-headline-sm text-[16px] font-black tracking-tighter leading-none">SM</span>
              <span className="font-label-sm text-[10px] uppercase tracking-widest font-bold leading-none">
                2ND-YEAR ORIGIN → 4TH-YEAR REDEVELOPMENT
              </span>
            </div>

            <div className="p-3.5 flex flex-col gap-3 bg-surface">
              <h3 className="font-headline-sm text-[18px] uppercase font-extrabold text-primary tracking-tight leading-tight m-0 dossier-text-line">
                SUBHODEEP MONDAL
              </h3>

              <div className="pl-3 dossier-quote-bar">
                <p className="font-body-md text-[13.5px] text-primary leading-relaxed m-0">
                  NeuraGlance began as a hackathon project during my second year of undergraduate studies. Following
                  its initial development and showcase, I undertook an extensive redevelopment during my fourth year,
                  rebuilding both the frontend and backend to bring the project to its present completed version.
                </p>
              </div>

              <ul className="m-0 p-0 list-none border border-outline-variant bg-surface-container-low divide-y divide-outline-variant">
                {OWNER_RESPONSIBILITIES.map((item, idx) => (
                  <li
                    key={item}
                    className="px-3 py-2.5 flex items-center gap-2.5 font-body-md text-[13px] text-primary leading-snug dossier-row-interactive"
                  >
                    <span className="font-label-sm text-[10px] font-bold bg-secondary-container border border-primary px-1.5 py-0.5 text-primary shrink-0 tabular-nums">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </article>

          {/* Right Panel: Contributors + Acknowledgements */}
          <article className="lg:col-span-6 border-[1.5px] border-primary bg-surface-container-low shadow-[3px_3px_0px_#000000] flex flex-col">
            <div className="min-h-[38px] px-3.5 py-1.5 flex flex-wrap items-center justify-between gap-2 border-b border-primary bg-surface-container-high text-primary">
              <span className="font-label-sm text-[10px] font-bold uppercase tracking-wider leading-none">
                PROJECT CONTRIBUTORS
              </span>
              <span className="font-label-sm text-[9.5px] uppercase tracking-wider font-medium text-on-surface-variant leading-none text-right">
                AIGNITE 23 · HERITAGE INSTITUTE OF TECHNOLOGY, KOLKATA
              </span>
            </div>

            <div className="p-3.5 flex flex-col gap-3 bg-surface">
              <div>
                <span className="font-label-sm text-[10px] text-on-surface-variant tracking-wide block mb-2">
                  Select a name to explore their involvement in the initial project.
                </span>

                <div className="flex flex-col gap-2">
                  {ORIGINAL_CONTRIBUTORS.map((person) => {
                    const isOpen = Boolean(expandedContributors[person.id]);
                    const panelId = `contributor-history-${person.id}`;
                    return (
                      <div
                        key={person.id}
                        className={`border transition-colors duration-150 ${
                          isOpen
                            ? 'border-primary bg-surface shadow-[2px_2px_0px_#1d1b19]'
                            : 'border-outline-variant bg-surface-container-low hover:border-primary'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleContributor(person.id)}
                          aria-expanded={isOpen}
                          aria-controls={panelId}
                          className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left cursor-pointer dossier-row-interactive ${
                            isOpen ? 'bg-surface-container' : ''
                          }`}
                        >
                          <span className="font-headline-sm text-[13.5px] font-bold text-primary">
                            {person.name}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 border font-label-sm text-[9px] uppercase tracking-wider shrink-0 ${
                              isOpen
                                ? 'bg-secondary-container border-primary text-primary font-bold'
                                : 'bg-surface border-outline-variant text-on-surface-variant'
                            }`}
                          >
                            {isOpen ? '− HIDE' : '+ VIEW'}
                          </span>
                        </button>

                        {isOpen && (
                          <div
                            id={panelId}
                            className="px-3 py-2 border-t border-outline-variant bg-surface dossier-drawer-enter"
                          >
                            <ul className="m-0 p-0 list-none space-y-1 font-body-md text-[12.5px] text-on-surface leading-snug">
                              {person.contributions.map((line) => (
                                <li key={line} className="flex items-start gap-2">
                                  <span
                                    className="w-1.5 h-1.5 bg-primary mt-1.5 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>{line}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="p-3 border border-outline-variant bg-surface-container-low">
                <span className="font-label-sm text-[10px] text-primary font-bold uppercase tracking-wider block mb-1.5">
                  ACKNOWLEDGEMENTS
                </span>
                <p className="font-body-md text-[13px] text-primary italic leading-relaxed m-0 pl-3 dossier-quote-bar">
                  “I would like to express my sincere appreciation to Abhirup Dutta Khan, Bhaskar Das, and Samayeeta
                  Maitra for their time, assistance, and contributions during the initial development of NeuraGlance.
                  Their support played a meaningful role in bringing the project to its first implementation and
                  showcasing it at AIGNITE 23, Heritage Institute of Technology, Kolkata.”
                </p>
              </div>
            </div>
          </article>
        </div>
      </section>
    </div>
  );
}
