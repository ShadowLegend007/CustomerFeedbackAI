# NeuraGlance — Architecture, Workflow & Codebase Explanation

This document explains the internal architecture, end-to-end data flow, file-by-file responsibilities, scraping mechanisms, and on-device Machine Learning / NLP pipeline powering **NeuraGlance**.

---

## 1. High-Level Architecture

NeuraGlance is a consumer-review intelligence application with a React (Vite) frontend and an Express/Node.js backend:

- **Frontend (`client/`)**: React single-page application following the **The Review Dossier** editorial/archival aesthetic (`Bricolage Grotesque`, `Newsreader`, and `JetBrains Mono`).
- **Backend (`server/`)**: Node.js & Express API providing product search (`/api/search/:productName`), direct product URL analysis (`/api/url`), health checks (`/api/health`), in-memory caching, and Render keep-alive scheduling.
- **Data Acquisition**: Direct HTTP fetching (Axios + Cheerio) with headless Chromium fallback (Puppeteer) targeting public customer reviews from Amazon and Flipkart product listings, verified with listing provenance checks and English language screening.
- **AI & NLP Layer**: Local NLP/ML processing via `natural` and `sentiment` (Naive Bayes classifier, AFINN-165 lexicon + domain scoring, Brill POS noun-phrase Aspect-Based Sentiment Analysis, and TF-IDF keyword extraction). No external LLM APIs or mock fallback datasets are injected.

---

## 2. End-to-End Workflow

```
[ User in Browser ]
       │ Enters product name or direct Amazon / Flipkart URL
       ▼
[ React Frontend: client/src/components/AnalyzePage.jsx ]
       │ GET /api/search/:productName  OR  POST /api/url
       ▼
[ Express Router: server/routes/apiRoutes.js ]
       │
       ├── Check in-memory Cache (server/utils/cache.js)
       │    └── Return immediately if cached sufficient verified analysis exists
       │
       ├── Parallel Scraping Engine (server/services/scraperService.js + browser.js)
       │    ├── Amazon: listing resolution, ASIN canonicalization, DOM review extraction
       │    └── Flipkart: listing resolution, PID canonicalization, Certified Buyer DOM extraction
       │    └── Provenance, duplicate, ad/spec snippet, and English filtering (`languagedetect`)
       │
       ▼
[ Minimum Verified Gate (aiService.js: MIN_VERIFIED_REVIEWS = 5) ]
       │ If verified count < 5 -> status: "insufficient_reviews", analysis: null
       ▼
[ Local ML / NLP Pipeline: server/services/mlModel.js ]
       │
       ├── 1. Supervised Naive Bayes Classification (`natural.BayesClassifier`)
       ├── 2. AFINN Lexicon + Clause Polarity Scoring (`sentiment` + DOMAIN_SENTIMENT_EXTRAS)
       ├── 3. Dynamic Aspect-Based Sentiment Analysis (`BrillPOSTagger` noun phrases + clause polarity)
       ├── 4. TF-IDF Key Term Extraction (`natural.TfIdf`)
       └── 5. Pros, Cons & Dynamic Summary Generation
       │
       ▼
[ JSON Response ] ───► [ AnalyzePage.jsx Dashboard ]
                       ├── Positive / Critical Sentiment Overview & Aspect Distribution
                       ├── Verbatim Quote Inspection & Full Review Verification Links
                       ├── Sources Ledger & Case Export (JSON)
```

---

## 3. File-by-File Breakdown

### Backend (`server/`)

- **`server/server.js`**
  - Express entry point configuring CORS, JSON parsing, `/api` routing, static asset serving from `client/dist`, Render keep-alive startup, and clean shutdown (`SIGINT`, `SIGTERM`).
- **`server/routes/apiRoutes.js`**
  - Mounts `/api/health`, `/api/search/:productName`, and `/api/url`.
- **`server/controllers/`**
  - `searchController.js`: Orchestrates parallel Amazon and Flipkart review extraction with per-source timeouts (`30000ms`), source card construction, and verified-only caching.
  - `urlController.js`: Handles direct submitted product URLs, canonicalizing Amazon ASINs and Flipkart PIDs before running verification and ML analysis.
  - `healthController.js`: Returns `{ status: 'ok' }` for health monitoring and keep-alive checks.
- **`server/services/`**
  - `scraperService.js`: Resolves matching product listings (`matchesCandidateTitle`), canonicalizes store URLs, parses Amazon and Flipkart review DOM structures, verifies buyer provenance, filters non-English or promotional snippets, and deduplicates entries.
  - `mlModel.js`: Trains an in-memory `natural.BayesClassifier`, computes review and clause polarity via AFINN-165 + domain extras, extracts dynamic product aspects via POS tagging, extracts TF-IDF key terms, and builds pros/cons/summary output.
  - `aiService.js`: Applies `filterVerifiedCustomerReviewsWithStats` and the `MIN_VERIFIED_REVIEWS` (`5`) threshold before delegating to `analyzeCustomerFeedbackML`.
- **`server/utils/`**
  - `browser.js`: Shared Puppeteer browser management with resource blocking (`image`, `font`, `media`) and configurable headless/executable options.
  - `cache.js`: 1-hour TTL in-memory `Map` cache (`reviewCache`).
  - `keepAlive.js`: Schedules `node-cron` (`*/14 * * * *`) pings to `KEEP_ALIVE_URL` or `RENDER_EXTERNAL_URL` `/api/health` to prevent Render free-tier inactivity shutdowns.
  - `urlHelper.js`: URL normalization and Puppeteer auto-scroll helpers.

### Frontend (`client/`)

- **`client/src/App.jsx`**: Client-side view state (`home`, `analyze`, `about`, `contact`), accessibility skip link, and layout wrapper.
- **`client/src/components/Header.jsx` & `Footer.jsx`**: Sticky archival navigation bar (`NeuraGlance` in `Xeroda`) and compact footer.
- **`client/src/components/HomePage.jsx`**: Hero fold, animated dossier counters/sparkline (`AnimatedNumber.jsx`, `LiveSparkline.jsx`), workflow overview, and navigation actions.
- **`client/src/components/AnalyzePage.jsx`**: Search by product name or direct storefront URL, interactive aspect sorting/filtering with expandable verbatim evidence quotes, pros/cons, sample & full review cards with source links, insufficient-evidence warning state, and JSON dossier export.
- **`client/src/components/AboutPage.jsx`**: Project origin (2nd-year hackathon showcased at AIGNITE 23, HIT Kolkata -> 4th-year redevelopment), implemented methodology pillars, click-to-reveal initial contributor details, and acknowledgements.
- **`client/src/components/ContactPage.jsx`**: Contact form (Getform.io) and telemetry panel.
- **`client/src/styles.css`**: Global scrollbar hiding, dossier animations, focus accessibility styles, and responsive table rules.
