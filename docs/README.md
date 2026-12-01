# NeuraGlance

NeuraGlance is a consumer-review intelligence platform that harvests genuine customer feedback from **Amazon** and **Flipkart** and evaluates it using a local **NLP & Machine Learning** pipeline—without external AI API keys or mock fallback data.

---

## Highlights

- **Local NLP & ML Pipeline**: Uses an in-memory Naive Bayes classifier (`natural`), AFINN lexicon scoring (`sentiment`), Brill POS noun-phrase tagging for dynamic Aspect-Based Sentiment Analysis (ABSA), and TF-IDF term extraction directly inside the Node.js backend.
- **Provenance & Evidence Gate**: Screens out search snippets, manufacturer/editorial pages, promotional specs, duplicate reviews, and non-English entries (`languagedetect`), and suppresses analytics unless at least 5 verified customer reviews are collected.
- **Direct & Search Scraping**: Extracts reviews by product query or direct Amazon/Flipkart product URLs via HTTP/Cheerio with Puppeteer fallback.
- **Editorial Dossier UI**: React + Vite interface with interactive aspect sorting, expandable verbatim quote drawers, source provenance verification links, and local JSON dossier export.
- **Render Keep-Alive Support**: Uses `node-cron` (`*/14 * * * *`) to ping `/api/health` when `RENDER_EXTERNAL_URL` or `KEEP_ALIVE_URL` is configured.

---

## Project Structure

- `client/` — React + Vite frontend (`App.jsx`, `Header.jsx`, `HomePage.jsx`, `AnalyzePage.jsx`, `AboutPage.jsx`, `ContactPage.jsx`, `Footer.jsx`)
- `server/` — Express API, scrapers (`scraperService.js`), local NLP/ML (`mlModel.js`, `aiService.js`), and utilities (`browser.js`, `cache.js`, `keepAlive.js`, `urlHelper.js`)
- `docs/` — Technical documentation ([Architecture & Codebase Explanation](docs/explanation.md))
- `LICENSE.md` — Project licensing terms

---

## Getting Started

### Prerequisites
- **Node.js**: v20.0.0 or higher
- **npm**: v9.0.0 or higher
- **Chrome / Chromium**: Managed via Puppeteer (or configured via `PUPPETEER_EXECUTABLE_PATH`)

### Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/ShadowLegend007/CustomerFeedbackAI.git
   cd CustomerFeedbackAI
   ```

2. Install backend & frontend dependencies:
   ```bash
   npm install
   npm install --prefix client
   ```

3. Optional `.env` configuration:
   ```env
   PORT=5000
   KEEP_ALIVE_URL=https://your-service.onrender.com
   ```

---

## Running NeuraGlance

### Development Mode (Concurrent React + Node)
Runs both the Express backend and Vite dev server with hot reloading:
```bash
npm run dev
```
- **Web App**: `http://localhost:5173` (proxies `/api` to port `5000`)
- **API Server**: `http://localhost:5000`

### Production Mode
Builds the client bundle and serves everything through Express:
```bash
npm run build
npm start
```
Access the application at `http://localhost:5000`.

---

## Documentation

For detailed architecture, scraping filters, and NLP pipeline documentation, see [docs/explanation.md](docs/explanation.md).

---

## License

This project is licensed under the **NeuroGlance Proprietary Free-Use License**. See [LICENSE.md](LICENSE.md) for full terms.

**Copyright © 2026 Subhodeep Mondal. All Rights Reserved.**
