import React, { useState } from 'react';
import AnimatedNumber from './AnimatedNumber.jsx';
import LiveSparkline from './LiveSparkline.jsx';

export default function ContactPage() {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    nature: '',
    message: '',
    _gotcha: '',
  });
  const [feedback, setFeedback] = useState({ status: null, message: '' });

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (formData._gotcha) {
      return;
    }

    setFeedback({ status: 'loading', message: 'DISPATCHING...' });

    try {
      const data = new FormData();
      data.append('name', formData.name);
      data.append('email', formData.email);
      data.append('nature', formData.nature);
      data.append('message', formData.message);
      data.append('_gotcha', formData._gotcha);

      const response = await fetch('https://getform.io/f/bjjmgodb', {
        method: 'POST',
        body: data,
        headers: { Accept: 'application/json' },
      });

      if (response.ok) {
        setFeedback({
          status: 'success',
          message:
            'Your dossier query has been ingested into our engineering queue. Expect a reply within 12–24 business hours.',
        });
        setFormData({ name: '', email: '', nature: '', message: '', _gotcha: '' });
      } else {
        setFeedback({
          status: 'error',
          message: 'Dispatch transmission failed at gateway. Please wire contact@neuraglance.ai directly.',
        });
      }
    } catch (err) {
      setFeedback({
        status: 'error',
        message: 'Network obstruction while transmitting dispatch. Please try again shortly.',
      });
    }
  };

  const isLoading = feedback.status === 'loading';
  const isSuccess = feedback.status === 'success';
  const isError = feedback.status === 'error';

  return (
    <div className="flex flex-col w-full flex-1 justify-between">
      {/* MARGIN IDENTIFIER & FORENSIC METADATA STRIP — No overflow-hidden so rotated stamp sits above section line */}
      <section className="relative w-full bg-surface-container-low px-gutter py-2 border-b-[1.5px] border-primary">
        <span className="dossier-shimmer-layer" aria-hidden="true" />
        <div className="relative max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-space-sm font-label-sm text-[10px] text-on-surface-variant">
          <div className="relative z-10 flex items-center gap-space-sm flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-primary text-on-primary uppercase font-bold tracking-widest">
              <span className="w-1.5 h-1.5 bg-secondary-container dossier-beacon" aria-hidden="true" />
              COMMUNICATIONS TERMINAL
            </span>
            <span className="text-outline" aria-hidden="true">/</span>
            <span className="uppercase tracking-widest text-primary font-semibold">DOCKET REF: INQUIRY-2025</span>
            <span className="text-outline hidden sm:inline" aria-hidden="true">/</span>
            <span className="text-on-surface-variant hidden sm:inline">NODE: CCU-01 // 22.58° N, 88.43° E</span>
          </div>

          <div className="relative z-30 md:translate-y-2.5 -rotate-2 inline-block px-2.5 py-0.5 bg-surface-container-highest text-primary border-[1.5px] border-primary font-label-sm text-[10px] uppercase font-bold tracking-wider shadow-[2px_2px_0px_#000000] dossier-stamp-slam">
            [ DIRECT DISPATCH // ENCRYPTED STREAM ]
          </div>
        </div>
      </section>

      {/* MAIN SINGLE-SCREEN WORKSPACE */}
      <section className="w-full px-gutter py-3.5 flex-1 flex flex-col justify-center">
        <div className="max-w-7xl w-full mx-auto flex flex-col gap-3">
          {/* Editorial Heading */}
          <div className="relative flex flex-col md:flex-row md:items-end justify-between gap-2 pb-2.5">
            <span
              className="absolute bottom-0 left-0 right-0 h-[1.5px] bg-outline-variant dossier-rule-draw"
              aria-hidden="true"
            />
            <div>
              <div className="flex items-center gap-2 mb-0.5">
                <span className="font-label-sm text-[10px] uppercase text-secondary font-bold tracking-widest dossier-text-line">
                  TRANSMISSION DESK · SECTION 04
                </span>
                <span className="inline-block w-8 h-[2px] bg-secondary-container" aria-hidden="true" />
              </div>
              <h1 className="font-display-xl text-[30px] sm:text-[38px] xl:text-[44px] text-primary uppercase tracking-tighter leading-none m-0 dossier-text-line dossier-line-delay-1">
                DISPATCH AN{' '}
                <span className="relative inline-block px-1.5 border border-primary">
                  <span
                    className="absolute inset-0 bg-secondary-container z-0 dossier-highlight-swipe"
                    aria-hidden="true"
                  />
                  <span className="relative z-10">INQUIRY.</span>
                </span>
              </h1>
            </div>
            <p className="font-body-md text-[14.5px] text-on-surface-variant max-w-xl italic leading-snug m-0 dossier-text-line dossier-line-delay-2">
              Questions regarding on-device aspect extraction, enterprise API ingestion, or custom storefront audits?
              Lodge your record with our engineering desk.
            </p>
          </div>

          {/* 2-Column Asymmetric Docket Canvas */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* LEFT COLUMN: DOCKET FORM (Static container shadow — no popping) */}
            <div className="lg:col-span-8 bg-surface-container-low border-[1.5px] border-primary p-4 shadow-[4px_4px_0px_#000000] flex flex-col justify-between">
              <div className="flex items-center justify-between mb-3 bg-surface-container border border-outline-variant px-3 py-1.5">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-primary text-[16px]" aria-hidden="true">
                    terminal
                  </span>
                  <span className="font-label-md text-[11px] uppercase tracking-wider text-primary font-bold">
                    CASE FORM NO. NG-904-COMMS
                  </span>
                </div>
                <span className="font-label-sm text-[10px] text-on-surface-variant uppercase tracking-widest">
                  CLEARANCE: LEVEL-01
                </span>
              </div>

              <form className="space-y-3" onSubmit={handleSubmit}>
                <div className="visually-hidden" aria-hidden="true">
                  <label htmlFor="docket_clearance_node">Node Stamp</label>
                  <input
                    id="docket_clearance_node"
                    name="_gotcha"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={formData._gotcha}
                    onChange={handleChange}
                  />
                </div>

                {/* Row 1: Name + Email */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1">
                    <label
                      className="font-label-sm text-[10px] uppercase text-on-surface font-semibold tracking-wider"
                      htmlFor="corr_name"
                    >
                      01. CORRESPONDENT NAME *
                    </label>
                    <input
                      id="corr_name"
                      name="name"
                      type="text"
                      autoComplete="name"
                      required
                      value={formData.name}
                      onChange={handleChange}
                      placeholder="e.g. Alex Morgan"
                      className="w-full bg-surface border border-outline-variant border-b-[2px] border-b-primary py-1.5 px-2.5 font-label-md text-[12px] text-primary placeholder:text-outline/70 focus:bg-surface-container-lowest transition-colors"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label
                      className="font-label-sm text-[10px] uppercase text-on-surface font-semibold tracking-wider"
                      htmlFor="corr_email"
                    >
                      02. OFFICIAL EMAIL CHANNEL *
                    </label>
                    <input
                      id="corr_email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      required
                      value={formData.email}
                      onChange={handleChange}
                      placeholder="alex@enterprise-domain.com"
                      className="w-full bg-surface border border-outline-variant border-b-[2px] border-b-primary py-1.5 px-2.5 font-label-md text-[12px] text-primary placeholder:text-outline/70 focus:bg-surface-container-lowest transition-colors"
                    />
                  </div>
                </div>

                {/* Row 2: Nature of Inquiry */}
                <div className="flex flex-col gap-1">
                  <label
                    className="font-label-sm text-[10px] uppercase text-on-surface font-semibold tracking-wider"
                    htmlFor="inquiry_nature"
                  >
                    03. NATURE OF INQUIRY *
                  </label>
                  <div className="relative bg-surface border border-outline-variant border-b-[2px] border-b-primary">
                    <select
                      id="inquiry_nature"
                      name="nature"
                      required
                      value={formData.nature}
                      onChange={handleChange}
                      className="w-full bg-transparent py-1.5 pl-2.5 pr-8 font-label-md text-[12px] text-primary appearance-none focus:bg-surface-container-lowest transition-colors cursor-pointer"
                    >
                      <option value="" disabled>
                        Select classification docket...
                      </option>
                      <option value="Enterprise Crawler Integration">Enterprise Crawler Integration</option>
                      <option value="Algorithm & Model Verification">Algorithm &amp; Model Verification</option>
                      <option value="API Licensing & ABSA Telemetry">API Licensing &amp; ABSA Telemetry</option>
                      <option value="Press & Investigative Research">Press &amp; Investigative Research</option>
                    </select>
                    <div
                      className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 flex items-center text-primary"
                      aria-hidden="true"
                    >
                      <span className="material-symbols-outlined text-[18px]">arrow_drop_down</span>
                    </div>
                  </div>
                </div>

                {/* Row 3: Message */}
                <div className="flex flex-col gap-1">
                  <label
                    className="font-label-sm text-[10px] uppercase text-on-surface font-semibold tracking-wider"
                    htmlFor="record_details"
                  >
                    04. RECORD DETAILS &amp; SPECIFICS *
                  </label>
                  <textarea
                    id="record_details"
                    name="message"
                    rows={3}
                    maxLength={2000}
                    required
                    value={formData.message}
                    onChange={handleChange}
                    placeholder="Provide target marketplaces, product categories, or inquiry notes..."
                    className="w-full bg-surface border border-outline-variant border-b-[2px] border-b-primary py-2 px-2.5 font-body-md text-[14.5px] text-primary placeholder:text-outline/70 focus:bg-surface-container-lowest transition-colors resize-none leading-snug"
                  />
                </div>

                {/* Action Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-2 font-label-sm text-[10px] text-on-surface-variant">
                    <span className="w-2 h-2 rounded-full bg-secondary inline-block dossier-beacon" aria-hidden="true" />
                    <span className="uppercase font-bold text-primary">
                      {isLoading ? 'TRANSMITTING...' : 'DISPATCH READY'}
                    </span>
                    <span className="hidden sm:inline text-outline">· AVG CYCLE &lt; 12 HRS</span>
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className={`inline-flex items-center justify-center gap-2 px-5 py-2 font-label-md text-[11px] uppercase font-bold tracking-widest border-[1.5px] border-primary shadow-[3px_3px_0px_#000000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none cursor-pointer disabled:opacity-60 disabled:cursor-wait dossier-btn-interactive ${
                      isSuccess
                        ? 'bg-secondary-container text-primary'
                        : 'bg-primary text-on-primary hover:bg-inverse-surface'
                    }`}
                  >
                    <span>
                      {isLoading ? 'DISPATCHING...' : isSuccess ? 'DISPATCH INGESTED' : 'TRANSMIT DISPATCH'}
                    </span>
                    <span
                      className={`material-symbols-outlined text-[16px] ${isLoading ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    >
                      {isLoading ? 'refresh' : isSuccess ? 'check_circle' : 'send'}
                    </span>
                  </button>
                </div>
              </form>

              {isSuccess && (
                <div
                  role="status"
                  aria-live="polite"
                  className="mt-2.5 p-2.5 bg-[#D8E6D5] border-[2px] border-double border-[#1F6B45] text-[#1F6B45] dossier-pulse-success"
                >
                  <p className="font-label-sm text-[11px] font-bold uppercase m-0">
                    ✓ TRANSMISSION CONFIRMED — {feedback.message}
                  </p>
                </div>
              )}

              {isError && (
                <div
                  role="alert"
                  className="mt-2.5 p-2.5 bg-[#F0D5D0] border-[2px] border-double border-[#C22E19] text-[#C22E19] dossier-shake-error"
                >
                  <p className="font-label-sm text-[11px] font-bold uppercase m-0">
                    ⚠ DISPATCH OBSTRUCTION — {feedback.message}
                  </p>
                </div>
              )}
            </div>

            {/* RIGHT COLUMN: COLOPHON & NODE TELEMETRY */}
            <aside className="lg:col-span-4 flex flex-col justify-between gap-3">
              <div className="bg-surface-container-low border-[1.5px] border-primary p-3.5 shadow-[4px_4px_0px_#000000]">
                <div className="flex items-center justify-between mb-2.5 bg-surface-container border border-outline-variant px-2.5 py-1">
                  <span className="font-label-sm text-[10px] uppercase tracking-wider text-primary font-bold">
                    COLOPHON &amp; DESK LOCATION
                  </span>
                  <span className="material-symbols-outlined text-primary text-[15px]" aria-hidden="true">
                    location_on
                  </span>
                </div>

                <div className="space-y-2 font-label-sm text-[10px]">
                  <div>
                    <div className="font-bold uppercase text-primary">SEC A // OPERATIONS BASE</div>
                    <div className="font-body-md text-[13.5px] text-on-surface leading-snug">
                      Kolkata Tech Hub, Sector V, Bidhannagar, West Bengal, India · 700091
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-outline-variant">
                    <div>
                      <div className="font-bold uppercase text-primary">SEC B // DIRECT WIRE</div>
                      <a
                        className="font-label-sm text-[11px] text-primary font-bold underline dossier-link-sweep px-0.5"
                        href="mailto:contact@neuraglance.ai"
                      >
                        contact@neuraglance.ai
                      </a>
                    </div>
                    <div>
                      <div className="font-bold uppercase text-primary">HOURS</div>
                      <span className="text-on-surface">Mon–Fri, 09–18 IST</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-surface-container-high border-[1.5px] border-primary p-3 shadow-[4px_4px_0px_#000000] dossier-border-pulse flex-1 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-label-sm text-[10px] uppercase tracking-widest text-primary font-bold">
                    NODE TELEMETRY RECORD
                  </span>
                  <span className="font-label-sm text-[10px] text-outline">
                    <AnimatedNumber value={99.98} decimals={2} suffix="%" duration={950} /> VERIFIED
                  </span>
                </div>

                <div className="bg-surface border border-outline-variant p-2 flex flex-col gap-1.5">
                  <LiveSparkline className="h-12" showArea={true} />
                  <div className="grid grid-cols-3 pt-1 border-t border-outline-variant text-center font-label-sm text-[9px] text-outline">
                    <div>
                      <span className="block text-primary font-bold">
                        <AnimatedNumber value={4.2} decimals={1} suffix="ms" duration={800} />
                      </span>
                      LATENCY
                    </div>
                    <div>
                      <span className="block text-primary font-bold">
                        <AnimatedNumber value={100} suffix="%" duration={850} />
                      </span>
                      ON-DEVICE
                    </div>
                    <div>
                      <span className="block text-primary font-bold">
                        <AnimatedNumber value={256} suffix="-BIT" duration={750} />
                      </span>
                      CIPHER
                    </div>
                  </div>
                </div>

                <div className="mt-2 overflow-hidden border border-primary">
                  <img
                    className="w-full h-20 object-cover contrast-125 grayscale transition-[filter] duration-300 hover:grayscale-0"
                    alt="Monochrome archival forensic data research desk with measuring instruments"
                    src="https://lh3.googleusercontent.com/aida-public/AB6AXuBhWNRQWnPGRNs6gnI1CcoSUWttfr-MmOxPsDP3NgLM5LgMso9oX9ueG48mBVkQKdChR3qVslHYc8cOYsXS1VeihungGcPtRwbNQxPjVz3XV-Nuff9xpl2uUtmmDIeUp98iLjTZiCMDjkD4odYqEOsa9rIgm2dIHmEvSNY7qp-ekBfujicT6lGE_9wB57FNYZymw_TzLN9aM4Wk_ekjusB5F7hP3DhHQAdbsubP5D8"
                  />
                </div>
              </div>
            </aside>
          </div>
        </div>
      </section>

      {/* COMBINED QUOTE + TERMINAL NOTICE */}
      <section className="w-full bg-surface-container border-t-[1.5px] border-primary py-2 px-gutter">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 font-label-sm text-[10px]">
          <span className="font-body-md text-[13.5px] italic text-primary">
            “Zero data egress, absolute factual precision.” — Global Supply Chain Alliance Audit
          </span>
          <span className="uppercase tracking-wider text-outline shrink-0">
            TERMINAL ID: CCU-INQUIRY-SEC-4 • ZERO TRACKERS
          </span>
        </div>
      </section>
    </div>
  );
}
