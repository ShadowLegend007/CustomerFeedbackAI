import React from 'react';
import AnimatedNumber from './AnimatedNumber.jsx';

const TEAM_MEMBERS = [
  {
    initials: 'AD',
    id: '#0427-01',
    badgeClass: 'bg-primary text-primary-fixed',
    tag: 'OPERATIVE LEAD',
    name: 'Abhirup Datta Khan',
    role: 'Lead AI & NLP Architect',
    bio: 'Aspect-based sentiment models, token polarity extraction, and on-device quantization.',
  },
  {
    initials: 'SM',
    id: '#0427-02',
    badgeClass: 'bg-secondary-container text-primary',
    tag: 'NETWORK HARNESS',
    name: 'Subhodeep Mondal',
    role: 'Full Stack & Pipeline Engineer',
    bio: 'Fault-tolerant crawlers, parsing pipelines, and provenance-preserving anti-bot mitigation.',
  },
  {
    initials: 'BD',
    id: '#0427-03',
    badgeClass: 'bg-primary text-primary-fixed',
    tag: 'SYSTEM DESIGN',
    name: 'Bhaskar Das',
    role: 'Product & Interface Designer',
    bio: 'High-density typographic UX and tactile dossier synthesis for multidimensional feedback.',
  },
  {
    initials: 'SM',
    id: '#0427-04',
    badgeClass: 'bg-surface-container-high text-primary',
    tag: 'CORPUS INTEGRITY',
    name: 'Samayeeta Maitra',
    role: 'Data Quality Specialist',
    bio: 'Anti-spam heuristics, astroturfing detection, and multilingual review gate verification.',
  },
];

const PILLARS = [
  {
    title: '01 / INTEGRITY',
    badge: 'DATA VERIFICATION',
    badgeClass: 'bg-primary text-primary-fixed',
    desc: 'Filters AI-generated regurgitations, incentivized endorsements, and retail fabrications via strict provenance checks.',
    metricLabel: 'FILTER EFFICACY:',
    metricVal: 99.42,
    metricDecimals: 2,
    metricSuffix: '%',
    barWidth: '99%',
    barColor: 'bg-primary',
  },
  {
    title: '02 / PRIVACY',
    badge: 'ON-DEVICE RUNTIME',
    badgeClass: 'bg-secondary-container text-primary border border-primary',
    desc: 'Localized Naive Bayes ABSA evaluates syntax right inside your node with zero external LLM calls or cloud leaks.',
    metricLabel: 'QUERY LATENCY:',
    metricVal: 12,
    metricDecimals: 0,
    metricSuffix: 'ms LOCAL',
    barWidth: '25%',
    barColor: 'bg-secondary-container',
  },
  {
    title: '03 / CORROBORATION',
    badge: 'CROSS-AUDIT',
    badgeClass: 'bg-surface text-primary border border-primary',
    desc: 'Cross-audits verified storefronts simultaneously to isolate systemic product flaws from regional noise.',
    metricLabel: 'NODE REACH:',
    metricVal: 14,
    metricDecimals: 0,
    metricSuffix: ' RETAIL NODES',
    barWidth: '88%',
    barColor: 'bg-primary',
  },
];

export default function AboutPage({ onNavigate }) {
  const handleAnalyzeClick = (e) => {
    e.preventDefault();
    if (onNavigate) onNavigate('analyze');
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
          <span className="text-on-surface-variant hidden sm:inline">THE METHODOLOGICAL MANIFESTO</span>
          <span className="bg-surface-container-high px-1.5 border border-primary text-[10px]">
            SYS_DOC #NG-2025-03M
          </span>
        </div>

        {/* Physical-style overlapping stamp floating cleanly across section divider */}
        <div className="relative z-30 md:translate-y-2.5 -rotate-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-[#D8E6D5] border-[2px] border-double border-[#1F6B45] text-[#1F6B45] font-label-sm text-[10px] uppercase font-bold tracking-widest shadow-[2px_2px_0px_#1F6B45] dossier-stamp-slam">
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
            verified
          </span>
          <span>VERIFIED OBJECTIVITY // ZERO SPONSORED BIAS</span>
        </div>
      </section>

      {/* FORENSIC MANIFESTO HERO + EXHIBIT A */}
      <section className="w-full px-gutter-mobile md:px-6 py-3.5 border-b-[1.5px] border-primary bg-surface">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Left Manifesto */}
          <div className="lg:col-span-7 flex flex-col justify-between gap-2.5 lg:pr-5 lg:border-r-[1.5px] border-primary">
            <div>
              <div className="flex items-center gap-2 font-label-sm text-[10px] text-outline uppercase tracking-widest mb-1 dossier-text-line">
                <span>[ AUTOPSY REGISTRY 004 ]</span>
                <span className="w-6 h-[1px] bg-outline" aria-hidden="true" />
                <span>EVALUATION PROTOCOL</span>
              </div>
              <h1 className="font-headline-lg text-[26px] sm:text-[32px] xl:text-[38px] font-extrabold uppercase tracking-tight text-primary leading-[1.02] m-0">
                <span className="dossier-text-line inline-block">REVIEWS ARE BROKEN.</span>{' '}
                <span className="relative inline-block px-2 py-0.5 border border-primary dossier-text-line dossier-line-delay-1">
                  <span
                    className="absolute inset-0 bg-secondary-container z-0 dossier-highlight-swipe"
                    aria-hidden="true"
                  />
                  <span className="relative z-10">WE RUN THE AUTOPSY.</span>
                </span>
              </h1>
            </div>

            <div className="pl-3.5 dossier-quote-bar">
              <p className="font-body-md text-[15px] text-primary italic leading-snug m-0 dossier-text-line dossier-line-delay-2">
                NeuraGlance distills genuine consumer feedback into unvarnished aspect-level intelligence using
                transparent on-device machine learning—never sponsored fluff.
              </p>
            </div>

            <div className="p-2 bg-surface-container border border-primary flex flex-wrap items-center justify-between gap-2 font-label-sm text-[10px]">
              <div>
                <span className="text-outline uppercase">RUNTIME:</span>{' '}
                <span className="font-bold text-primary">ON-DEVICE ABSA</span>
              </div>
              <div>
                <span className="text-outline uppercase">TELEMETRY:</span>{' '}
                <span className="font-bold text-primary">0% CLOUD RETENTION</span>
              </div>
              <div>
                <span className="text-outline uppercase">CORPUS:</span>{' '}
                <span className="font-bold text-primary">PROVENANCE GATED</span>
              </div>
            </div>
          </div>

          {/* Right Exhibit A + Discrepancy Stamp */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-2">
            <div className="border-[1.5px] border-primary bg-surface-container-low shadow-[3px_3px_0px_#000000]">
              <div className="bg-primary px-2.5 py-1 flex items-center justify-between font-label-sm text-[10px] text-primary-fixed uppercase tracking-wider">
                <span>EXHIBIT A // SPECTRAL REVIEW DECAY</span>
                <span>FIG 01.3</span>
              </div>
              <div className="p-2 grid grid-cols-12 gap-2.5 items-center">
                <div className="col-span-5 h-20 border border-outline relative overflow-hidden bg-surface-container-high">
                  <img
                    className="w-full h-full object-cover grayscale contrast-125 transition-[filter] duration-300 hover:grayscale-0"
                    alt="Forensic archival evidence stacked redacted consumer review reports"
                    src="https://lh3.googleusercontent.com/aida-public/AB6AXuCE2ykjBnxGxdxSm0eN1I6zHxD-jNFR3cf7eG2_DuTDUarOgtKtoOggt_ume5y9WgHh26ahBKQrx1L0WOloS10tP89pUC773wHIbRpCuZ4PStkX9JqhrkTT62lXscroTv2zyqGfW55lEJ5Fo6W6gFYpwEsQcaN_vvGPl4bBudRPCAmdWfolnknsb4sALUQdgLXiXWXlEeeaWWQxtszh-Uas_A-nQBM-AobAHFtCdMY"
                  />
                </div>
                <div className="col-span-7 font-label-sm text-[10px] space-y-1 text-on-surface-variant">
                  <div className="flex justify-between border-b border-outline-variant pb-1">
                    <span>ASTROTURF INDEX</span>
                    <span className="font-bold text-error">
                      <AnimatedNumber value={94.8} decimals={1} suffix="%" duration={900} /> (CRITICAL)
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>ORGANIC VARIANCE</span>
                    <span className="font-bold text-[#1F6B45]">
                      <AnimatedNumber value={5.2} decimals={1} suffix="%" duration={850} />
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="p-2 bg-[#F0D5D0] border-[2px] border-double border-[#C22E19] flex items-center gap-2 relative z-20 rotate-[0.5deg]">
              <span className="material-symbols-outlined text-[#C22E19] text-[18px] shrink-0" aria-hidden="true">
                gavel
              </span>
              <div className="font-label-sm text-[10px] text-[#C22E19] uppercase tracking-wide leading-tight">
                <strong>DISCREPANCY LOG:</strong> Non-verified snippets &amp; non-English reviews are strictly
                quarantined before scoring.
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* METHODOLOGICAL FOUNDATION: 3-COL HORIZONTAL MATRIX */}
      <section className="w-full px-gutter-mobile md:px-6 py-3 border-b-[1.5px] border-primary bg-surface-container-low">
        <div className="flex items-center justify-between mb-2">
          <h2 className="font-headline-sm text-[16px] uppercase tracking-tight text-primary font-bold m-0 dossier-text-line">
            METHODOLOGICAL FOUNDATION // TRIPLE-TIER MATRIX
          </h2>
          <span className="font-label-sm text-[10px] text-outline uppercase hidden sm:inline">
            [ DECONSTRUCTION PIPELINE ]
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 border-[1.5px] border-primary shadow-[3px_3px_0px_#000000] bg-surface">
          {PILLARS.map((pillar, idx) => (
            <div
              key={pillar.title}
              className={`p-3 flex flex-col justify-between gap-2 dossier-row-interactive ${
                idx < PILLARS.length - 1 ? 'border-b md:border-b-0 md:border-r border-primary' : ''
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
                <div className="flex justify-between text-on-surface-variant">
                  <span>{pillar.metricLabel}</span>
                  <span className="font-bold text-primary">
                    <AnimatedNumber
                      value={pillar.metricVal}
                      decimals={pillar.metricDecimals}
                      suffix={pillar.metricSuffix}
                      duration={900}
                    />
                  </span>
                </div>
                <div className="w-full bg-surface-container-high h-1.5 border border-primary overflow-hidden" aria-hidden="true">
                  <div className={`${pillar.barColor} h-full dossier-bar-fill`} style={{ width: pillar.barWidth }} />
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* PERSONNEL ROSTER (4 COLUMNS ON DESKTOP) + LAUNCH CTA */}
      <section className="w-full px-gutter-mobile md:px-6 py-3 bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div>
            <span className="font-label-sm text-[10px] text-outline uppercase tracking-widest block">
              [ PERSONNEL DOSSIER 01-04 ]
            </span>
            <h2 className="font-headline-sm text-[16px] uppercase tracking-tight text-primary font-bold m-0 dossier-text-line">
              THE INVESTIGATORS &amp; SYSTEM ARCHITECTS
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

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {TEAM_MEMBERS.map((member) => (
            <article
              key={member.id}
              className="border-[1.5px] border-primary bg-surface-container-low shadow-[3px_3px_0px_#000000] flex flex-col justify-between"
            >
              <div className={`px-3 py-1.5 flex items-center justify-between border-b border-primary ${member.badgeClass}`}>
                <span className="font-headline-sm text-[20px] font-black tracking-tighter">
                  {member.initials}
                </span>
                <span className="font-label-sm text-[9px] uppercase tracking-widest opacity-80">
                  {member.id}
                </span>
              </div>
              <div className="p-2.5 flex flex-col gap-1 flex-1 bg-surface dossier-row-interactive">
                <span className="font-label-sm text-[9px] text-secondary uppercase font-bold tracking-wider">
                  {member.tag}
                </span>
                <h3 className="font-headline-sm text-[15px] uppercase font-extrabold text-primary leading-tight m-0 dossier-text-line">
                  {member.name}
                </h3>
                <span className="font-label-sm text-[10px] text-on-surface-variant font-medium">
                  {member.role}
                </span>
                <p className="font-body-md text-[12.5px] text-on-surface-variant leading-snug mt-1 m-0 dossier-text-line dossier-line-delay-1">
                  {member.bio}
                </p>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
