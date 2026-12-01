# NeuraGlance — Architecture, Workflow & Codebase Explanation

This document explains the internal architecture, end-to-end data flow, file-by-file responsibilities, scraping mechanisms, and on-device Machine Learning / NLP pipeline powering **NeuraGlance**.

---

## Table of Contents
1. [High-Level Architecture](#1-high-level-architecture)
2. [End-to-End Workflow: Where Data Comes From & How It Moves](#2-end-to-end-workflow-where-data-comes-from--how-it-moves)
3. [File-by-File Breakdown](#3-file-by-file-breakdown)
   - [Backend Core & Entry](#backend-core--entry)
   - [Controllers & Routing](#controllers--routing)
   - [Services (Scraper & On-Device ML)](#services-scraper--on-device-ml)
   - [Utilities](#utilities)
   - [Frontend Components & Styles](#frontend-components--styles)
4. [Data Sourcing & Anti-Bot Strategy](#4-data-sourcing--anti-bot-strategy)
5. [Where the ML Model Comes From & How It Runs in JS/TSX Without Python](#5-where-the-ml-model-comes-from--how-it-runs-in-jstsx-without-python)
6. [On-Device Machine Learning & NLP Pipeline](#6-on-device-machine-learning--nlp-pipeline)
7. [Summary Flowchart](#7-summary-flowchart)

---

## 1. High-Level Architecture

NeuraGlance is a full-stack, on-device AI product review and customer sentiment analysis engine:

- **Frontend**: React (Vite) single-page application with a glassmorphic dark theme, responsive single-screen layouts, interactive charts, and verified review source cards.
- **Backend**: Node.js & Express API providing product review search endpoints, URL analyzers, and caching.
- **Data Acquisition**: Headless Chromium (Puppeteer) and HTTP scrapers targeting live feedback across Amazon, Flipkart, and major technology review platforms (PCMag, Tom's Guide, GSMArena, Reddit, TechRadar).
- **AI & NLP Layer**: 100% on-device Machine Learning using Natural Language Processing (`natural` + `sentiment`). **No external cloud APIs (like Google Gemini or OpenAI) are used**, and **no mock/demo fallback data** is injected.

---

## 2. End-to-End Workflow: Where Data Comes From & How It Moves

```
[ User in Browser ]
       │
       │ Enters product name (e.g., "Samsung S24") or URL
       ▼
[ React Frontend: AnalyzePage.jsx ]
       │
       │ GET /api/search/:productName  OR  POST /api/url
       ▼
[ Express Router: apiRoutes.js ]
       │
       ▼
[ Controller: searchController.js / urlController.js ]
       │
       ├── Check in-memory Cache (cache.js)
       │    └── If valid cached reviews exist, return immediately
       │
       ├── Parallel Scraping Engine (scraperService.js + browser.js)
       │    ├── Amazon: DDG indexer queries `site:amazon.com <product> reviews`
       │    ├── Flipkart: DDG indexer queries `site:flipkart.com <product> reviews`
       │    └── Web Reviews: DDG queries `<product> customer reviews ratings pros cons`
       │    └── Canonicalize URLs (extract clean ASIN `dp/B0...`, clean Flipkart PID)
       │
       ▼
[ Aggregated Reviews Array (20 - 30 real customer reviews) ]
       │
       ▼
[ On-Device ML Pipeline: mlModel.js ]
       │
       ├── 1. Naive Bayes Classification (Supervised training on consumer vocabulary)
       ├── 2. Comparative AFINN Lexicon Polarity Scoring
       ├── 3. Aspect-Based Sentiment Analysis (ABSA: Battery, Display, Camera, etc.)
       ├── 4. TF-IDF Key Topic Extraction (Filtering stopwords)
       ├── 5. Pros & Cons Sentence Extraction & Ranking
       └── 6. Dynamic Summary Generation
       │
       ▼
[ JSON Response ] ───► [ Frontend React Dashboard ]
                       ├── Positive Sentiment Gauge & Breakdown
                       ├── Aspect Scores (Bar Meters + Quotes)
                       ├── Official Verified Store Cards (Direct links)
                       └── Live Review Cards with "Verify on Source ↗" links
```

---

## 3. File-by-File Breakdown

### Backend Core & Entry

- **`server/server.js`**
  - Express server entry point.
  - Configures CORS, JSON parsing, API routing (`/api`), and static asset serving from `client/dist`.
  - Initializes the shared Puppeteer browser instance on server startup via `initBrowser()`.
  - Implements clean shutdown hooks (`SIGINT`, `SIGTERM`) to terminate the Chromium process gracefully without orphan processes.

### Controllers & Routing

- **`server/routes/apiRoutes.js`**
  - Defines the REST API endpoints:
    - `GET /api/search/:productName` -> Handled by `searchController.js`
    - `POST /api/url` -> Handled by `urlController.js`
    - `GET /api/health` -> Handled by `healthController.js`
    - `POST /api/debug` & `GET /api/test-scraper` -> Handled by `debugController.js`

- **`server/controllers/searchController.js`**
  - Orchestrates product search by name.
  - Queries `reviewCache` to avoid re-scraping recent searches.
  - Executes parallel scraping across Amazon, Flipkart, and Web publishers with timeout cancellation (`clearTimeout`) to prevent hanging requests.
  - Dispatches scraped reviews to `analyzeCustomerFeedbackML()` in `mlModel.js`.
  - Extracts canonical store URLs and assembles verified source metadata.
  - **Important safeguard**: Never caches empty results (`reviews.length === 0`), ensuring failed requests can be retried immediately.

- **`server/controllers/urlController.js`**
  - Handles direct product page URL submissions from Amazon, Flipkart, or third-party stores.
  - Parses the URL hostname to route to platform-specific scrapers.
  - Sanitizes input URLs and extracts product name/slug.
  - Feeds extracted reviews into the ML engine and returns analysis alongside clean store links.

- **`server/controllers/healthController.js`**
  - Provides a lightweight health check endpoint returning server status, uptime, and Puppeteer readiness.

- **`server/controllers/debugController.js`**
  - Development tools for inspecting rendered DOM markup and testing raw scraping outputs.

### Services (Scraper & On-Device ML)

- **`server/services/scraperService.js`**
  - The web data ingestion engine.
  - **`canonicalizeAmazonUrl(rawUrl, productName)`**: Strips transient ad redirects (`picassoRedirect`), tracking parameters (`ref=`, `dib=`, `qid=`), and extracts the 10-character alphanumeric ASIN (`https://www.amazon.com/dp/${ASIN}`). Prevents Amazon's `"Sorry! Something went wrong!"` error page.
  - **`canonicalizeFlipkartUrl(rawUrl, productName)`**: Cleans Flipkart tracking parameters (`otracker`, `lid`), retaining clean product/review URLs.
  - **`queryDuckDuckGoResults(query, timeout)`**: Uses Puppeteer to execute fast text search queries without getting tarpitted by anti-bot challenge scripts.
  - **`scrapeAmazonReviews(productName)`**: Gathers Amazon customer feedback and canonical product pages.
  - **`scrapeFlipkartReviews(productName)`**: Extracts Flipkart customer ratings and reviews.
  - **`scrapeGoogleReviews(productName)`**: Aggregates tech review publishers (PCMag, Tom's Guide, GSMArena, TheVerge, Reddit) and decodes direct article links.
  - **`isRelevantResult(text, title, query)`**: Keyword relevance filter to reject irrelevant sponsored accessories or unrelated media.

- **`server/services/mlModel.js`**
  - 100% on-device Machine Learning pipeline for sentiment and feedback extraction.
  - **Naive Bayes Classifier**: Supervised model trained at startup on positive, negative, and neutral consumer review corpora using `natural.BayesClassifier`.
  - **AFINN Lexicon**: Evaluates comparative word-level polarity scores via `sentiment`.
  - **Aspect-Based Sentiment Analysis (ABSA)**: Classifies feedback into 6 hardware/software domains:
    1. *Performance & Speed*
    2. *Battery Life & Charging*
    3. *Camera & Photography*
    4. *Build Quality & Design*
    5. *Display & Screen*
    6. *Value for Money & Price*
  - **TF-IDF Keyword Extraction**: Uses `natural.TfIdf` to identify prominent topics across reviews while filtering out common English stopwords.
  - **Pros & Cons Ranking**: Splits reviews into sentences, scores each sentence, and extracts the top positive and negative feedback points.

- **`server/services/aiService.js`**
  - Lightweight abstraction adapter wrapping `analyzeCustomerFeedbackML()` from `mlModel.js`. Ensures backwards-compatible interfaces for controllers.

### Utilities

- **`server/utils/browser.js`**
  - Manages the lifecycle of the headless Chromium instance via Puppeteer.
  - Configures optimal browser launch flags (`--no-sandbox`, `--disable-dev-shm-usage`, `--disable-gpu`) for stable background execution.
  - Exports `initBrowser()`, `getBrowser()`, and `closeBrowser()`.

- **`server/utils/cache.js`**
  - In-memory key-value cache (`reviewCache`) with a 1-hour Time-To-Live (TTL).
  - Eliminates duplicate scraping overhead when multiple requests search for the same product.

- **`server/utils/urlHelper.js`**
  - URL validation, protocol normalization, and Puppeteer smooth auto-scrolling helpers.

---

### Frontend Components & Styles

- **`client/src/main.jsx`**
  - React application mount point using `ReactDOM.createRoot`.

- **`client/src/App.jsx`**
  - Core React app shell. Handles client-side view switching (`home`, `analyze`, `about`, `contact`), ripple animations, and layout structure (`Header`, `main`, `Footer`).

- **`client/src/styles.css`**
  - Complete stylesheet for NeuraGlance.
  - Glassmorphic dark theme variables (`--primary`, `--secondary`, `--dark-card`, `--border-color`).
  - Viewport-fitted single-screen pages (`overflow: hidden` on body, scrollbar suppression, flex column containment).
  - Custom water-glass and glassmorphism styling for buttons, cards, and input groups.

- **`client/src/components/AnalyzePage.jsx`**
  - The primary feedback analytics dashboard.
  - Features:
    - Dual search forms: **Search by Name** and **Search by URL**.
    - Loading states with progress spinners.
    - **Official Review Pages & Source Verification**: Direct link cards pointing to canonical store pages (Amazon, Flipkart, Google Search) with clear review counters.
    - **Sentiment Overview**: Real-time percentage gauge and tone summary.
    - **Aspect Breakdown**: Visual progress bars and sentiment badges for Performance, Battery, Camera, Build, Display, and Price.
    - **Key Topics**: Interactive TF-IDF topic pills.
    - **Pros & Cons**: Side-by-side strengths and weaknesses cards.
    - **Sample Reviews**: Individual review excerpts with direct `"Verify original review on source ↗"` external links.

- **`client/src/components/HomePage.jsx`**
  - Glassmorphic landing page featuring quick feature highlights and call-to-action buttons to launch analysis.

- **`client/src/components/AboutPage.jsx`** & **`client/src/components/ContactPage.jsx`**
  - Informational pages fitted to a single screen without scrollbars, maintaining UI consistency.

- **`client/src/components/Header.jsx`** & **`client/src/components/Footer.jsx`**
  - Fixed navigation bar and footer with pill-shaped glassmorphic navigation links.

---

## 4. Data Sourcing & Anti-Bot Strategy

### The Login Misconception: Do Amazon & Flipkart Require Login?
A common misconception is that Amazon and Flipkart require a user account/login to read product reviews. **In reality, they do not.**
- If you open an Incognito/Private window in Chrome and visit any Amazon product (`amazon.in/dp/B0...`) or Flipkart product (`flipkart.com/.../p/...`), all customer reviews, star ratings, and buyer comments are **completely public**. E-commerce sites deliberately keep reviews public so that search engines (Google, Bing) can crawl and index them for SEO.
- **Why automated bots encounter a login page or CAPTCHA**: This is **Anti-Bot WAF (Web Application Firewall)** detection (AWS WAF on Amazon, Akamai/PerimeterX on Flipkart). When their servers detect headless Chromium fingerprints, rapid queries, or absent user session tokens, they intentionally divert the scraper to a CAPTCHA or `ap/signin` page to block automated scrapers.

### Why Setting Up an Automated Login is NOT Viable (and Risky)
Setting up automated login (email/password scripts) in Puppeteer does not solve scraping and introduces major issues:
1. **Two-Factor Authentication (2FA / OTP)**: Every time an automated headless browser logs in from a new session or IP, Amazon and Flipkart send a 6-digit SMS OTP to your registered mobile phone and present a visual puzzle/CAPTCHA. A headless script cannot automatically bypass phone OTPs.
2. **Account Suspension Risk**: Scraping while logged into your personal retail account violates Amazon's and Flipkart's Terms of Service and will trigger automated security lockouts or permanent bans on your personal shopping account.
3. **Security Vulnerability**: Storing plaintext credentials or session cookies in a local application is an insecure antipattern.

### How NeuraGlance Ensures Only Genuine Reviews Are Analyzed
To guarantee that neither store meta boilerplates, product catalog specs, nor AI-generated aggregate blurbs are ever ingested as customer feedback:
1. **Rejection of Site Meta Boilerplates**: Search engine index pages frequently include boilerplate descriptions like *"Read Latest Reviews of ... on Flipkart.com. Find genuine customer reviews and ratings"* or *"Find helpful customer reviews and review ratings for ... at Amazon.com. Read honest and unbiased product reviews from our users"*. NeuraGlance strictly blacklists these templates.
2. **Rejection of Product Specifications & EMI Catalog Offers**: Product listings frequently contain technical bullet lists (e.g., *"LCD 3.2K, 8GB RAM, 128GB ROM, Wi-Fi, Quad Speakers Dolby Atmos..."*), financing disclosures (*"EMI options may be available from other banks on payments page..."*), or category tags (*"Online shopping for ... from a great selection at Electronics Store"*). NeuraGlance uses strict multi-pattern detection to reject all catalog metadata, financing disclaimers, and hardware specification sheets.
3. **Exclusion of Amazon's AI "Customers say" Aggregate Section**: Amazon displays an AI-generated average review overview labeled *"Customers say"* (`Generated from the text of customer reviews`). Because this is an AI synthesis rather than an individual customer's lived opinion, NeuraGlance explicitly excludes this summary and focuses exclusively on human buyer reviews.
4. **Dedicated Review URL Scraping (`/product-reviews/${asin}`)**: Rather than taking general search result snippets from `/dp/` product pages, NeuraGlance navigates directly to Amazon's dedicated review pages (`/product-reviews/${asin}/...`) and Flipkart's review endpoints (`/product-reviews/...`), pulling verified buyer cards directly from the review DOM containers (`div[data-hook="review"]`, `.EPC-Eu`, etc.).
5. **Customer Photo & Genuine Buyer Evidence (`detectReviewImages`)**: Reviews that contain customer photos (under Amazon's *"Reviews with images"* or with photo attachments) and verified purchase tokens are prioritized and flagged with `📷 Photos Attached` and `✓ Verified Buyer` badges.
6. **Two-Stage Verification & Cleaning Gate**: Before any review is passed to the ML pipeline (`analyzeReviewsWithNLP()`), it passes through `cleanReviewText()` (stripping review artifacts, HTML entities, and date stamps) and a final `isValidCustomerReview()` check. If a product listing has 0 genuine user reviews, catalog listings are never substituted; only authentic feedback from tech communities (e.g. Reddit tech forums, GSMArena, 91Mobiles) is utilized.

---

## 5. Where the ML Model Comes From & How It Runs in JS/TSX Without Python

A frequent question when reviewing this codebase is:
> *"Where is the ML model coming from, and how is it performing Natural Language Processing on React (TSX/JSX) without a Python backend like PyTorch, Scikit-Learn, or FastAPI?"*

Here is the exact technical explanation:

### 1. Where Does the Model Come From?
The ML model is **not** a multi-gigabyte black-box weight file (`.bin`, `.pt`, or `.onnx`) downloaded from Hugging Face, nor does it call a remote API. Instead, it is an **embedded, in-memory Machine Learning engine** defined entirely in JavaScript inside [mlModel.js](file:///d:/Programming/CustomerFeedbackAI/server/services/mlModel.js):

- **Supervised Training Corpus**: At boot, `trainClassifier()` instantiates a `natural.BayesClassifier()`. It trains in memory using a curated dataset of positive, negative, and neutral customer feedback documents covering performance, battery life, camera quality, build durability, software, and pricing.
- **AFINN-165 Lexicon**: Provided by the `sentiment` package. It contains a compiled dictionary of English words and phrases with pre-assigned valence polarity scores (ranging from `-5` to `+5`).
- **TF-IDF Term Matrix**: Computed on the fly using `natural.TfIdf()`. It calculates word frequencies across the scraped reviews to extract product-specific keywords and themes.

### 2. How Does It Run Without Python?
Machine learning algorithms (such as Bayes conditional probability $P(C \mid X) = \frac{P(X \mid C) \cdot P(C)}{P(X)}$, tokenization, stemming, TF-IDF weights, and lexicon polarity matching) are **mathematical equations and string algorithms**. They do not intrinsically belong to Python.

Node.js runs on Google's high-performance **V8 C++ engine**. The npm ecosystem has native JavaScript implementations of the most widely used NLP algorithms:

| Python Equivalent | NeuraGlance Node.js Implementation | Purpose in NeuraGlance |
| :--- | :--- | :--- |
| `nltk` / `spaCy` | `natural` (Sentence & Word Tokenizers) | Splitting raw review paragraphs into analyzed sentences |
| `sklearn.naive_bayes.MultinomialNB` | `natural.BayesClassifier` | Supervised probability classification of positive/negative feedback |
| `sklearn.feature_extraction.text.TfidfVectorizer` | `natural.TfIdf` | Discovering key topic terms across all customer reviews |
| `nltk.sentiment.vader` | `sentiment` (AFINN-165) | Calculating granular sentence polarity scores and negations |
| `FastAPI` / `Flask` | `Express.js` | Serving REST API endpoints to the frontend |

Because these algorithms are compiled into Node.js packages, the backend executes the entire ML analysis in **under 40 milliseconds** without spawning a Python process, without `python3`/`pip` dependencies, and without virtual environments (`venv`/`conda`).

### 3. How Does the React (TSX/JSX) Frontend Work With It?
The React frontend ([App.jsx](file:///d:/Programming/CustomerFeedbackAI/client/src/App.jsx) and [AnalyzePage.jsx](file:///d:/Programming/CustomerFeedbackAI/client/src/components/AnalyzePage.jsx)) does **not** need to run heavy ML computations in the browser:

1. **User Action**: The user types `"Samsung S24"` into the search bar in `AnalyzePage.jsx`.
2. **REST API Request**: The React component calls the Express API:
   ```javascript
   const res = await fetch('/api/search/Samsung%20S24');
   const data = await res.json();
   ```
3. **Server Execution**: The Node.js server scrapes the live reviews and runs them through `analyzeCustomerFeedbackML(reviews, productName)` in `mlModel.js`.
4. **Structured JSON Output**: The server responds with pure structured data:
   ```json
   {
     "name": "Samsung S24",
     "reviews": [...],
     "sources": [...],
     "analysis": {
       "summary": "Our on-device NLP model evaluated 28 review(s)...",
       "sentiment": { "positive": 50, "neutral": 46, "negative": 4 },
       "aspects": [
         { "label": "Performance & Speed", "positivePercent": 100, "count": 6 },
         { "label": "Battery Life & Charging", "positivePercent": 75, "count": 4 }
       ],
       "keyPoints": ["Camera", "Battery", "Display", "Processor"],
       "pros": ["Crisp and vibrant pictures", "Super fast performance"],
       "cons": ["A bit expensive for base storage"]
     }
   }
   ```
5. **Declarative Rendering**: React takes this JSON response and displays it using standard JSX/TSX elements:
   - Gauge meters (`positivePercent + '%'`)
   - Aspect progress bars and badges
   - Verified store cards with working outbound links
   - Pros and cons lists

This client-server architecture gives the user an instantaneous, lag-free UI experience while keeping the Machine Learning engine localized entirely on the server.

---

## 6. On-Device Machine Learning & NLP Pipeline

```
Review Text ──► Sentence Tokenizer ──► Word Tokenizer
                      │
        ┌─────────────┴─────────────┐
        ▼                           ▼
[ Naive Bayes Classifier ]    [ AFINN Lexicon ]
  Predicts probability of       Scores sentiment polarity
  Positive / Neutral / Neg      (-5 to +5 per word)
        │                           │
        └─────────────┬─────────────┘
                      ▼
             [ Combined Polarity ]
                      │
        ┌─────────────┼─────────────┐
        ▼             ▼             ▼
   [ Aspect      [ TF-IDF Key   [ Pros & Cons ]
   Extraction ]    Topics ]     Top scored sentences
  Battery, Camera,  Stopwords    categorized and
  Display, etc.     filtered     ranked
```

1. **Supervised Naive Bayes Classifier**:
   - Initialized and trained in-memory when the server starts (`server/services/mlModel.js`).
   - Uses Laplace smoothing and bag-of-words tokenization to classify review sentiment.

2. **Lexicon-Based Scoring (AFINN)**:
   - Evaluates intensifiers, valence shifters, and negation patterns (e.g., "not good", "extremely fast").

3. **Aspect-Based Sentiment Analysis (ABSA)**:
   - Scans sentences for domain-specific dictionaries (e.g., *battery, charging, mah, drain, battery life* -> Battery aspect).
   - Tallies positive vs. negative sentiment specifically for each individual product feature.

4. **TF-IDF Keyword Extraction**:
   - Calculates Term Frequency-Inverse Document Frequency across all scraped reviews.
   - Highlights the most distinctive words customers use when describing the product, filtering noise and stopwords.

---

## 7. Summary Flowchart

```mermaid
flowchart TD
    A["User enters Product Name / URL"] --> B["React UI (AnalyzePage.jsx)"]
    B --> C["GET /api/search/:productName"]
    C --> D{"Cached in Memory?"}
    D -- Yes --> E["Return Cached Analysis"]
    D -- No --> F["scraperService.js: queryDuckDuckGoResults"]
    F --> G["Amazon Reviews (site:amazon.com)"]
    F --> H["Flipkart Reviews (site:flipkart.com)"]
    F --> I["Web Reviews (tech publishers & forums)"]
    G & H & I --> J["URL Sanitizer: extract ASIN & canonical links"]
    J --> K["Aggregated Review Corpus"]
    K --> L["mlModel.js (On-Device NLP)"]
    L --> M["Naive Bayes Classifier + AFINN Lexicon"]
    L --> N["Aspect-Based Sentiment Analysis (ABSA)"]
    L --> O["TF-IDF Topic & Pros/Cons Extraction"]
    M & N & O --> P["Consolidated Analysis Object"]
    P --> Q["Express Controller Cache (if count > 0)"]
    Q --> R["JSON Response to Client"]
    R --> S["Glassmorphic Dashboard (Sentiment Gauge, Aspects, Verified Links)"]
```
