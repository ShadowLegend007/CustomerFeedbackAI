# NeuraGlance

NeuraGlance is a high-performance customer feedback intelligence platform. It scrapes real customer reviews across e-commerce platforms (Amazon, Flipkart, Google, and Web Search) and analyzes them using an **on-device Machine Learning (ML) & NLP engine**—completely local, private, and requiring zero external API keys or cloud subscriptions.

---

## Highlights

- **100% On-Device ML & NLP**: No Google Gemini or OpenAI API keys needed. All sentiment classification, aspect mining, and topic modeling run locally in milliseconds.
- **Aspect-Based Sentiment Analysis (ABSA)**: Evaluates customer sentiment across 6 core product aspects:
  - *Performance & Speed*
  - *Battery & Thermal*
  - *Camera & Display*
  - *Build & Design*
  - *Value for Money*
  - *Delivery & Support*
- **Real-Time Web Scraping**: Fast, multi-source review retrieval across Amazon, Flipkart, and public web reviews with resource-blocking Puppeteer and resilient direct requests.
- **Zero Mock / Demo Data**: Analyzes strictly genuine customer reviews. If no reviews exist for an obscure query, it reports transparently without generating fictitious feedback.
- **Modern Glassmorphic UI**:
  - Frosted glassmorphism navigation pills and buttons.
  - Single-screen responsive viewports for Home, Contact, and Team sections.
  - Universal scrollbar suppression for a seamless desktop app feel.

---

## Machine Learning Architecture

The intelligence layer (`server/services/mlModel.js`) runs locally without cloud dependencies:

1. **Supervised Naive Bayes Classifier**: Trained on customer feedback corpus to classify review polarity (`positive`, `negative`, `neutral`) using word token probability distributions.
2. **Lexicon Polarity Scoring**: Incorporates AFINN lexicon comparative metrics to score review sentiment intensity.
3. **Aspect-Based Sentiment Analysis (ABSA)**: Classifies sentences into product feature dimensions and computes positive, negative, and neutral percentages per aspect.
4. **TfIdf Feature Extraction**: Mines top recurring product terms and customer discussion points while filtering domain stopwords.
5. **Polar Sentence Extractor**: Identifies standout strengths (pros) and customer pain points (cons) using posterior probability thresholds.

---

## Full-Stack Architecture

### 1. Express Backend (`server/`)
- `server/server.js`: Server entry point, static client serving, and lifecycle management.
- `server/routes/apiRoutes.js`: API router coordinating `/api/*` endpoints.
- `server/controllers/`:
  - `searchController.js`: Product search by name with multi-platform scraping and ML analysis (`/api/search/:productName`).
  - `urlController.js`: Direct e-commerce product URL review analysis (`/api/url`).
  - `healthController.js`: Server status and connectivity check (`/api/health`).
- `server/services/`:
  - `mlModel.js`: Supervised Naive Bayes classifier, ABSA aspect extractor, and TF-IDF topic modeler.
  - `aiService.js`: Interface adapter for the on-device ML engine.
  - `scraperService.js`: High-speed scrapers for Amazon, Flipkart, and web review sources with asset blocking and modern DOM selectors.
- `server/utils/`:
  - `browser.js`: Puppeteer browser lifecycle management.
  - `cache.js`: In-memory review cache with TTL expiration.
  - `urlHelper.js`: URL normalization and non-blocking auto-scroller.

### 2. React Frontend (`client/`)
- `src/components/Header.jsx`: Glassmorphic header with active page indicators and mobile drawer.
- `src/components/HomePage.jsx`: Single-screen hero with gradient typography and feature overview.
- `src/components/AnalyzePage.jsx`: Search by Name & URL, Aspect-Based Sentiment dashboard, pros/cons, and live feedback.
- `src/components/AboutPage.jsx`: Single-screen Mission & Vision statement with a 4-column Team grid.
- `src/components/ContactPage.jsx`: Single-screen contact form integrated with getform.io and live status feedback.
- `src/components/Footer.jsx`: Compact branding footer.
- `src/styles.css`: Complete styling with Xeroda & Andika typography, glassmorphism, and responsive single-screen viewport rules.

---

## Getting Started

### Prerequisites
- **Node.js**: v18.0.0 or higher
- **NPM**: v9.0.0 or higher
- **Chrome / Chromium**: Automatically managed by Puppeteer for scraping

> **No API Keys Required!** The NLP and ML models run 100% locally on your machine.

### Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/yourusername/CustomerFeedbackAI.git
   cd CustomerFeedbackAI
   ```

2. Install backend & frontend dependencies:
   ```bash
   npm install
   npm install --prefix client
   ```

3. Optional `.env` configuration (default port is `5000`):
   ```env
   PORT=5000
   ```

---

## Running NeuraGlance

### Development Mode (Concurrent React + Node)
Runs both the Express backend and the Vite dev server with hot-reloading:
```bash
npm run dev
```
- **Web App**: `http://localhost:5173` (proxies `/api` to port 5000)
- **API Server**: `http://localhost:5000`

### Production Mode
Builds the client bundle and serves everything through Express:
```bash
npm run build
npm start
```
Access the application at `http://localhost:5000`.

---

## Product Analysis Workflow

1. **Search**: Enter any product name (e.g., `"Samsung S24"`, `"Sony WH-1000XM5"`) or paste a direct Amazon / Flipkart URL.
2. **Scraping**: Parallel scraping extracts genuine customer ratings and review texts.
3. **ML Inference**:
   - The Naive Bayes classifier determines review polarity.
   - The ABSA engine groups comments into Battery, Performance, Display, Value, Build, and Delivery.
   - TF-IDF highlights key topics and polar sentences are extracted into Pros and Cons.
4. **Insights Dashboard**: Displays overall sentiment percentage, aspect breakdown cards, recurring keywords, and verified user feedback.

---

## Contact Form Setup (Optional)

The contact page uses [Getform.io](https://getform.io) for zero-backend email delivery:
1. Create a form endpoint on [getform.io](https://getform.io).
2. Open `client/src/components/ContactPage.jsx` and replace the form action URL with your endpoint:
   ```javascript
   const response = await fetch('https://getform.io/f/your-form-id', { ... });
   ```

---

## License

This project is licensed under the MIT License.
