# CLAUDE.md

Frontend architecture, UI inventory, design tokens, component behaviors, and API contracts for **NeuraGlance** (`client/`). Use this as the single source of truth when redesigning the frontend.

## Frontend Stack & Commands

- **Framework**: React `^18.3.1` (`react-dom@^18.3.1`) + Vite `^5.4.11` (`@vitejs/plugin-react@^4.3.4`), ES Modules (`"type": "module"`).
- **No UI library / no router / no CSS framework**: Pure JSX, React state navigation (`App.jsx`), one global stylesheet ([client/src/styles.css](client/src/styles.css)), plus extensive inline styles inside [AnalyzePage.jsx](client/src/components/AnalyzePage.jsx).
- **Commands** (from repo root):
  - `npm run dev` — Express API (`:5000`) + Vite dev server (`:5173`, proxies `/api` → `http://127.0.0.1:5000`).
  - `npm run client` — Vite dev server only (`:5173`).
  - `npm run build` — Builds production bundle to `client/dist`.

## File Map (`client/`)

- `client/index.html` — Title `NeuraGlance`; loads Font Awesome `6.4.0` CSS, Google Fonts `Andika` (`400`, `700`), and CDNFonts `Xeroda`.
- `client/vite.config.js` — Dev port `5173`, `/api` proxy to `http://127.0.0.1:5000`, `build.outDir: 'dist'`.
- `client/src/main.jsx` — Mounts `<App />` into `#root` and imports `./styles.css`.
- `client/src/App.jsx` — Root layout shell (`Header` + `<main><div className="container">...</div></main>` + `Footer`), page state (`'home' | 'analyze' | 'about' | 'contact'`), mobile drawer state, and global `.btn` click listener.
- `client/src/styles.css` — All global styles, CSS variables, typography, glassmorphic header/buttons, single-screen overrides (`#about`, `#contact`), animations, and responsive breakpoints (`992px`, `768px`).
- `client/src/components/Header.jsx` — Sticky top navbar, brand logo, glass pill nav, mobile hamburger drawer.
- `client/src/components/Footer.jsx` — Bottom bar with clickable logo, tagline, and copyright.
- `client/src/components/HomePage.jsx` — Hero title, 3 feature cards, and primary CTA.
- `client/src/components/AnalyzePage.jsx` — Product search (name/URL), health check, loading/error/empty/insufficient states, store verification cards, sentiment gauge, ABSA aspect grid, key topics, sample/all reviews, pros/cons, and separated editorial opinions.
- `client/src/components/AboutPage.jsx` — Mission & Vision card + 4-column team grid.
- `client/src/components/ContactPage.jsx` — Two-column Getform.io contact form + static contact details card.

---

## Visual Design System (`client/src/styles.css`)

### CSS Variables (`:root`)
- `--primary`: `#8861f8` (purple accent, headings, borders, active focus)
- `--primary-light`: `#9e7cf9` (hover border, subtle badges)
- `--secondary`: `#3498fe` (blue accent, external links, secondary card border)
- `--dark`: `#111` (page background)
- `--darker`: `#0a0a0a` (footer background)
- `--light-text`: `#f0f0f0` (default body text)
- `--gray-text`: `#aaa` (subtitles, muted copy, footer text)
- `--gradient`: `linear-gradient(to right, var(--primary), var(--secondary))`
- `--font-heading`: `'Xeroda', sans-serif` (`letter-spacing: 0.5px`)
- `--font-body`: `'Andika', sans-serif`

### Additional Surface & Semantic Colors (in CSS & `AnalyzePage.jsx`)
- **Card surfaces**: `#191919` (`.analyze-form`, `.feature-card`, `.team-member`, `.contact-info`), `#1b1b1b` (section wrappers), `#1c1c1c` (expanded review item), `#222` (inputs, mobile nav drawer, inner metric/review/state cards), `#242424` (source link cards, editorial cards).
- **Borders**: `#222` (header/footer dividers), `#2a2a2a`, `#333`, `#444`.
- **Semantic colors**:
  - Positive / Verified / Success: `#4CAF50` (with `rgba(76, 175, 80, 0.1–0.18)` tints)
  - Negative / Error: `#F44336` (with `rgba(244, 67, 54, 0.1–0.15)` tints)
  - Star ratings / Warning: `#FFB800` (stars), `#FFC107` (backend warning triangle), `#FF9800` (non-high aspect %)
  - Photo badge / Blue pill: `#3498FE` (`rgba(52, 152, 254, 0.18–0.2)`)
  - Purple pill: `rgba(142, 97, 248, 0.2)`

### Global Layout & Viewport Rules
- `#root` is a full-height flex column (`min-height: 100vh; display: flex; flex-direction: column`).
- `main` is vertically centered (`flex: 1; display: flex; flex-direction: column; justify-content: center; padding: 0.6rem 0`).
- `.container` is `width: 90%; max-width: 1200px; margin: 0 auto`.
- **Scrollbars are globally hidden** via `scrollbar-width: none; -ms-overflow-style: none` and `*::-webkit-scrollbar { display: none; width: 0; height: 0; }`.
- Responsive breakpoints in `styles.css`: `@media (max-width: 992px)` (collapses `.contact-grid`) and `@media (max-width: 768px)` (mobile nav drawer, stacked form rows, stacked footer, adjusted heading sizes).

---

## Navigation, Header & Footer

### Page Routing (`App.jsx`)
- Uses `useState('home')` for `currentPage` (`'home' | 'analyze' | 'about' | 'contact'`). No URL path changes (`href="#"` with `e.preventDefault()`).
- Navigating calls `setCurrentPage(page)` and `setMobileMenuOpen(false)`.

### Header & Navbar (`Header.jsx`)
- Sticky frosted top bar (`header`: `rgba(17, 17, 17, 0.95)`, `backdrop-filter: blur(8px)`, `border-bottom: 1px solid #222`, `padding: 0.55rem 1.5rem`, `z-index: 100`).
- **Brand logo** (`.logo`): `"NeuraGlance"` (`Xeroda`, `--primary`, `1.8rem`), navigates to `'home'`.
- **Desktop nav** (`nav ul`): Glassmorphic pill container (`border-radius: 50px`, `rgba(255, 255, 255, 0.05)`, `backdrop-filter: blur(16px)`, `1px solid rgba(255, 255, 255, 0.1)`).
  - 4 items (`a.nav-link`, `border-radius: 50px`, `padding: 0.45rem 1.1rem`):
    1. `Home` → `'home'`
    2. `Analyze` → `'analyze'`
    3. `About Us` → `'about'`
    4. `Contact` → `'contact'`
  - Hover: `rgba(255, 255, 255, 0.1)` + subtle white text glow.
  - Active (`.nav-link.active`): frosted white tint (`rgba(255, 255, 255, 0.12)`), `1px solid rgba(255, 255, 255, 0.18)`, inner highlight shadow.
- **Mobile drawer** (`<= 768px`): `#menuToggle.menu-toggle` (three `30px × 3px` white bars) toggles `ul.active`. Drawer is `position: fixed; top: 80px; margin: 0 5%; background: #222; border-radius: 10px`, animated via `clip-path: polygon(...)`.

### Footer (`Footer.jsx`)
- Full-width `--darker` bar (`border-top: 1px solid #222`, `padding: 0.55rem 0`).
- Flex row (`space-between`, centers as column on `<= 768px`):
  - `.footer-logo` (`"NeuraGlance"`, `role="button"`, navigates `'home'` + smooth scrolls to top).
  - Tagline: `"Turning reviews into clear, actionable insights"`.
  - Copyright: `"© 2025 NeuraGlance. All rights reserved."`.

---

## Buttons, Inputs & Interactive Elements

- **Primary glass button (`.btn.btn-purple`)**: Pill shape (`border-radius: 30px`, `padding: 0.55rem 1.4rem`, `font-size: 0.9rem`, `font-weight: 600`), translucent white/purple gradient (`backdrop-filter: blur(14px)`), purple outer ring (`box-shadow: 0 0 0 1.5px rgba(136, 97, 248, 0.55)`). Hover intensifies purple/blue gradient and glow; `:active` compresses shadow.
  - *Note*: `App.jsx` attaches a document click listener adding `.clicked` to `.btn` for 700ms, while `styles.css` sets `.btn-purple::before, .btn-purple::after { content: none; }` (no ripple animation currently renders).
- **Mode toggle buttons (`AnalyzePage.jsx`)**: `#searchByName` (`"Search by Name"`) and `#searchByURL` (`"Search by URL"`). Both use `.btn.btn-purple` with inline style overrides: active mode uses `background: var(--gradient); border: none`; inactive uses `background: var(--dark); border: 1px solid var(--primary)`.
- **Inline input + submit (`.input-with-button`)**: Flex row (`gap: 0.5rem`) combining text `<input>` (`flex: 1`) and `.btn.btn-purple` submit button (`#analyzeNameBtn`, `#analyzeURLBtn`).
- **Form inputs (`.form-group input/textarea/select`)**: `#222` background, `1px solid #333`, `border-radius: 5px`, `--primary-light` border on hover, `--primary` border + `2px` purple focus ring.
- **Expand/collapse reviews button (`AnalyzePage.jsx`)**: Inline-styled dark pill (`#222`, `1px solid #444`, `border-radius: 20px`), toggles `showAllReviews` (`"View All N Analyzed Reviews with Verification Links"` / `"Hide Additional Reviews"`).
- **Reset / retry buttons**: `"Retry Connection"`, `"Try Again"`, `"Start New Analysis"` (`.btn.btn-purple`).

---

## Pages & Component Details

### 1. Home Page (`HomePage.jsx`, `#home.page.active`)
Designed to fit in a single desktop viewport:
- **Hero** (`.hero`): Centered `<h1 className="gradient-title">Welcome to NeuraGlance</h1>`.
- **Feature Grid** (`.features`, `grid-template-columns: repeat(auto-fit, minmax(280px, 1fr))`, `gap: 1rem`):
  1. `.feature-card.purple` → `"Innovative Design"` / `"Smart Design That Just Feels Right"` / CTA `"Learn More"` → `'about'`
  2. `.feature-card.blue` → `"Powerful Analysis"` / `"Data-driven insights at your fingertips"` / CTA `"Explore Analytics"` → `'analyze'`
  3. `.feature-card.purple` → `"Expert Support"` / `"You've Got Questions, We've Got Insight"` / CTA `"Contact Us"` → `'contact'`
  - Whole card and its CTA button are clickable; hover lifts card `-4px`, applies gradient text to `h3`, and brightens `.btn-purple` glow.
- **Bottom CTA**: Centered `.btn.btn-purple.nav-btn` (`"Get Started Today"` → `'analyze'`).

### 2. Analyze Page (`AnalyzePage.jsx`, `#analyze.page.active`)
- **Top Heading**: `<h1 className="section-title">Product Review Analysis</h1>` + intro `<p>`.
- **Search Card (`.analyze-form`)**:
  - Mode toggle: `#searchByName` / `#searchByURL`.
  - `#nameSearchForm`: `#productName` input (`placeholder="Enter a product name (e.g., iPhone 15, Sony WH-1000XM5)"`) + `#analyzeNameBtn` (`"Analyze"`). Empty submit triggers `window.alert('Please enter a product name')`.
  - `#urlSearchForm`: `#productURL` input (`placeholder="Enter product URL (e.g., https://www.amazon.com/...)"`) + `#analyzeURLBtn` (`"Analyze"`). Validates via `new URL(url)` and `window.alert` on invalid input.
- **UI States** (mutually exclusive where noted):
  1. **Empty State** (`#emptyState.empty-state`): Shown when `!loading && !analysisData && !error && !backendIssue`. Large muted search icon + `"Enter product details to begin"`.
  2. **Backend Warning** (`.empty-state`): Shown if `GET /api/health` fails on mount (`backendIssue === true`) with `"Retry Connection"` button.
  3. **Loading**: Centered spinner (`fa-spinner fa-spin`) + `"Analyzing reviews for \"<term>\"..."`.
  4. **Error**: `.analyze-form` card with red `"Error"` heading, error text, and `"Try Again"` button.
  5. **Analysis Results** (`#analysisResult`):
     - **Header & Subtitle**: `"Analysis Results for \"<name>\""` + subtitle:
       - When `isInsufficientReviews` (`status === 'insufficient_reviews' || !analysis || reviews.length === 0`): `"Found X verified customer review(s) (minimum Y required for sentiment analysis)"`
       - When sufficient: `"Based on X verified customer reviews (<platform>: <count>, ...)"`
       - Appends `" · N non-English review(s) skipped"` whenever `skippedNonEnglish > 0`.
     - **NLP Sentiment Summary**: Shown only when `!isInsufficientReviews && analysis?.summary` (`#222` card with left `--primary` border).
     - **Store Links & Listing Verification Grid** (`sources[]`, `minmax(210px, 1fr)`):
       - `linkType === 'editorial'` (e.g. `"Google & Web Reviews"`): shows `"N web opinion(s) found (excluded from score)"` or `"Search Google & tech sites"`.
       - `linkType === 'search'` or `!hasVerifiedListing`: title `"Search on <platform>"`, subtitle `"Search link — no verified listing found"` (muted icon).
       - `hasVerifiedListing === true`: title `src.name`, subtitle `"N reviews analyzed"`, `"Open reviews page (blocked for scraper)"`, or `"Open reviews page"`.
     - **Insufficient Data View** (`isInsufficientReviews === true`):
       - Info card: `"We couldn't find verified customer reviews for this product"` (hides sentiment gauge, aspects, key topics, sample reviews, and pros/cons).
     - **Full Dashboard View** (`isInsufficientReviews === false`):
       - **Overall Sentiment**: Gradient bar (`positivePercent%`).
       - **Aspect-Based Sentiment (ML Analysis)**: Grid (`minmax(260px, 1fr)`) with `"On-Device Naive Bayes ABSA"` pill, `asp.label`, `asp.positivePercent% Positive`, `6px` progress bar, and italic `asp.sample` quote.
       - **Key Topics**: Up to 5 pills (`analysis.keyPoints.slice(0, 5)`).
       - **Sample Customer Reviews**:
         - `Positive Feedback` card: first review with `rating >= 4` (or `reviews[0]`); green border, rating pill (`★ X.X` or `'no rating'`), optional `Photos Attached` (`hasImages`) & `Verified Buyer` (`verifiedPurchase`) badges, platform pill, body, `Source:`, and `"Verify original review on <platform> ↗"` link.
         - `Critical Feedback` card: first review with `0 < rating <= 3`; red border, same metadata/badges.
         - **Expandable All Reviews List** (`reviews.length > 2`): toggle reveals every item in `reviews[]` with title, photo/verified badges, `★ <rating>` or `'no rating'`, body, platform, and `"Visit Source Page ↗"`.
       - **Insights & Recommendations**: Up to 3 `analysis.pros` (purple check icons) and up to 3 `analysis.cons` (red exclamation icons).
     - **Expert & Community Opinions** (`editorialOpinions[]`): Shown whenever `editorialOpinions.length > 0` (in both sufficient and insufficient states), labelled `"Excluded from customer sentiment score"`, listing title, source badge, excerpt, and `"Read on <source> ↗"`.
     - **Bottom Reset & Note**: `"Start New Analysis"` button + `"Powered by NeuraGlance © 2025"` divider inside `AnalyzePage`.

### 3. About Us Page (`AboutPage.jsx`, `#about.page.active`)
Compact single-screen layout (`#about`-scoped spacing reductions in `styles.css`):
- `<h1 className="section-title">About Us</h1>`
- `.analyze-form` card: `"Our Mission & Vision"` (2 paragraphs).
- `.team-section`: `"Meet Our Team"` + 4-column `.team-grid` (`repeat(4, 1fr)` — static 4 columns, no mobile collapse rule) displaying 4 hardcoded members (`AD` Abhirup Datta Khan, `SM` Subhodeep Mondal, `BD` Bhaskar Das, `SM` Samayeeta Maitra) with `52px` circular `--primary` initials avatars.

### 4. Contact Page (`ContactPage.jsx`, `#contact.page.active`)
Compact single-screen 2-column `.contact-grid` (`1.15fr 0.85fr`, stacks to `1fr` at `<= 992px`):
- **Left (`.analyze-form`)**: `"Send Us a Message"` form with `.form-row` (`Name` + `Email`), `Message` (`rows="3"`, `height: 60px`, non-resizable), hidden `_gotcha` honeypot, and `"Send Message"` button. Submits `FormData` via `POST https://getform.io/f/bjjmgodb`. Renders `#form-feedback.form-feedback` in `loading` (`spinner`), `success` (`pulse-success`, auto-clears after 8s), or `error` (`shake`) state.
- **Right (`.contact-info`)**: Static `"Contact Information"` card (Address, Email `contact@neuraglance.ai`, Phone, Hours).

---

## Backend API Contract (Consumed by `AnalyzePage.jsx`)

`getApiBaseUrl()` resolves `/api` when served on `localhost`/`127.0.0.1` ports `5000` or `5173`, `http://localhost:5000/api` on other local ports, and `/api` on remote hosts.

- `GET /api/health` → `{ status: 'ok' }`
- `GET /api/search/:productName` → analysis response JSON
- `POST /api/url` with `{ productUrl }` → analysis response JSON

**Response Shape**:
```json
{
  "status": "ok | insufficient_reviews",
  "minVerifiedReviews": 5,
  "skippedNonEnglish": 0,
  "name": "Product Name",
  "url": "optional canonical URL (from /api/url)",
  "platformCounts": { "Amazon": 6, "Flipkart": 5 },
  "sources": [
    {
      "platform": "Amazon | Flipkart | Web & Tech | Store",
      "name": "Display label",
      "url": "https://...",
      "icon": "fab fa-amazon | fas fa-shopping-bag | fab fa-google | fas fa-external-link-alt",
      "linkType": "reviews | search | editorial",
      "hasVerifiedListing": true,
      "listingId": "ASIN / PID / null",
      "status": "verified_listing | blocked | no verified listing found | web & community search",
      "reviewCount": 0
    }
  ],
  "reviews": [
    {
      "title": "...",
      "text": "...",
      "content": "...",
      "rating": 5,
      "reviewDate": "...",
      "reviewerName": "...",
      "helpfulVotes": "...",
      "source": "...",
      "platform": "Amazon | Flipkart",
      "url": "https://...",
      "hasImages": false,
      "verifiedPurchase": true
    }
  ],
  "editorialOpinions": [
    {
      "title": "...",
      "text": "...",
      "content": "...",
      "rating": null,
      "source": "Reddit | GSMArena | ...",
      "platform": "...",
      "url": "https://...",
      "isEditorial": true
    }
  ],
  "analysis": {
    "summary": "...",
    "sentiment": { "positive": 82, "neutral": 0, "negative": 18 },
    "keyPoints": ["Camera", "Battery"],
    "pros": ["..."],
    "cons": ["..."],
    "aspects": [
      {
        "aspect": "battery",
        "label": "Battery & Thermal",
        "mentions": 4,
        "positivePercent": 75,
        "negativePercent": 25,
        "neutralPercent": 0,
        "sample": "..."
      }
    ],
    "totalAnalyzed": 11
  }
}
```
*(When `status === "insufficient_reviews"`, `analysis` is `null`.)*

---

## Redesign Guardrails & Known UI Quirks

- **Preserve truthfulness rules in the UI**:
  - Never invent or default a missing rating (`rating === null` must render `"no rating"`, never a default star count).
  - When `status === "insufficient_reviews"` or `!analysis`, hide sentiment scores, aspect breakdowns, pros/cons, and key topics and show a clear insufficient-reviews message.
  - Keep `sources` cards with `linkType === "search"` (`hasVerifiedListing === false`) labelled as search links (`"Search on ..."` / `"no verified listing found"`), not `"Open reviews page"`.
  - Keep `editorialOpinions` visually separated from customer reviews and explicitly marked as excluded from customer sentiment scores.
  - Surface `skippedNonEnglish` when `> 0`.
- **Known UI/CSS quirks to fix or account for during a redesign**:
  - `AnalyzePage.jsx` uses mostly inline styles (harder to theme) and uses `window.alert()` for form validation errors.
  - `AnalyzePage.jsx` renders `"Powered by NeuraGlance © 2025"` at the bottom, duplicating `Footer.jsx`.
  - `.team-grid` in `AboutPage.jsx` is locked to `repeat(4, 1fr)` with no responsive mobile rule.
  - Global scrollbar suppression (`*::-webkit-scrollbar { display: none }`) hides scrollbars even on long `AnalyzePage` result views.
  - `App.jsx` toggles `.clicked` on `.btn` clicks even though no CSS animation consumes `.clicked`.
  - `ContactPage.jsx` has a hardcoded Getform endpoint (`https://getform.io/f/bjjmgodb`) and `style={{ display: 'none !important' }}` on the honeypot input (`!important` in React inline style objects is ignored by React).
