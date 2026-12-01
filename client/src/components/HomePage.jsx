import React from 'react';
import AnimatedNumber from './AnimatedNumber.jsx';
import LiveSparkline from './LiveSparkline.jsx';

const HERO_GUARANTEES = [
  {
    num: '01',
    title: 'PROVENANCE LOCK',
    body: 'Extracts verified buyer DOM reviews directly from resolved Amazon ASIN and Flipkart PID pages—never search-engine snippets.',
    delayClass: 'dossier-line-delay-1',
  },
  {
    num: '02',
    title: 'UNRATED FIDELITY',
    body: 'Missing ratings remain explicitly stamped NO RATING rather than guessed, rounded, or inflated into synthetic star counts.',
    delayClass: 'dossier-line-delay-2',
  },
  {
    num: '03',
    title: 'EDITORIAL QUARANTINE',
    body: 'Forum threads and tech press reviews sit in a hatched ancillary panel outside customer sentiment percentages.',
    delayClass: 'dossier-line-delay-3',
  },
];

const PIPELINE_STAGES = [
  { code: '01', label: 'LISTING RESOLUTION (ASIN / PID)', stageClass: 'dossier-stage-1' },
  { code: '02', label: 'PROVENANCE & DOM GATE', stageClass: 'dossier-stage-2' },
  { code: '03', label: 'ENGLISH & DEDUPE FILTER', stageClass: 'dossier-stage-3' },
  { code: '04', label: 'LOCAL NAIVE BAYES ABSA', stageClass: 'dossier-stage-4' },
];

const INDEX_ROWS = [
  {
    num: 1,
    tag: '[ ENGINE & METHOD ]',
    title: 'METHODOLOGY & MISSION',
    desc: 'On-device Naive Bayes ABSA (Aspect-Based Sentiment Analysis) parses syntax directly in localized runtime. Reviews are tokenized and scored without algorithmic promotion, affiliate collusion, or PR manipulation.',
    cta: 'READ DOSSIER [03] →',
    target: 'about',
  },
  {
    num: 2,
    tag: '[ SYSTEM SCANNER ]',
    title: 'INVESTIGATIVE ANALYSIS',
    desc: 'Cross-corroborate Amazon, Flipkart, and sovereign storefront feedback. Aspect polarity breaks down directly to structural integrity, thermal dissipation, battery endurance, and long-term acoustic degradation.',
    cta: 'LAUNCH CASE [02] →',
    target: 'analyze',
  },
  {
    num: 3,
    tag: '[ DESK CONDUIT ]',
    title: 'COMMUNICATIONS & API',
    desc: 'Direct operational conduit to our consumer telemetry architects and automated retail audit pipelines. Request unredacted bulk dataset exports, raw sentiment parses, or enterprise investigative pipelines.',
    cta: 'DISPATCH INQUIRY [04] →',
    target: 'contact',
  },
];

export default function HomePage({ onNavigate }) {
  const go = (e, page) => {
    e.preventDefault();
    onNavigate(page);
  };

  return (
    <div className="flex flex-col w-full">
      {/* ABOVE-THE-FOLD SINGLE-SCREEN OPENING: CASE STRIP + HERO */}
      <div className="w-full lg:min-h-[calc(100vh-3.5rem)] flex flex-col border-b-[1.5px] border-primary">
        {/* 1. TOP CASE STRIP */}
        <section className="relative w-full bg-surface-container-high border-b-[1.5px] border-primary px-margin-mobile md:px-margin py-1 flex flex-wrap items-center justify-between gap-y-1 select-none shrink-0">
          <span className="dossier-shimmer-layer" aria-hidden="true" />
          <div className="relative z-10 flex items-center gap-space-sm font-label-md text-label-md text-primary tracking-widest uppercase">
            <span
              className="inline-block w-2 h-2 bg-secondary-container border border-primary dossier-beacon"
              aria-hidden="true"
            />
            <span className="dossier-text-line">CASE DOSSIER REGISTRY // REF: NGL-2025-INDEX</span>
            <span className="text-outline" aria-hidden="true">/</span>
            <span className="hidden sm:inline dossier-text-line dossier-line-delay-1">
              CLASSIFICATION: UNBIASED CONSUMER TELEMETRY
            </span>
            <span className="text-outline hidden sm:inline" aria-hidden="true">/</span>
            <span className="font-bold bg-primary text-surface px-1">NO SPONSORED BIAS</span>
          </div>
          <div className="relative z-10 flex items-center gap-space-md font-label-sm text-label-sm text-on-surface-variant uppercase">
            <span>
              LOGGED INGESTION: <AnimatedNumber value={18402} duration={950} className="font-bold text-primary" /> RTS
            </span>
            <span className="text-outline" aria-hidden="true">·</span>
            <span>RUNTIME: ON-DEVICE LOCALIZED</span>
          </div>
        </section>

        {/* 2. HERO SECTION WITH VERTICAL LEDGER MARGIN */}
        <section className="w-full bg-surface flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0">
          {/* Left Editorial Axis Margin (Desktop 2 cols) */}
          <aside
            aria-label="Archival telemetry specification"
            className="hidden lg:flex lg:col-span-2 flex-col justify-between px-margin py-space-lg border-r-[1.5px] border-primary bg-surface-container-low select-none"
          >
            <div className="flex flex-col gap-space-sm">
              <div className="font-label-md text-label-md uppercase tracking-widest text-primary border-b border-outline-variant pb-space-xs dossier-text-line">
                [ ARCHIVAL SPEC ]
              </div>
              <div className="font-label-sm text-label-sm text-on-surface-variant flex flex-col gap-1">
                <span className="dossier-text-line dossier-line-delay-1">INDEX NO: 00-01-A</span>
                <span className="dossier-text-line dossier-line-delay-2">FORMAT: DOCKET RAW</span>
                <span className="dossier-text-line dossier-line-delay-3">CLEARANCE: PUBLIC</span>
                <span className="dossier-text-line dossier-line-delay-4">MODEL: ABSA-NB-v4</span>
              </div>
            </div>

            <div className="flex flex-col gap-space-md items-start w-full">
              <div className="w-full border border-outline-variant bg-surface p-1.5">
                <div className="flex justify-between font-label-sm text-[8px] text-outline uppercase mb-1">
                  <span>LIVE SIGNAL</span>
                  <span className="text-[#1F6B45] font-bold">ACTIVE</span>
                </div>
                <LiveSparkline className="h-14" showArea={true} />
              </div>
              <div className="font-label-md text-label-md uppercase tracking-wider text-primary [writing-mode:vertical-rl] rotate-180 flex items-center gap-2">
                <span className="w-1.5 h-6 bg-secondary-container border border-primary" aria-hidden="true" />
                SEC. 01 / THESIS STATEMENT
              </div>
            </div>
          </aside>

          {/* Main Hero Canvas (Desktop 10 cols) */}
          <div className="col-span-1 lg:col-span-10 p-gutter-mobile md:px-margin md:py-space-lg flex flex-col justify-between gap-space-md min-h-0">
            {/* Upper Band: Headline + Live Telemetry Monitor Card */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-space-lg items-stretch">
              <div className="xl:col-span-8 flex flex-col justify-between gap-space-sm">
                <div className="flex items-center gap-space-sm font-label-md text-label-md text-secondary tracking-widest uppercase dossier-text-line">
                  <span className="px-1.5 py-0.5 bg-secondary-container border border-primary font-bold text-primary">
                    DOSSIER ENTRY #01
                  </span>
                  <span>CROSS-PLATFORM SENTIMENT FORENSICS</span>
                </div>

                <h1 className="font-display-xl text-display-xl-mobile sm:text-[52px] lg:text-[62px] xl:text-[68px] text-primary font-extrabold uppercase tracking-tight leading-[0.94] text-left m-0">
                  <span className="block dossier-text-line dossier-line-delay-1">READ THE REVIEWS.</span>
                  <span className="relative inline-block mt-1.5 dossier-text-line dossier-line-delay-2">
                    <span
                      className="absolute inset-x-0 bottom-1 md:bottom-2 h-1/2 md:h-3/5 bg-secondary-container z-0 dossier-highlight-swipe"
                      aria-hidden="true"
                    />
                    <span className="relative z-10">SKIP THE NOISE.</span>
                  </span>
                </h1>

                <p className="font-body-lg text-[16px] lg:text-[17px] text-on-surface-variant max-w-2xl text-left leading-relaxed m-0 dossier-text-line dossier-line-delay-3">
                  NeuraGlance doesn’t flatter products. It investigates them. Every analysis is a verified case file:
                  a crystalline record of what real buyers documented, systematically decoupled from paid placement,
                  artificial retail syndication, and retail manufacturer PR.
                </p>

                <div className="pl-3.5 py-1 bg-surface-container-low border border-outline-variant dossier-quote-bar">
                  <p className="font-label-sm text-[11px] uppercase tracking-wider text-primary m-0 dossier-text-line dossier-line-delay-4">
                    PROTOCOL MANDATE: ZERO INVENTED RATINGS · MINIMUM VERIFIED THRESHOLD ENFORCED · ENGLISH &amp; DEDUPE GATES ACTIVE
                  </p>
                </div>
              </div>

              {/* Right Telemetry & Pipeline Monitor Card (Static Frame, Live Internal Numbers/Stages) */}
              <div className="xl:col-span-4 border-[1.5px] border-primary bg-surface-container-low shadow-[4px_4px_0px_#000000] dossier-border-pulse flex flex-col justify-between">
                <div className="relative bg-primary text-primary-fixed px-3 py-1.5 flex items-center justify-between font-label-sm text-[10px] uppercase tracking-wider">
                  <span className="dossier-shimmer-layer" aria-hidden="true" />
                  <span className="relative z-10 flex items-center gap-1.5 font-bold">
                    <span className="w-2 h-2 bg-secondary-container dossier-beacon" aria-hidden="true" />
                    FORENSIC TELEMETRY MONITOR
                  </span>
                  <span className="relative z-10 text-outline-variant">LIVE</span>
                </div>

                {/* Live Animated Counters */}
                <div className="grid grid-cols-3 border-b-[1.5px] border-primary bg-surface-container-lowest">
                  <div className="p-2.5 border-r border-outline-variant">
                    <div className="font-headline-sm text-[22px] font-black text-primary leading-none">
                      <AnimatedNumber value={18402} duration={1000} />
                    </div>
                    <div className="font-label-sm text-[9px] text-outline uppercase mt-1">AUDITED</div>
                  </div>
                  <div className="p-2.5 border-r border-outline-variant">
                    <div className="font-headline-sm text-[22px] font-black text-[#1F6B45] leading-none">
                      <AnimatedNumber value={99.4} decimals={1} suffix="%" duration={950} />
                    </div>
                    <div className="font-label-sm text-[9px] text-outline uppercase mt-1">SPAM BLOCKED</div>
                  </div>
                  <div className="p-2.5">
                    <div className="font-headline-sm text-[22px] font-black text-error leading-none">
                      <AnimatedNumber value={0} decimals={2} suffix="%" duration={700} />
                    </div>
                    <div className="font-label-sm text-[9px] text-outline uppercase mt-1">AD BIAS</div>
                  </div>
                </div>

                {/* Sequential Animated Pipeline Stages */}
                <div className="p-2.5 flex flex-col gap-1.5">
                  <div className="font-label-sm text-[9px] text-outline uppercase tracking-widest flex justify-between">
                    <span>VERIFICATION PIPELINE</span>
                    <span>ON-DEVICE ABSA</span>
                  </div>
                  {PIPELINE_STAGES.map((stage) => (
                    <div
                      key={stage.code}
                      className={`px-2 py-1 border font-label-sm text-[10px] uppercase flex items-center justify-between transition-colors ${stage.stageClass}`}
                    >
                      <span className="font-bold text-primary">
                        [{stage.code}] {stage.label}
                      </span>
                      <span className="text-[#1F6B45] font-bold">●</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Middle Band: 3-Column Core Dossier Guarantees Strip */}
            <div className="border-[1.5px] border-primary bg-surface-container-lowest grid grid-cols-1 md:grid-cols-3 shadow-[3px_3px_0px_#000000]">
              {HERO_GUARANTEES.map((item, idx) => (
                <div
                  key={item.num}
                  className={`p-3 md:p-3.5 dossier-row-interactive flex flex-col gap-1 border-t-2 border-t-transparent hover:border-t-secondary-container ${
                    idx < HERO_GUARANTEES.length - 1
                      ? 'border-b md:border-b-0 md:border-r-[1.5px] border-primary'
                      : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-label-sm text-[10px] font-bold uppercase tracking-wider text-primary dossier-text-line">
                      <span className="inline-block bg-secondary-container px-1 border border-primary mr-1.5">
                        {item.num}
                      </span>
                      {item.title}
                    </span>
                    <span className="font-label-sm text-[10px] text-outline" aria-hidden="true">
                      // VERIFIED
                    </span>
                  </div>
                  <p className={`font-body-md text-[13.5px] leading-snug text-on-surface-variant m-0 dossier-text-line ${item.delayClass}`}>
                    {item.body}
                  </p>
                </div>
              ))}
            </div>

            {/* Bottom Action Grid + Animated Horizontal Divider */}
            <div className="relative pt-space-md grid grid-cols-1 md:grid-cols-12 gap-space-md items-end">
              <div
                className="absolute top-0 left-0 right-0 h-[1.5px] bg-primary dossier-rule-draw"
                aria-hidden="true"
              />
              <div className="md:col-span-6 flex flex-col sm:flex-row items-start sm:items-center gap-space-md">
                <a
                  href="#analyze"
                  onClick={(e) => go(e, 'analyze')}
                  className="group inline-flex items-center justify-center px-space-lg py-3 bg-primary text-primary-fixed font-label-lg text-label-lg uppercase tracking-wider border-[1.5px] border-primary shadow-[4px_4px_0px_#fdd01c] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[2px_2px_0px_#fdd01c] active:translate-x-[4px] active:translate-y-[4px] active:shadow-none dossier-btn-interactive"
                >
                  <span>GET STARTED TODAY</span>
                  <span className="ml-2 transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true">
                    →
                  </span>
                </a>
                <a
                  href="#analyze"
                  onClick={(e) => go(e, 'analyze')}
                  className="inline-flex items-center justify-center px-space-md py-3 bg-surface-container-low text-primary font-label-md text-label-md uppercase tracking-wider border-[1.5px] border-primary hover:bg-secondary-container hover:shadow-[3px_3px_0px_#000000] active:translate-x-[2px] active:translate-y-[2px] dossier-btn-interactive"
                >
                  INSPECT LIVE INDEX [02]
                </a>
              </div>

              <div className="md:col-span-6 grid grid-cols-3 gap-space-xs font-label-sm text-label-sm border-[1.5px] border-primary p-space-sm bg-surface-container-lowest">
                <div className="border-r border-outline-variant pr-2">
                  <div className="text-outline uppercase">VERIFICATION</div>
                  <div className="font-bold text-primary">PROVENANCE DOM</div>
                </div>
                <div className="border-r border-outline-variant px-2">
                  <div className="text-outline uppercase">SYNTAX ENGINE</div>
                  <div className="font-bold text-primary">BAYESIAN ABSA</div>
                </div>
                <div className="pl-2">
                  <div className="text-outline uppercase">SPONSORED BIAS</div>
                  <div className="font-bold text-error uppercase">
                    <AnimatedNumber value={0} decimals={2} suffix="%" duration={700} /> TOLERANCE
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* 3. NUMBERED INDEX ROWS */}
      <section aria-labelledby="index-protocol-heading" className="w-full bg-surface-container-low border-b-[1.5px] border-primary">
        <div className="relative w-full bg-primary text-on-primary px-margin-mobile md:px-margin py-space-xs flex items-center justify-between font-label-sm text-label-sm uppercase tracking-wider">
          <span className="dossier-shimmer-layer" aria-hidden="true" />
          <span id="index-protocol-heading" className="relative z-10">
            INDEX PROTOCOL // DISCIPLINE ARCHIVES
          </span>
          <span className="relative z-10">
            0<AnimatedNumber value={3} duration={600} /> REPOSITORIES MOUNTED
          </span>
        </div>

        <div className="w-full flex flex-col">
          {INDEX_ROWS.map((row, idx) => (
            <div
              key={row.num}
              className={`w-full p-gutter-mobile md:p-margin dossier-row-interactive grid grid-cols-1 md:grid-cols-12 gap-space-md items-center border-l-4 border-l-transparent hover:border-l-secondary-container ${
                idx < INDEX_ROWS.length - 1 ? 'border-b-[1.5px] border-primary' : ''
              }`}
            >
              <div className="md:col-span-1">
                <span className="font-headline-lg text-headline-lg text-primary font-black tracking-tighter inline-block">
                  0<AnimatedNumber value={row.num} duration={650} />
                </span>
              </div>
              <div className="md:col-span-4 flex flex-col">
                <span className="font-label-sm text-label-sm text-secondary uppercase tracking-widest dossier-text-line">
                  {row.tag}
                </span>
                <h2 className="font-headline-md text-headline-md text-primary uppercase font-bold tracking-tight dossier-text-line dossier-line-delay-1">
                  {row.title}
                </h2>
              </div>
              <div className="md:col-span-5">
                <p className="font-body-md text-body-md text-on-surface-variant text-left dossier-text-line dossier-line-delay-2">
                  {row.desc}
                </p>
              </div>
              <div className="md:col-span-2 flex justify-start md:justify-end">
                <a
                  href={`#${row.target}`}
                  onClick={(e) => go(e, row.target)}
                  className="inline-flex items-center gap-1 font-label-md text-label-md text-primary uppercase font-bold border-b-[1.5px] border-primary dossier-link-sweep px-1.5 py-0.5"
                >
                  {row.cta}
                </a>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. SAMPLE CASE FILE PREVIEW (EXHIBIT A) */}
      <section aria-labelledby="exhibit-a-heading" className="w-full bg-surface p-gutter-mobile md:p-margin">
        <div className="w-full border-[1.5px] border-primary bg-surface-container shadow-[4px_4px_0px_#000000] relative">
          {/* Rubber Stamp Overlay — sits OVER the section header border like a physical stamp */}
          <div className="hidden sm:block sm:absolute right-6 -top-3 md:right-12 md:-top-3.5 select-none z-30">
            <div className="border-[3px] border-double border-[#1F6B45] bg-[#D8E6D5] text-[#1F6B45] px-space-md py-1 font-label-md text-label-md font-extrabold uppercase tracking-widest -rotate-3 shadow-[3px_3px_0px_#1F6B45] dossier-stamp-slam">
              VERIFIED AUDIT // <AnimatedNumber value={82} suffix="%" duration={900} /> ACCORD
            </div>
          </div>

          {/* Docket File Banner Header */}
          <div className="relative bg-primary text-surface px-space-md py-space-sm flex flex-wrap items-center justify-between border-b-[1.5px] border-primary gap-space-sm">
            <span className="dossier-shimmer-layer" aria-hidden="true" />
            <div className="relative z-10 flex items-center gap-space-sm">
              <span className="w-2.5 h-2.5 bg-secondary-container dossier-beacon" aria-hidden="true" />
              <span id="exhibit-a-heading" className="font-label-md text-label-md tracking-wider uppercase font-bold text-surface">
                EXHIBIT A: SAMPLE CASE FILE — SONY WH-1000XM5
              </span>
            </div>
            <div className="relative z-10 font-label-sm text-label-sm text-outline-variant tracking-widest uppercase sm:pr-64">
              SERIAL ARCHIVE // NGL-CASE-088194
            </div>
          </div>

          {/* File Content Workspace */}
          <div className="p-gutter-mobile md:p-margin grid grid-cols-1 lg:grid-cols-12 gap-space-lg relative">
            {/* Left Column: Visual Ledger & Evidence Media */}
            <div className="lg:col-span-5 flex flex-col gap-space-md">
              <div className="border-[1.5px] border-primary bg-surface-container-lowest p-space-xs relative">
                <img
                  className="w-full h-56 md:h-64 object-cover filter grayscale contrast-125 border border-outline-variant bg-surface-container-high transition-[filter] duration-300 hover:grayscale-0"
                  alt="Editorial close-up photographic macro shot of black matte noise cancelling headphones resting on an archival kraft paper workbench with technical schematics"
                  src="https://lh3.googleusercontent.com/aida-public/AB6AXuA8DVj8sgXJKs5HjbMTlkr71mBmRmaFc6gCir7e3xBjPYKD3DcPHAiXlyx5pbcsWaUTbWh56Xi88TPsOECqVCeUs2MNVnXui5FqZxYYODiKDdH4HrZ7X0gk2vXepNAtgz0zpS5QHKXxV31umg8LIrROA5y1cJdlY5YYfeybGSFTNXd-NvohtWQ7qi_rSHbUc1HiZbYZA79yfVguFFtkmF-6Yf7SXKNTJclLkrK3dO8"
                />
                <div className="mt-space-xs flex justify-between items-center font-label-sm text-label-sm text-on-surface-variant px-1">
                  <span>FIG 1.0: PHYSICAL SPECIMEN UNDER TELEMETRY</span>
                  <span className="font-bold">INSPECTION LAB C</span>
                </div>
              </div>

              {/* Structured Evidence Log */}
              <div className="border border-outline-variant bg-surface-container-lowest p-space-sm flex flex-col gap-1 font-label-sm text-label-sm">
                <div className="text-primary font-bold border-b border-outline-variant pb-1 flex justify-between">
                  <span>TELEMETRY METRICS</span>
                  <span>
                    CONFIDENCE: <AnimatedNumber value={98.4} decimals={1} suffix="%" duration={950} />
                  </span>
                </div>
                <div className="flex justify-between py-0.5 text-on-surface-variant">
                  <span>TOTAL BUYERS ON RECORD:</span>
                  <span className="text-primary font-bold">
                    <AnimatedNumber value={11} duration={800} /> VERIFIED CASES
                  </span>
                </div>
                <div className="flex justify-between py-0.5 text-on-surface-variant">
                  <span>CROSS-CORROBORATION:</span>
                  <span className="text-primary font-bold">AMAZON + BESTBUY</span>
                </div>
                <div className="flex justify-between py-0.5 text-on-surface-variant">
                  <span>CHRONIC DEFECT RATE:</span>
                  <span className="text-error font-bold">
                    <AnimatedNumber value={18.2} decimals={1} suffix="%" duration={850} /> REPORTED
                  </span>
                </div>
              </div>
            </div>

            {/* Right Column: Case Findings & Aspect Polarity */}
            <div className="lg:col-span-7 flex flex-col justify-between gap-space-md">
              <div className="flex flex-col gap-space-sm">
                <div className="font-label-sm text-label-sm text-secondary uppercase font-semibold dossier-text-line">
                  // FORENSIC ASPECT BREAKDOWN
                </div>
                <h3 className="font-headline-sm text-headline-sm text-primary uppercase font-bold dossier-text-line dossier-line-delay-1">
                  SUMMARY JUDGMENT: ACOUSTICS SUPERIOR; MECHANICAL FOLD ABANDONED.
                </h3>

                {/* Aspect Sentiment Bars */}
                <div className="flex flex-col gap-space-sm mt-space-sm">
                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between font-label-sm text-label-sm uppercase">
                      <span className="font-bold text-primary">BATTERY &amp; THERMAL DISSIPATION</span>
                      <span className="text-primary font-bold">
                        +<AnimatedNumber value={75} suffix="%" duration={850} /> POSITIVE ACCORD
                      </span>
                    </div>
                    <div className="w-full h-3 bg-surface-container-highest border border-primary flex overflow-hidden" aria-hidden="true">
                      <div className="h-full bg-primary dossier-bar-fill" style={{ width: '75%' }} />
                      <div className="h-full bg-secondary-container" style={{ width: '25%' }} />
                    </div>
                    <span className="font-label-sm text-label-sm text-outline">
                      Runtime reliably reaches 28.5 hrs under active LDAC compression. Minimal ear-cup heat buildup.
                    </span>
                  </div>

                  <div className="flex flex-col gap-1 pt-space-xs">
                    <div className="flex justify-between font-label-sm text-label-sm uppercase">
                      <span className="font-bold text-primary">ACOUSTIC CANCELLATION (ANC)</span>
                      <span className="text-primary font-bold">
                        +<AnimatedNumber value={89} suffix="%" duration={900} /> POSITIVE ACCORD
                      </span>
                    </div>
                    <div className="w-full h-3 bg-surface-container-highest border border-primary flex overflow-hidden" aria-hidden="true">
                      <div className="h-full bg-primary dossier-bar-fill" style={{ width: '89%' }} />
                      <div className="h-full bg-surface-container-highest" style={{ width: '11%' }} />
                    </div>
                    <span className="font-label-sm text-label-sm text-outline">
                      Auto-optimizer algorithm resolves mid-cabin engine hum with zero audible hiss.
                    </span>
                  </div>

                  <div className="flex flex-col gap-1 pt-space-xs">
                    <div className="flex justify-between font-label-sm text-label-sm uppercase">
                      <span className="font-bold text-error">FRICTION POINT: HEADBAND &amp; FOLDING HINGE</span>
                      <span className="text-error font-bold">
                        -<AnimatedNumber value={48} suffix="%" duration={850} /> ADVERSE CONCORD
                      </span>
                    </div>
                    <div className="w-full h-3 bg-surface-container-highest border border-primary flex overflow-hidden" aria-hidden="true">
                      <div className="h-full bg-error dossier-bar-fill" style={{ width: '48%' }} />
                      <div className="h-full bg-surface-container-highest" style={{ width: '52%' }} />
                    </div>
                    <span className="font-label-sm text-label-sm text-error">
                      Lack of fold-in hinges increases footprint by 40%. Headband induces crown discomfort after 120min.
                    </span>
                  </div>
                </div>

                {/* Review Pull Quote */}
                <div className="mt-space-md pl-space-md bg-surface-container-lowest p-space-sm border border-outline-variant dossier-quote-bar transition-colors duration-200 hover:bg-surface">
                  <blockquote className="font-body-quote text-body-quote italic text-primary m-0">
                    “The noise cancelling is surgical, but removing the collapsible swivel hinge was an absolute
                    regression. It takes up half my courier bag.”
                  </blockquote>
                  <div className="mt-space-xs font-label-sm text-label-sm text-on-surface-variant flex flex-wrap items-center justify-between gap-2">
                    <span>VERIFIED BUYER HASH: #B9-4402A</span>
                    <span>STOREFRONT: VERIFIED DIRECT PURCHASE</span>
                  </div>
                </div>
              </div>

              {/* Bottom Action Bar within Exhibit Card */}
              <div className="pt-space-md border-t border-outline-variant flex flex-wrap items-center justify-between gap-space-sm">
                <div className="font-label-sm text-label-sm text-on-surface-variant">
                  FULL RECORD CONTAINS: RAW SYNTAX TREES, CHRONIC FAIL PATTERNS, BUYER DISTRIBUTIONS.
                </div>
                <a
                  href="#analyze"
                  onClick={(e) => go(e, 'analyze')}
                  className="inline-flex items-center gap-space-xs px-space-md py-space-sm bg-primary text-primary-fixed font-label-md text-label-md uppercase tracking-wider border border-primary hover:bg-secondary-container hover:text-primary active:translate-x-[2px] active:translate-y-[2px] shadow-[2px_2px_0px_#000000] dossier-btn-interactive"
                >
                  <span>INSPECT FULL CASE RECORD</span>
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    arrow_forward
                  </span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. ARCHIVAL TELEMETRY FOOTNOTE TICKER */}
      <section className="relative w-full bg-surface-container-high border-t-[1.5px] border-primary px-margin-mobile md:px-margin py-space-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-space-sm">
        <span className="dossier-shimmer-layer" aria-hidden="true" />
        <div className="relative z-10 flex flex-wrap items-center gap-space-md font-label-sm text-label-sm text-primary uppercase">
          <span className="font-bold bg-secondary-container px-1 border border-primary">
            LIVE INGESTION ACTIVE
          </span>
          <span>
            INDEXING <AnimatedNumber value={1290} duration={900} className="font-bold" /> REVIEWS / MINUTE
          </span>
          <span className="text-outline" aria-hidden="true">|</span>
          <span>SERVER: LOCAL STORAGE SANDBOX</span>
        </div>
        <div className="relative z-10 font-label-sm text-label-sm text-on-surface-variant uppercase">
          SECURED BY NEURAGLANCE FORENSIC CORE • ZERO TRACKERS DEPLOYED
        </div>
      </section>
    </div>
  );
}
