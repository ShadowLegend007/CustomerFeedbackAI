import React, { useState, useEffect } from 'react';
import AnimatedNumber from './AnimatedNumber.jsx';

const getApiBaseUrl = () => {
  const configured = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
  if (configured) {
    return /\/api$/i.test(configured) ? configured : `${configured}/api`;
  }
  if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
    return window.location.port === '5000' || window.location.port === '5173'
      ? '/api'
      : 'http://localhost:5000/api';
  }
  return '/api';
};

const formatRating = (rating) => {
  if (typeof rating === 'number' && !Number.isNaN(rating) && rating > 0) {
    return { rated: true, text: `★ ${rating.toFixed(1)}` };
  }
  return { rated: false, text: 'NO RATING' };
};

export default function AnalyzePage() {
  const [searchMode, setSearchMode] = useState('name'); // 'name' | 'url'
  const [productName, setProductName] = useState('');
  const [productUrl, setProductUrl] = useState('');
  const [currentSearchTerm, setCurrentSearchTerm] = useState('');
  const [validationError, setValidationError] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [analysisData, setAnalysisData] = useState(null);
  const [backendIssue, setBackendIssue] = useState(false);
  const [showAllReviews, setShowAllReviews] = useState(false);
  const [exportNotice, setExportNotice] = useState(false);
  const [aspectSort, setAspectSort] = useState('mentions'); // 'mentions' | 'positive' | 'negative'
  const [expandedAspect, setExpandedAspect] = useState(null);

  useEffect(() => {
    checkHealth();
  }, []);

  const checkHealth = async () => {
    try {
      const res = await fetch(`${getApiBaseUrl()}/health`);
      if (res.ok) {
        setBackendIssue(false);
      } else {
        setBackendIssue(true);
      }
    } catch (err) {
      console.warn('Backend connection health check did not respond.');
      setBackendIssue(true);
    }
  };

  const handleModeSwitch = (mode) => {
    setSearchMode(mode);
    setValidationError('');
  };

  const fetchAnalysis = async (endpointUrl, options = {}, fallbackMsg = 'Failed to fetch results') => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45000);
    try {
      const res = await fetch(endpointUrl, { ...options, signal: controller.signal });
      let data = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }
      if (!res.ok) {
        throw new Error(data?.message || `${fallbackMsg} (HTTP ${res.status})`);
      }
      return data;
    } catch (err) {
      if (err?.name === 'AbortError') {
        throw new Error('Request timed out after 45s while querying storefronts. Please retry.');
      }
      if (err instanceof TypeError || /failed to fetch|networkerror/i.test(err?.message || '')) {
        setBackendIssue(true);
        throw new Error(
          `Could not reach API server at ${getApiBaseUrl()} (service may be restarting or busy). Please retry in a few seconds.`
        );
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  };

  const handleNameSubmit = async (e) => {
    if (e) e.preventDefault();
    const query = productName.trim();
    if (!query) {
      setValidationError('Please enter a product name before commencing investigation.');
      return;
    }

    setValidationError('');
    setCurrentSearchTerm(query);
    setLoading(true);
    setError(null);
    setAnalysisData(null);
    setShowAllReviews(false);
    setExportNotice(false);
    setAspectSort('mentions');
    setExpandedAspect(null);

    try {
      const data = await fetchAnalysis(
        `${getApiBaseUrl()}/search/${encodeURIComponent(query)}`,
        {},
        'Failed to fetch results'
      );
      setAnalysisData(data);
    } catch (err) {
      console.error('Search error:', err);
      setError(err.message || 'Failed to analyze product. Please try again later.');
    } finally {
      setLoading(false);
    }
  };

  const handleUrlSubmit = async (e) => {
    if (e) e.preventDefault();
    const url = productUrl.trim();
    if (!url) {
      setValidationError('Please enter a product URL before commencing investigation.');
      return;
    }

    try {
      new URL(url);
    } catch {
      setValidationError('Please enter a valid http/https product URL.');
      return;
    }

    setValidationError('');
    setCurrentSearchTerm(url);
    setLoading(true);
    setError(null);
    setAnalysisData(null);
    setShowAllReviews(false);
    setExportNotice(false);
    setAspectSort('mentions');
    setExpandedAspect(null);

    try {
      const data = await fetchAnalysis(
        `${getApiBaseUrl()}/url`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ productUrl: url }),
        },
        'Failed to process URL'
      );
      setAnalysisData(data);
    } catch (err) {
      console.error('URL search error:', err);
      setError(err.message || 'Failed to analyze product URL. Please try again later.');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setProductName('');
    setProductUrl('');
    setCurrentSearchTerm('');
    setValidationError('');
    setError(null);
    setAnalysisData(null);
    setLoading(false);
    setShowAllReviews(false);
    setExportNotice(false);
    setAspectSort('mentions');
    setExpandedAspect(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleExportJson = () => {
    if (!analysisData) return;
    const rawSlug = (analysisData.name || currentSearchTerm || 'case-dossier')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48);
    const blob = new Blob([JSON.stringify(analysisData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `neuraglance-dossier-${rawSlug || 'record'}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setExportNotice(true);
  };

  // Derived dossier state
  const analysis = analysisData?.analysis;
  const reviews = analysisData?.reviews || [];
  const sources = analysisData?.sources || [];

  const isInsufficientReviews =
    analysisData?.status === 'insufficient_reviews' ||
    !analysis ||
    reviews.length === 0;

  const positivePercent = Math.round(analysis?.sentiment?.positive || 0);
  const neutralOrNegativePercent = Math.max(0, 100 - positivePercent);

  const platformSummary = Object.entries(analysisData?.platformCounts || {})
    .filter(([, count]) => count > 0)
    .map(([plat, count]) => `${plat}: ${count}`)
    .join(', ');

  const positiveReviewObj =
    reviews.find((r) => typeof r.rating === 'number' && r.rating >= 4) ||
    reviews[0] ||
    null;

  const negativeReviewObj =
    reviews.find((r) => typeof r.rating === 'number' && r.rating > 0 && r.rating <= 3) ||
    null;

  const summaryText = analysis?.summary || '';
  const summaryLeadChar = summaryText ? summaryText.charAt(0) : '';
  const summaryRest = summaryText ? summaryText.slice(1) : '';
  const skippedNonEnglish = Number(analysisData?.skippedNonEnglish || 0);
  const todayIso = new Date().toISOString().slice(0, 10);

  const sortedAspects = [...(analysis?.aspects || [])].sort((a, b) => {
    if (aspectSort === 'positive') {
      return (b.positivePercent || 0) - (a.positivePercent || 0) || (b.mentions || 0) - (a.mentions || 0);
    }
    if (aspectSort === 'negative') {
      return (b.negativePercent || 0) - (a.negativePercent || 0) || (b.mentions || 0) - (a.mentions || 0);
    }
    return (b.mentions || 0) - (a.mentions || 0);
  });

  return (
    <div className="w-full max-w-[1360px] mx-auto px-gutter-mobile md:px-gutter py-space-md flex flex-col gap-space-md text-on-surface flex-1">
      {/* ================= SECTION 1: SEARCH STATE & DOCKET INPUT ================= */}
      <section className="w-full bg-surface-container-low border-[1.5px] border-primary p-space-md shadow-[4px_4px_0px_#1d1b19] relative">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-space-sm border-b border-outline-variant pb-space-sm mb-space-md">
          <div className="flex items-center gap-space-xs">
            <span className="w-2.5 h-2.5 bg-primary inline-block dossier-beacon" aria-hidden="true" />
            <span className="font-label-md text-label-md tracking-widest uppercase text-primary font-bold">
              CASE DOCKET // INPUT CONSOLE
            </span>
          </div>

          {/* Typographic mode toggle */}
          <div className="flex items-center gap-space-md font-label-sm text-label-sm uppercase tracking-wider" role="group" aria-label="Search mode">
            <button
              id="searchByName"
              type="button"
              aria-pressed={searchMode === 'name'}
              onClick={() => handleModeSwitch('name')}
              className={
                searchMode === 'name'
                  ? 'text-primary font-bold border-b-2 border-primary pb-0.5 tracking-widest cursor-pointer'
                  : 'text-on-surface-variant hover:text-primary pb-0.5 tracking-widest cursor-pointer'
              }
            >
              {searchMode === 'name' ? '[•]' : '[ ]'} SEARCH BY NAME
            </button>
            <button
              id="searchByURL"
              type="button"
              aria-pressed={searchMode === 'url'}
              onClick={() => handleModeSwitch('url')}
              className={
                searchMode === 'url'
                  ? 'text-primary font-bold border-b-2 border-primary pb-0.5 tracking-widest cursor-pointer'
                  : 'text-on-surface-variant hover:text-primary pb-0.5 tracking-widest cursor-pointer'
              }
            >
              {searchMode === 'url' ? '[•]' : '[ ]'} SEARCH BY URL
            </button>
          </div>
        </div>

        {!analysisData && (
          <h1 className="font-headline-md text-headline-md text-primary uppercase font-extrabold tracking-tight mb-space-sm">
            INITIATE PRODUCT INVESTIGATION
          </h1>
        )}

        <form
          className="flex flex-col gap-space-sm"
          onSubmit={searchMode === 'name' ? handleNameSubmit : handleUrlSubmit}
        >
          <label
            className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant"
            htmlFor={searchMode === 'name' ? 'productName' : 'productURL'}
          >
            {searchMode === 'name'
              ? 'ENTER SUBJECT DESIGNATION OR PRODUCT NAME:'
              : 'ENTER CANONICAL STOREFRONT PRODUCT URL (AMAZON / FLIPKART):'}
          </label>

          <div className="flex flex-col lg:flex-row items-stretch gap-space-md">
            <div className="flex-1 relative">
              {searchMode === 'name' ? (
                <input
                  id="productName"
                  type="text"
                  value={productName}
                  onChange={(e) => {
                    setProductName(e.target.value);
                    if (validationError) setValidationError('');
                  }}
                  placeholder="e.g. Sony WH-1000XM5, Keychron K2, MacBook Air"
                  className="w-full bg-surface-container-lowest font-body-lg text-body-lg text-primary px-space-md py-space-sm border border-outline-variant border-b-[3px] border-b-primary placeholder:text-outline"
                />
              ) : (
                <input
                  id="productURL"
                  type="url"
                  value={productUrl}
                  onChange={(e) => {
                    setProductUrl(e.target.value);
                    if (validationError) setValidationError('');
                  }}
                  placeholder="https://www.amazon.in/dp/... or https://www.flipkart.com/..."
                  className="w-full bg-surface-container-lowest font-body-lg text-body-lg text-primary px-space-md py-space-sm border border-outline-variant border-b-[3px] border-b-primary placeholder:text-outline"
                />
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="px-space-lg py-space-sm bg-primary text-primary-fixed font-label-md text-label-md uppercase tracking-wider border-[1.5px] border-primary shadow-[4px_4px_0px_#1d1b19] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[3px_3px_0px_#1d1b19] active:translate-x-[3px] active:translate-y-[3px] active:shadow-none flex items-center justify-center gap-space-xs whitespace-nowrap cursor-pointer disabled:opacity-60 disabled:cursor-wait dossier-btn-interactive"
            >
              <span>{loading ? 'INVESTIGATING...' : 'COMMENCE INVESTIGATION'}</span>
              <span className="font-headline-sm" aria-hidden="true">→</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-space-xs pt-space-xs font-label-sm text-label-sm text-on-surface-variant">
            {validationError ? (
              <div role="alert" className="flex items-center gap-1.5 text-error font-bold">
                <span aria-hidden="true">[!]</span>
                <span>{validationError}</span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-on-tertiary-fixed-variant font-medium">
                <span className="font-bold" aria-hidden="true">✓</span>
                <span>
                  {searchMode === 'name'
                    ? 'Multi-store listing resolution · Provenance & English verification active'
                    : 'Direct storefront URL ingestion · Provenance & review gates active'}
                </span>
              </div>
            )}
            <div className="text-outline uppercase tracking-widest">
              ENGINE: NEURAGLANCE_ABSA_LOCAL
            </div>
          </div>
        </form>
      </section>

      {/* BACKEND CONNECTION WARNING */}
      {backendIssue && !loading && !analysisData && !error && (
        <section
          role="alert"
          className="border-[1.5px] border-error bg-[#F0D5D0] p-space-md shadow-[4px_4px_0px_#C22E19] flex flex-col sm:flex-row sm:items-center justify-between gap-space-md"
        >
          <div className="flex items-start gap-space-sm">
            <span className="material-symbols-outlined text-error text-[24px]" aria-hidden="true">
              warning
            </span>
            <div>
              <h2 className="font-headline-sm text-headline-sm uppercase font-bold text-error">
                BACKEND TELEMETRY UNREACHABLE
              </h2>
              <p className="font-body-md text-body-md text-primary mt-0.5">
                Could not reach the API server at <code>{`${getApiBaseUrl()}/health`}</code>. Ensure the backend service is running.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={checkHealth}
            className="px-space-md py-space-xs bg-primary text-on-primary font-label-sm text-label-sm uppercase tracking-wider border border-primary cursor-pointer"
          >
            RETRY CONNECTION
          </button>
        </section>
      )}

      {/* LOADING STATE */}
      {loading && (
        <section
          role="status"
          aria-live="polite"
          className="relative border-[1.5px] border-primary bg-surface-container-low p-space-xl shadow-[4px_4px_0px_#1d1b19] flex flex-col items-center text-center gap-space-md"
        >
          <span className="dossier-shimmer-layer" aria-hidden="true" />
          <span
            className="material-symbols-outlined text-[40px] text-primary animate-spin"
            aria-hidden="true"
          >
            progress_activity
          </span>
          <div className="font-label-md text-label-md uppercase tracking-widest bg-secondary-container px-2 py-0.5 border border-primary font-bold">
            INVESTIGATION IN PROGRESS
          </div>
          <p className="font-body-lg text-body-lg text-primary max-w-xl">
            Resolving verified storefront listings and harvesting customer depositions for{' '}
            <strong>“{currentSearchTerm}”</strong>...
          </p>
          <span className="font-label-sm text-label-sm text-outline uppercase">
            LOCAL SENTIMENT &amp; PROVENANCE VERIFICATION ACTIVE · PLEASE WAIT
          </span>
        </section>
      )}

      {/* ERROR STATE */}
      {!loading && error && (
        <section
          role="alert"
          className="border-[1.5px] border-error bg-[#F0D5D0] p-space-lg shadow-[4px_4px_0px_#C22E19] flex flex-col gap-space-sm dossier-shake-error"
        >
          <div className="flex items-center gap-space-sm text-error">
            <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
              error
            </span>
            <span className="font-label-md text-label-md font-bold uppercase tracking-widest">
              INVESTIGATION ABORTED // ERROR LOGGED
            </span>
          </div>
          <p className="font-body-lg text-body-lg text-primary">{error}</p>
          <div>
            <button
              type="button"
              onClick={handleReset}
              className="px-space-md py-space-xs bg-primary text-primary-fixed font-label-md text-label-md uppercase tracking-wider border border-primary cursor-pointer"
            >
              CLEAR DOCKET &amp; RETRY
            </button>
          </div>
        </section>
      )}

      {/* EMPTY STATE */}
      {!loading && !analysisData && !error && !backendIssue && (
        <section className="border-[1.5px] border-dashed border-primary bg-surface-container p-space-lg md:p-space-xl flex-1 flex flex-col items-center justify-center text-center gap-space-sm">
          <span className="material-symbols-outlined text-[36px] text-primary" aria-hidden="true">
            folder_open
          </span>
          <h2 className="font-headline-sm text-headline-sm uppercase font-bold text-primary">
            ENTER PRODUCT DETAILS TO OPEN A CASE FILE
          </h2>
          <p className="font-body-md text-body-md text-on-surface-variant max-w-xl">
            Submit a product designation or canonical Amazon/Flipkart product URL above. Verified customer reviews
            will be audited on-device for aspect sentiment, recurring defects, and provenance integrity.
          </p>
        </section>
      )}

      {/* ================= LIVE CASE DOSSIER RESULTS ================= */}
      {!loading && analysisData && (
        <>
          {/* SECTION 2: CASE STRIP & HEADER */}
          <section className="flex flex-col gap-space-sm">
            <div className="relative w-full bg-primary text-primary-fixed px-space-md py-1.5 flex flex-wrap items-center justify-between gap-x-space-md gap-y-1 font-label-sm text-label-sm tracking-wider uppercase">
              <span className="dossier-shimmer-layer" aria-hidden="true" />
              <div className="relative z-10 flex items-center gap-space-xs">
                <span className="w-1.5 h-1.5 bg-secondary-container inline-block dossier-beacon" aria-hidden="true" />
                <span className="font-bold">CASE FILE LIVE</span>
                <span className="text-outline-variant" aria-hidden="true">·</span>
                <span>DATE: {todayIso}</span>
              </div>
              <div className="relative z-10 text-primary-fixed-dim">
                SOURCES CHECKED:{' '}
                {sources.length > 0
                  ? sources.map((s) => s.platform).join(', ').toUpperCase()
                  : 'STOREFRONT INDEX'}
              </div>
              <div className={`relative z-10 ${isInsufficientReviews ? 'text-error-container font-semibold' : 'text-secondary-fixed font-semibold'}`}>
                CLASSIFICATION:{' '}
                {isInsufficientReviews
                  ? 'INSUFFICIENT VERIFIED EVIDENCE'
                  : 'CONFIRMED BUYER EVIDENCE'}
              </div>
            </div>

            <div className="border-b-[1.5px] border-primary pb-space-md pt-space-xs flex flex-col lg:flex-row lg:items-end justify-between gap-space-md">
              <div className="max-w-4xl">
                <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-widest block mb-1 dossier-text-line">
                  SUBJECT ENTITY UNDER INVESTIGATION
                </span>
                <h1 className="font-display-xl text-[36px] md:text-[60px] lg:text-[72px] leading-[0.95] text-primary tracking-[-0.03em] font-extrabold uppercase m-0 break-words dossier-text-line dossier-line-delay-1">
                  {analysisData.name || currentSearchTerm}
                </h1>
              </div>
              <div className="font-label-md text-label-md text-on-surface-variant max-w-sm lg:text-right border-l-2 lg:border-l-0 lg:border-r-2 border-secondary-container pl-space-sm lg:pl-0 lg:pr-space-sm py-1 dossier-text-line dossier-line-delay-2">
                {reviews.length > 0 ? (
                  <>
                    Based on <strong><AnimatedNumber value={reviews.length} duration={700} /></strong> verified customer review
                    {reviews.length === 1 ? '' : 's'}
                    {platformSummary ? ` (${platformSummary})` : ''}
                  </>
                ) : (
                  <span>0 verified customer reviews harvested</span>
                )}
                {skippedNonEnglish > 0 && (
                  <span className="text-outline block sm:inline">
                    {' '}
                    · {skippedNonEnglish} non-English review{skippedNonEnglish === 1 ? '' : 's'} skipped
                  </span>
                )}
              </div>
            </div>
          </section>

          {/* QUARANTINE NOTICE WHEN INSUFFICIENT REVIEWS */}
          {isInsufficientReviews ? (
            <section
              role="status"
              className="relative border-[2px] border-double border-[#C22E19] bg-[#F0D5D0] p-space-lg shadow-[4px_4px_0px_#C22E19] flex flex-col gap-space-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-space-sm">
                <div className="flex items-center gap-space-xs text-[#C22E19]">
                  <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                    gavel
                  </span>
                  <h2 className="font-headline-sm text-headline-sm uppercase font-extrabold text-[#C22E19]">
                    INSUFFICIENT VERIFIED CUSTOMER EVIDENCE
                  </h2>
                </div>
                <span className="relative z-30 -translate-y-4 sm:translate-y-0 px-2 py-0.5 bg-surface border-[2px] border-double border-[#C22E19] text-[#C22E19] font-label-sm text-label-sm font-bold uppercase tracking-widest -rotate-2 dossier-stamp-slam">
                  [ INSUFFICIENT EVIDENCE ]
                </span>
              </div>
              <p className="font-body-lg text-body-lg text-primary">
                {reviews.length > 0
                  ? `Only ${reviews.length} verified customer review(s) were extracted for "${analysisData.name || currentSearchTerm}". At least ${analysisData.minVerifiedReviews || 5} verified reviews are required before sentiment percentages, aspect scores, or pros/cons can be published.`
                  : `No verified customer reviews were retrieved for "${analysisData.name || currentSearchTerm}" from Amazon or Flipkart. Sentiment analytics are suppressed to prevent fabricated scores.`}
              </p>
              <p className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                {sources.some((s) => s.status === 'blocked' || s.status === 'timed out')
                  ? 'TIP: STOREFRONT BOT PROTECTION OR REQUEST TIMEOUTS OCCURRED FROM SERVER HOST. TRY [SEARCH BY URL] WITH A DIRECT AMAZON OR FLIPKART PRODUCT LINK.'
                  : 'TIP: TRY AN EXACT RELEASED MODEL NAME OR USE [SEARCH BY URL] WITH A DIRECT STOREFRONT LISTING LINK.'}
              </p>
            </section>
          ) : (
            /* SECTION 3: VERDICT & SUMMARY */
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-space-md border-[1.5px] border-primary bg-surface-container-low p-space-md md:p-space-lg shadow-[4px_4px_0px_#1d1b19]">
              <div className="lg:col-span-4 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-outline-variant pb-space-md lg:pb-0 lg:pr-space-lg">
                <div>
                  <span className="font-label-sm text-label-sm tracking-widest uppercase text-on-surface-variant block mb-space-xs">
                    FORENSIC SYNTHESIS VERDICT
                  </span>
                  <div className="flex items-baseline gap-space-xs">
                    <span className="font-display-xl text-[96px] md:text-[132px] lg:text-[148px] leading-[0.85] font-extrabold text-primary tracking-tighter">
                      <AnimatedNumber value={positivePercent} suffix="%" duration={900} />
                    </span>
                  </div>
                  <div className="font-label-md text-label-md uppercase tracking-widest text-primary font-bold mt-2 dossier-text-line dossier-line-delay-1">
                    POSITIVE CONSENSUS
                  </div>
                </div>

                <div className="mt-space-md">
                  <div
                    className="w-full h-3 bg-surface-container-highest border border-primary relative overflow-hidden flex"
                    aria-hidden="true"
                  >
                    <div className="h-full bg-secondary-container dossier-bar-fill" style={{ width: `${positivePercent}%` }} />
                    <div className="h-full bg-error" style={{ width: `${neutralOrNegativePercent}%` }} />
                  </div>
                  <div className="flex justify-between font-label-sm text-label-sm mt-1 text-on-surface-variant">
                    <span>
                      POSITIVE: <AnimatedNumber value={positivePercent} suffix="%" duration={850} />
                    </span>
                    <span>
                      CRITICAL/NEUTRAL: <AnimatedNumber value={neutralOrNegativePercent} suffix="%" duration={850} />
                    </span>
                  </div>
                  <div className="mt-space-sm text-[11px] font-label-sm text-outline uppercase tracking-wider">
                    CORPUS SAMPLE: <AnimatedNumber value={analysis.totalAnalyzed || reviews.length} duration={750} /> VERIFIED REVIEWS
                  </div>
                </div>
              </div>

              <div className="lg:col-span-8 flex flex-col justify-between pt-space-xs lg:pt-0 lg:pl-space-md">
                <div>
                  <div className="flex items-center justify-between border-b border-outline-variant pb-space-xs mb-space-sm">
                    <span className="font-label-sm text-label-sm tracking-widest uppercase text-primary font-bold">
                      [ EXCERPT: UNREDACTED EXECUTIVE PROSE SYNTHESIS ]
                    </span>
                    <span className="font-label-sm text-label-sm text-outline">LOC: /DOSSIER/SYNTH_LOCAL.TXT</span>
                  </div>
                  {summaryText ? (
                    <p className="font-body-quote text-body-quote text-on-surface leading-relaxed text-justify">
                      <span className="float-left text-[56px] leading-[46px] pr-2 pt-1 font-headline-lg font-extrabold text-primary">
                        {summaryLeadChar}
                      </span>
                      {summaryRest}
                    </p>
                  ) : (
                    <p className="font-body-md text-body-md text-on-surface-variant">
                      No narrative summary available for this dataset.
                    </p>
                  )}
                </div>

                <div className="mt-space-lg pt-space-sm border-t border-outline-variant flex flex-wrap items-center justify-between gap-space-sm font-label-sm text-label-sm">
                  <div className="flex items-center gap-space-xs text-on-surface-variant">
                    <span className="material-symbols-outlined text-[16px] text-primary" aria-hidden="true">
                      memory
                    </span>
                    <span>PROCESSED VIA ON-DEVICE NAIVE BAYES ABSA</span>
                  </div>
                  <span className="px-space-xs py-0.5 bg-surface-container-high border border-outline text-primary uppercase">
                    ZERO EXTERNAL LLM APIS
                  </span>
                </div>
              </div>
            </section>
          )}

          {/* SECTION 4: SOURCES LEDGER & HARVEST LOG (ALWAYS SHOWN WHEN SOURCES EXIST) */}
          {sources.length > 0 && (
            <section aria-labelledby="sources-ledger-heading" className="flex flex-col gap-space-xs">
              <div className="flex items-center justify-between pb-space-xs">
                <div className="flex items-center gap-space-xs">
                  <h2 id="sources-ledger-heading" className="font-headline-sm text-headline-sm uppercase text-primary font-bold">
                    SOURCES LEDGER &amp; HARVEST LOG
                  </h2>
                  <span className="font-label-sm text-label-sm text-outline">[ AUDIT RECORD ]</span>
                </div>
                <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider hidden sm:inline">
                  {sources.length} REPOSITOR{sources.length === 1 ? 'Y' : 'IES'} QUERIED
                </span>
              </div>

              <div
                className="dossier-table-scroll w-full border-[1.5px] border-primary bg-surface-container-low shadow-[4px_4px_0px_#1d1b19]"
                role="region"
                aria-labelledby="sources-ledger-heading"
                tabIndex={0}
              >
                <table className="dossier-responsive-table w-full text-left border-collapse">
                  <caption className="visually-hidden">
                    Storefront and source verification status, extracted review counts, and proof chain links
                  </caption>
                  <thead>
                    <tr className="bg-primary text-primary-fixed font-label-sm text-label-sm uppercase tracking-wider border-b-[1.5px] border-primary">
                      <th scope="col" className="py-space-sm px-space-md border-r border-outline-variant">
                        STOREFRONT / PLATFORM
                      </th>
                      <th scope="col" className="py-space-sm px-space-md border-r border-outline-variant">
                        EXTRACTION COUNT
                      </th>
                      <th scope="col" className="py-space-sm px-space-md border-r border-outline-variant w-44">
                        AUDIT VERDICT
                      </th>
                      <th scope="col" className="py-space-sm px-space-md text-right">
                        PROOF CHAIN LINK
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant font-label-md text-label-md">
                    {sources.map((src, idx) => {
                      const isSearchLink = src.linkType === 'search' || src.hasVerifiedListing === false;
                      const isBlocked = src.status === 'blocked';
                      const isTimedOut = src.status === 'timed out';

                      const countText = isBlocked
                        ? 'Scraper blocked / rate limited'
                        : isTimedOut
                          ? 'Storefront search timed out'
                          : isSearchLink
                            ? src.status || 'No listing found'
                            : src.reviewCount > 0
                              ? `${src.reviewCount} reviews analyzed`
                              : 'Verified listing checked';

                      const linkLabel = isSearchLink
                        ? `Search on ${src.platform} ↗`
                        : isBlocked
                          ? 'Open reviews page (blocked for scraper) ↗'
                          : 'Open reviews page ↗';

                      const displayStoreName = isSearchLink
                        ? src.platform === 'Amazon'
                          ? 'Amazon India'
                          : src.platform || 'Store'
                        : src.name || src.platform;

                      return (
                        <tr key={`${src.platform}-${idx}`} className="dossier-row-interactive">
                          <td
                            data-label="Storefront"
                            className="py-space-sm px-space-md font-bold text-primary border-r border-outline-variant"
                          >
                            <span>{displayStoreName}</span>
                            {src.listingId && (
                              <span className="ml-2 font-normal text-outline text-[11px]">
                                (ID: {src.listingId})
                              </span>
                            )}
                          </td>
                          <td
                            data-label="Extraction"
                            className={`py-space-sm px-space-md border-r border-outline-variant ${
                              isBlocked || isTimedOut ? 'text-error font-semibold' : 'text-on-surface'
                            }`}
                          >
                            {countText}
                          </td>
                          <td data-label="Verdict" className="py-space-sm px-space-md border-r border-outline-variant">
                            {isBlocked ? (
                              <span className="inline-block px-2 py-0.5 bg-[#F0D5D0] border-[2px] border-double border-[#C22E19] text-[#C22E19] font-bold text-[10px] tracking-wider uppercase rotate-1 transition-transform duration-200 hover:rotate-0">
                                ⚠ BLOCKED
                              </span>
                            ) : isTimedOut ? (
                              <span className="inline-block px-2 py-0.5 bg-[#F0D5D0] border-[2px] border-double border-[#C22E19] text-[#C22E19] font-bold text-[10px] tracking-wider uppercase">
                                ⏱ TIMED OUT
                              </span>
                            ) : isSearchLink ? (
                              <span className="inline-block px-2 py-0.5 bg-surface-container-high border border-outline text-outline font-bold text-[10px] tracking-wider uppercase">
                                NO LISTING
                              </span>
                            ) : (
                              <span className="inline-block px-2 py-0.5 bg-[#D8E6D5] border-[2px] border-double border-[#1F6B45] text-[#1F6B45] font-bold text-[10px] tracking-wider uppercase dossier-stamp-slam">
                                ✓ VERIFIED
                              </span>
                            )}
                          </td>
                          <td data-label="Proof Link" className="py-space-sm px-space-md text-right">
                            {src.url ? (
                              <a
                                href={src.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-primary font-bold inline-flex items-center gap-1 dossier-link-sweep px-1 py-0.5"
                              >
                                {linkLabel}
                              </a>
                            ) : (
                              <span className="text-outline">No direct URL</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* SECTIONS 5, 6, 7 ONLY RENDERED WHEN SUFFICIENT VERIFIED REVIEWS EXIST */}
          {!isInsufficientReviews && (
            <>
              {/* SECTION 5: DYNAMIC ASPECT-BASED SENTIMENT MATRIX */}
              {sortedAspects.length > 0 && (
                <section className="flex flex-col gap-space-sm border-[1.5px] border-primary bg-surface-container-low p-space-md md:p-space-lg shadow-[4px_4px_0px_#1d1b19]">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-space-sm border-b border-outline-variant pb-space-sm">
                    <div>
                      <span className="font-label-sm text-label-sm text-outline uppercase tracking-wider block">
                        DYNAMIC POS + CLAUSE POLARITY EXTRACTION
                      </span>
                      <h2 className="font-headline-sm text-headline-sm uppercase text-primary font-bold">
                        ASPECT-BASED SENTIMENT DISTRIBUTION
                      </h2>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center border border-primary bg-surface font-label-sm text-[10px] uppercase" role="group" aria-label="Sort discovered aspects">
                        {[
                          { id: 'mentions', label: 'MOST DISCUSSED' },
                          { id: 'positive', label: 'TOP MERIT' },
                          { id: 'negative', label: 'TOP FRICTION' },
                        ].map((mode) => (
                          <button
                            key={mode.id}
                            type="button"
                            aria-pressed={aspectSort === mode.id}
                            onClick={() => setAspectSort(mode.id)}
                            className={`px-2 py-1 tracking-wider cursor-pointer transition-colors ${
                              aspectSort === mode.id
                                ? 'bg-secondary-container text-primary font-bold'
                                : 'text-on-surface-variant hover:bg-surface-container'
                            }`}
                          >
                            {mode.label}
                          </button>
                        ))}
                      </div>
                      <div className="font-label-sm text-[10px] bg-surface-container-high px-2 py-1 border border-primary text-primary tracking-widest uppercase">
                        [ {sortedAspects.length} DYNAMIC ASPECTS ]
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col divide-y divide-outline-variant pt-space-xs">
                    {sortedAspects.map((asp, idx) => {
                      const pos = Math.round(asp.positivePercent || 0);
                      const neg = Math.round(asp.negativePercent || 0);
                      const neu = Math.max(0, 100 - pos - neg);
                      const indexPrefix = String(idx + 1).padStart(2, '0');
                      const aspKey = asp.aspect || asp.label;
                      const isExpanded = expandedAspect === aspKey;
                      const samplesList = Array.isArray(asp.samples) && asp.samples.length > 0
                        ? asp.samples
                        : asp.sample
                        ? [asp.sample]
                        : [];

                      return (
                        <div key={`${aspKey}-${aspectSort}`} className="py-space-sm dossier-row-interactive px-1">
                          <div className="py-space-xs grid grid-cols-1 lg:grid-cols-12 gap-space-sm items-center">
                            <div className="lg:col-span-3">
                              <button
                                type="button"
                                aria-expanded={isExpanded}
                                onClick={() => setExpandedAspect(isExpanded ? null : aspKey)}
                                className="text-left w-full group cursor-pointer"
                              >
                                <span className="font-label-md text-label-md font-bold uppercase text-primary flex items-center gap-1.5">
                                  <span>{indexPrefix} // {asp.label}</span>
                                  <span className="text-[11px] text-outline group-hover:text-primary" aria-hidden="true">
                                    {isExpanded ? '▴' : '▾'}
                                  </span>
                                </span>
                                {typeof asp.mentions === 'number' && (
                                  <span className="font-label-sm text-label-sm text-on-surface-variant block">
                                    {asp.mentions} corroborated mention{asp.mentions === 1 ? '' : 's'} · Inspect quotes
                                  </span>
                                )}
                              </button>
                            </div>

                            <div className="lg:col-span-4 flex flex-col gap-1">
                              <div className="flex items-center justify-between font-label-sm text-label-sm">
                                <span className="font-bold text-primary">
                                  <AnimatedNumber value={pos} suffix="%" duration={700} /> POSITIVE
                                </span>
                                <span className={neg >= 40 ? 'text-error font-bold' : 'text-outline'}>
                                  {neg > 0 ? (
                                    <>
                                      <AnimatedNumber value={neg} suffix="%" duration={700} /> FRICTION
                                    </>
                                  ) : (
                                    <>
                                      <AnimatedNumber value={neu} suffix="%" duration={700} /> NEUTRAL
                                    </>
                                  )}
                                </span>
                              </div>
                              <div
                                className="w-full h-2.5 bg-surface-container-highest border border-primary overflow-hidden flex"
                                aria-hidden="true"
                              >
                                <div className="bg-primary h-full dossier-bar-fill" style={{ width: `${pos}%` }} />
                                <div className="bg-secondary-container h-full dossier-bar-fill" style={{ width: `${neu}%` }} />
                                <div className="bg-error h-full dossier-bar-fill" style={{ width: `${neg}%` }} />
                              </div>
                            </div>

                            <div className="lg:col-span-5 border-l-2 border-primary pl-space-md">
                              {asp.sample ? (
                                <p className="font-body-quote text-body-quote italic text-primary m-0">
                                  “{asp.sample}”
                                </p>
                              ) : (
                                <p className="font-label-sm text-label-sm text-outline uppercase m-0">
                                  Polarity aggregated across corroborated sentences
                                </p>
                              )}
                            </div>
                          </div>

                          {isExpanded && (
                            <div className="mt-2 mb-1 p-3 bg-surface border border-primary dossier-drawer-enter flex flex-col gap-2">
                              <div className="flex flex-wrap items-center justify-between gap-2 font-label-sm text-[10px] uppercase border-b border-outline-variant pb-1.5">
                                <span className="font-bold text-primary">
                                  VERBATIM EVIDENCE // {asp.label}
                                </span>
                                <div className="flex flex-wrap gap-2">
                                  {typeof asp.positiveCount === 'number' && (
                                    <span className="px-1.5 py-0.5 bg-[#D8E6D5] border border-[#1F6B45] text-[#1F6B45] font-bold">
                                      +{asp.positiveCount} POSITIVE
                                    </span>
                                  )}
                                  {typeof asp.neutralCount === 'number' && (
                                    <span className="px-1.5 py-0.5 bg-surface-container-high border border-outline text-on-surface-variant font-bold">
                                      {asp.neutralCount} NEUTRAL
                                    </span>
                                  )}
                                  {typeof asp.negativeCount === 'number' && (
                                    <span className="px-1.5 py-0.5 bg-[#F0D5D0] border border-[#C22E19] text-[#C22E19] font-bold">
                                      −{asp.negativeCount} FRICTION
                                    </span>
                                  )}
                                </div>
                              </div>
                              {samplesList.length > 0 ? (
                                <ul className="list-none m-0 p-0 flex flex-col gap-1.5">
                                  {samplesList.map((quote, qIdx) => (
                                    <li key={qIdx} className="font-body-md text-[14px] italic text-primary pl-2.5 border-l-2 border-secondary-container">
                                      “{quote}”
                                    </li>
                                  ))}
                                </ul>
                              ) : (
                                <p className="font-label-sm text-label-sm text-outline m-0">No extra verbatim quotes recorded.</p>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* SECTION 6: KEY TOPICS & PROS/CONS */}
              <section className="flex flex-col gap-space-md">
                {analysis?.keyPoints && analysis.keyPoints.length > 0 && (
                  <div className="border-[1.5px] border-primary bg-surface-container-lowest p-space-md shadow-[4px_4px_0px_#1d1b19]">
                    <span className="font-label-sm text-label-sm tracking-widest text-outline uppercase block mb-2">
                      RECURRENT SUBJECT VECTORS
                    </span>
                    <div className="flex flex-wrap items-center gap-2 font-body-lg text-body-lg text-primary">
                      {analysis.keyPoints.slice(0, 6).map((point, idx) => (
                        <mark
                          key={idx}
                          className="bg-secondary-container text-primary px-2 py-0.5 font-semibold border border-primary"
                        >
                          {point}
                        </mark>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-space-md">
                  {/* Evidence of Merit */}
                  <div className="border-[1.5px] border-primary bg-surface-container-low p-space-md shadow-[4px_4px_0px_#1d1b19] flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between border-b-[1.5px] border-primary pb-space-xs mb-space-md">
                        <span className="font-label-md text-label-md uppercase tracking-wider text-primary font-extrabold flex items-center gap-1.5">
                          <span className="w-4 h-4 bg-primary text-primary-fixed flex items-center justify-center text-xs font-bold" aria-hidden="true">
                            +
                          </span>
                          EVIDENCE OF MERIT
                        </span>
                        <span className="font-label-sm text-label-sm text-outline">
                          [ {analysis?.pros?.length || 0} ITEMS LOGGED ]
                        </span>
                      </div>
                      {analysis?.pros && analysis.pros.length > 0 ? (
                        <ul className="flex flex-col gap-space-sm font-body-md text-body-md text-on-surface list-none p-0 m-0">
                          {analysis.pros.slice(0, 5).map((pro, idx) => (
                            <li key={`pro-${idx}`} className="flex items-start gap-space-xs">
                              <span className="font-label-md text-label-md font-bold text-[#1F6B45] mt-1" aria-hidden="true">
                                +
                              </span>
                              <span>{pro}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="font-body-md text-body-md text-on-surface-variant">
                          No distinct positive highlights isolated.
                        </p>
                      )}
                    </div>
                    <div className="mt-space-md pt-space-xs border-t border-outline-variant font-label-sm text-label-sm text-outline uppercase tracking-wider">
                      STATUS: AFFIRMATIVE PROOF LOGGED
                    </div>
                  </div>

                  {/* Friction Points */}
                  <div className="border-[1.5px] border-primary bg-surface-container-low p-space-md shadow-[4px_4px_0px_#1d1b19] flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between border-b-[1.5px] border-primary pb-space-xs mb-space-md">
                        <span className="font-label-md text-label-md uppercase tracking-wider text-primary font-extrabold flex items-center gap-1.5">
                          <span className="w-4 h-4 bg-primary text-primary-fixed flex items-center justify-center text-xs font-bold" aria-hidden="true">
                            −
                          </span>
                          FRICTION POINTS &amp; CRITIQUES
                        </span>
                        <span className="font-label-sm text-label-sm text-outline">
                          [ {analysis?.cons?.length || 0} ITEMS LOGGED ]
                        </span>
                      </div>
                      {analysis?.cons && analysis.cons.length > 0 ? (
                        <ul className="flex flex-col gap-space-sm font-body-md text-body-md text-on-surface list-none p-0 m-0">
                          {analysis.cons.slice(0, 5).map((con, idx) => (
                            <li key={`con-${idx}`} className="flex items-start gap-space-xs">
                              <span className="font-label-md text-label-md font-bold text-error mt-1" aria-hidden="true">
                                −
                              </span>
                              <span>{con}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="font-body-md text-body-md text-on-surface-variant">
                          No recurrent friction points isolated in sampled reviews.
                        </p>
                      )}
                    </div>
                    <div className="mt-space-md pt-space-xs border-t border-outline-variant font-label-sm text-label-sm text-outline uppercase tracking-wider">
                      STATUS: FRICTION LOGGED · USER CAUTION
                    </div>
                  </div>
                </div>
              </section>

              {/* SECTION 7: SAMPLE CUSTOMER TESTIMONY & FULL LIST */}
              {(positiveReviewObj || negativeReviewObj || reviews.length > 0) && (
                <section className="flex flex-col gap-space-md">
                  <div className="flex items-center justify-between border-b-[1.5px] border-primary pb-space-xs">
                    <div>
                      <span className="font-label-sm text-label-sm text-outline uppercase tracking-widest block">
                        DEPOSITIONS IN RECORD
                      </span>
                      <h2 className="font-headline-sm text-headline-sm uppercase text-primary font-bold">
                        SAMPLE CUSTOMER TESTIMONY (ON THE RECORD)
                      </h2>
                    </div>
                    <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider hidden sm:inline">
                      VERIFIED STORE LISTINGS
                    </span>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-space-md">
                    {positiveReviewObj && (() => {
                      const rInfo = formatRating(positiveReviewObj.rating);
                      return (
                        <article className="border-[1.5px] border-primary bg-surface-container-low p-space-md md:p-space-lg shadow-[4px_4px_0px_#1d1b19] flex flex-col justify-between">
                          <div className="flex flex-col gap-space-sm">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant pb-space-xs">
                              <div className="flex flex-wrap items-center gap-space-xs">
                                <span
                                  className={`font-label-md text-label-md font-bold ${rInfo.rated ? 'text-primary' : 'text-outline'
                                    }`}
                                >
                                  {rInfo.text}
                                </span>
                                {positiveReviewObj.verifiedPurchase && (
                                  <span className="px-1.5 py-0.5 bg-primary text-primary-fixed font-label-sm text-label-sm uppercase">
                                    VERIFIED BUYER
                                  </span>
                                )}
                                {positiveReviewObj.hasImages && (
                                  <span className="px-1.5 py-0.5 border border-outline font-label-sm text-label-sm uppercase text-outline">
                                    PHOTOS ATTACHED
                                  </span>
                                )}
                              </div>
                              <span className="font-label-sm text-label-sm text-on-surface-variant uppercase">
                                {positiveReviewObj.platform || 'Store'}
                                {positiveReviewObj.reviewDate ? ` (${positiveReviewObj.reviewDate})` : ''}
                              </span>
                            </div>

                            {positiveReviewObj.title && (
                              <h3 className="font-headline-sm text-[15px] md:text-[16px] leading-snug text-primary font-bold m-0">
                                {positiveReviewObj.title}
                              </h3>
                            )}

                            <div className="pl-space-md py-1 dossier-quote-bar">
                              <p className="font-body-quote text-[13.5px] md:text-[14px] leading-relaxed italic text-primary m-0">
                                “{positiveReviewObj.content || positiveReviewObj.text}”
                              </p>
                            </div>
                          </div>

                          <div className="mt-space-md pt-space-sm border-t border-outline-variant flex flex-wrap items-center justify-between gap-2">
                            <span className="font-label-sm text-label-sm text-outline uppercase tracking-wider">
                              {positiveReviewObj.reviewerName
                                ? `BY: ${positiveReviewObj.reviewerName}`
                                : 'AFFIRMATIVE DEPOSITION'}
                              {positiveReviewObj.helpfulVotes ? ` · ${positiveReviewObj.helpfulVotes}` : ''}
                            </span>
                            {positiveReviewObj.url && (
                              <a
                                href={positiveReviewObj.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-label-sm text-label-sm font-bold text-primary hover:underline uppercase"
                              >
                                Verify original review on {positiveReviewObj.platform || 'source'} ↗
                              </a>
                            )}
                          </div>
                        </article>
                      );
                    })()}

                    {negativeReviewObj && (() => {
                      const rInfo = formatRating(negativeReviewObj.rating);
                      return (
                        <article className="border-[1.5px] border-primary bg-surface-container-low p-space-md md:p-space-lg shadow-[4px_4px_0px_#1d1b19] flex flex-col justify-between">
                          <div className="flex flex-col gap-space-sm">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant pb-space-xs">
                              <div className="flex flex-wrap items-center gap-space-xs">
                                <span
                                  className={`font-label-md text-label-md font-bold ${rInfo.rated ? 'text-error' : 'text-outline'
                                    }`}
                                >
                                  {rInfo.text}
                                </span>
                                {negativeReviewObj.verifiedPurchase && (
                                  <span className="px-1.5 py-0.5 bg-primary text-primary-fixed font-label-sm text-label-sm uppercase">
                                    VERIFIED BUYER
                                  </span>
                                )}
                              </div>
                              <span className="font-label-sm text-label-sm text-on-surface-variant uppercase">
                                {negativeReviewObj.platform || 'Store'}
                                {negativeReviewObj.reviewDate ? ` (${negativeReviewObj.reviewDate})` : ''}
                              </span>
                            </div>

                            {negativeReviewObj.title && (
                              <h3 className="font-headline-sm text-[15px] md:text-[16px] leading-snug text-primary font-bold m-0">
                                {negativeReviewObj.title}
                              </h3>
                            )}

                            <div className="border-l-4 border-error pl-space-md py-1">
                              <p className="font-body-quote text-[13.5px] md:text-[14px] leading-relaxed italic text-primary m-0">
                                “{negativeReviewObj.content || negativeReviewObj.text}”
                              </p>
                            </div>
                          </div>

                          <div className="mt-space-md pt-space-sm border-t border-outline-variant flex flex-wrap items-center justify-between gap-2">
                            <span className="font-label-sm text-label-sm text-outline uppercase tracking-wider">
                              {negativeReviewObj.reviewerName
                                ? `BY: ${negativeReviewObj.reviewerName}`
                                : 'CRITICAL DEPOSITION'}
                              {negativeReviewObj.helpfulVotes ? ` · ${negativeReviewObj.helpfulVotes}` : ''}
                            </span>
                            {negativeReviewObj.url && (
                              <a
                                href={negativeReviewObj.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-label-sm text-label-sm font-bold text-primary hover:underline uppercase"
                              >
                                Verify original review on {negativeReviewObj.platform || 'source'} ↗
                              </a>
                            )}
                          </div>
                        </article>
                      );
                    })()}
                  </div>

                  {reviews.length > 0 && (
                    <>
                      <button
                        type="button"
                        aria-expanded={showAllReviews}
                        onClick={() => setShowAllReviews((prev) => !prev)}
                        className="w-full py-space-sm bg-surface-container-high border-[1.5px] border-primary text-primary font-label-md text-label-md uppercase tracking-wider shadow-[4px_4px_0px_#1d1b19] hover:bg-surface-container active:translate-x-[2px] active:translate-y-[2px] active:shadow-none cursor-pointer flex items-center justify-center gap-space-xs dossier-btn-interactive"
                      >
                        <span>
                          {showAllReviews
                            ? `COLLAPSE FULL DEPOSITION ARCHIVE (${reviews.length})`
                            : `VIEW ALL ${reviews.length} ANALYZED REVIEWS WITH VERIFICATION LINKS`}
                        </span>
                        <span className="font-headline-sm" aria-hidden="true">
                          {showAllReviews ? '↑' : '↓'}
                        </span>
                      </button>

                      {showAllReviews && (
                        <div className="flex flex-col gap-space-sm mt-space-xs dossier-drawer-enter">
                          {reviews.map((rev, idx) => {
                            const rInfo = formatRating(rev.rating);
                            return (
                              <article
                                key={idx}
                                className="border border-primary bg-surface-container-lowest p-space-md flex flex-col gap-2"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant pb-1 font-label-sm text-label-sm">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-bold text-primary">
                                      ENTRY #{String(idx + 1).padStart(2, '0')}
                                    </span>
                                    <span className={`font-bold ${rInfo.rated ? 'text-primary' : 'text-outline'}`}>
                                      {rInfo.text}
                                    </span>
                                    {rev.verifiedPurchase && (
                                      <span className="px-1 bg-[#D8E6D5] border border-[#1F6B45] text-[#1F6B45] font-bold">
                                        VERIFIED BUYER
                                      </span>
                                    )}
                                  </div>
                                  <span className="text-on-surface-variant uppercase">
                                    {rev.platform || 'Store'}
                                    {rev.reviewDate ? ` · ${rev.reviewDate}` : ''}
                                  </span>
                                </div>
                                {rev.title && (
                                  <h4 className="font-headline-sm text-[14.5px] md:text-[15px] leading-snug font-bold text-primary m-0">
                                    {rev.title}
                                  </h4>
                                )}
                                <p className="font-body-md text-[13.5px] md:text-[14px] leading-relaxed text-on-surface italic m-0">
                                  “{rev.content || rev.text}”
                                </p>
                                <div className="flex flex-wrap items-center justify-between gap-2 font-label-sm text-label-sm text-outline">
                                  <span>
                                    {rev.reviewerName || 'Verified Customer'}
                                    {rev.helpfulVotes ? ` · ${rev.helpfulVotes}` : ''}
                                  </span>
                                  {rev.url && (
                                    <a
                                      href={rev.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-primary font-bold hover:underline uppercase"
                                    >
                                      Visit Source Page ↗
                                    </a>
                                  )}
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}
                </section>
              )}
            </>
          )}

          {/* SECTION 8: ACTIONS & DOSSIER OPERATIONS */}
          <section className="border-t-[1.5px] border-primary pt-space-lg flex flex-col sm:flex-row items-center justify-between gap-space-md pb-space-lg">
            <div className="flex items-center gap-space-xs font-label-sm text-label-sm text-outline uppercase">
              <span className="w-2 h-2 bg-primary inline-block" aria-hidden="true" />
              <span>
                {exportNotice
                  ? 'CASE DOSSIER JSON DOWNLOADED LOCALLY'
                  : 'DOSSIER STATUS: PERSISTED IN SESSION · READY FOR EXPORT OR RESET'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-space-sm w-full sm:w-auto">
              <button
                type="button"
                onClick={handleExportJson}
                className="flex-1 sm:flex-none px-space-md py-space-sm bg-surface-container-low text-primary font-label-md text-label-md uppercase tracking-wider border-[1.5px] border-primary shadow-[4px_4px_0px_#1d1b19] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[3px_3px_0px_#1d1b19] active:translate-x-[3px] active:translate-y-[3px] active:shadow-none cursor-pointer flex items-center justify-center gap-space-xs dossier-btn-interactive"
              >
                <span>{exportNotice ? 'EXPORTED JSON ✓' : 'EXPORT CASE DOSSIER (JSON)'}</span>
                <span className="font-bold" aria-hidden="true">[↓]</span>
              </button>

              <button
                type="button"
                onClick={handleReset}
                className="flex-1 sm:flex-none px-space-lg py-space-sm bg-secondary-container text-primary font-label-md text-label-md font-bold uppercase tracking-wider border-[1.5px] border-primary shadow-[4px_4px_0px_#1d1b19] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[3px_3px_0px_#1d1b19] active:translate-x-[3px] active:translate-y-[3px] active:shadow-none text-center flex items-center justify-center gap-space-xs cursor-pointer dossier-btn-interactive"
              >
                <span>START NEW ANALYSIS</span>
                <span className="font-headline-sm" aria-hidden="true">→</span>
              </button>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
