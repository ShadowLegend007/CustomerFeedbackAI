// server/services/scraperService.js
const axios = require('axios');
const cheerio = require('cheerio');
const LanguageDetect = require('languagedetect');
const { getBrowser, fetchPageWithBrowser } = require('../utils/browser');
const { normalizeUrl } = require('../utils/urlHelper');

const languageDetector = new LanguageDetect();

const USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:125.0) Gecko/20100101 Firefox/125.0',
];

const DISALLOWED_REVIEW_DOMAINS = [
  'wikipedia.org',
  'apple.com',
  'samsung.com',
  'sony.com',
  'sony.co.in',
  'mi.com',
  'xiaomi.com',
  'oneplus.com',
  'oneplus.in',
  'realme.com',
  'vivo.com',
  'oppo.com',
  'motorola.in',
  'nothing.tech',
  'store.google.com',
  'bing.com',
  'duckduckgo.com',
];

function isScraperDebugEnabled() {
  const val = String(process.env.SCRAPER_DEBUG || '').toLowerCase();
  return val === 'true' || val === '1';
}

function getVisibleBodyText($) {
  return $('body').clone().find('script, style, noscript').remove().end().text().replace(/\s+/g, ' ').trim();
}

function isVerifiedBadgeText(text = '') {
  const t = String(text || '').trim();
  if (!t || t.length > 60) return false;
  return /^(?:Verified Purchase|Certified Buyer)(?:,|\b)/i.test(t);
}

function countFlipkartStructuralCards($) {
  return $('div, span, p').filter((_, e) => {
    const ch = $(e).children().length;
    if (ch !== 0) return false;
    return isVerifiedBadgeText($(e).text());
  }).length;
}

function isJsShell(html = '', finalUrl = '', $pre = null, preVisibleText = null) {
  if (!html) return true;
  const $ = $pre || cheerio.load(html);
  const visibleText = preVisibleText !== null ? preVisibleText : getVisibleBodyText($);
  const lowerVisible = visibleText.toLowerCase();
  if (lowerVisible.includes('something went wrong! please try again later') || (lowerVisible.includes('e002') && lowerVisible.includes('retry'))) {
    return true;
  }
  if (visibleText.length < 250 && ($('#root').length > 0 || $('#container').length > 0 || $('#app').length > 0)) {
    return true;
  }

  const lowerUrl = String(finalUrl || '').toLowerCase();
  // Amazon & Flipkart product / review pages often return SSR shells or hidden review DOM to plain Axios
  if (lowerUrl.includes('amazon.') && (lowerUrl.includes('/dp/') || lowerUrl.includes('/product-reviews/'))) {
    const amzContainers = $('[data-hook="review"], [id^="customer_review-"]').length;
    if (amzContainers === 0) {
      return true;
    }
  }
  if (lowerUrl.includes('amazon.') && lowerUrl.includes('/s?')) {
    if ($('[data-component-type="s-search-result"], div.s-result-item[data-asin]').length === 0) {
      return true;
    }
  }
  // Flipkart SSR HTML renders navbar + footer (>300 chars) with empty main body until JS hydrates
  if (lowerUrl.includes('flipkart.com') && (lowerUrl.includes('/product-reviews/') || lowerUrl.includes('/p/'))) {
    const fkLegacy = $('div.EPC-Eu, div._16PBlr, div._2wzgFH, div._27M-vq, div.col.EPCmJX, div.cPHDOP div.RcXBOT').length;
    const fkStructural = fkLegacy === 0 ? countFlipkartStructuralCards($) : 0;
    if (fkLegacy === 0 && fkStructural === 0) {
      return true;
    }
  }
  if (lowerUrl.includes('flipkart.com') && lowerUrl.includes('/search?')) {
    if ($('a[href*="/p/"]').length === 0) {
      return true;
    }
  }
  return false;
}

function detectPageType(html = '', finalUrl = '', $pre = null, preVisibleLower = null) {
  const lowerUrl = String(finalUrl || '').toLowerCase();
  if (!html) return 'other';

  const $ = $pre || cheerio.load(html);
  const visibleLower = preVisibleLower !== null ? preVisibleLower : getVisibleBodyText($).toLowerCase();

  // Blocked / Sign-in / Captcha URLs and visible DOM challenges
  const pageTitleLower = $('title').text().toLowerCase();
  if (
    lowerUrl.includes('/ap/signin') ||
    lowerUrl.includes('/ax/claim') ||
    lowerUrl.includes('validatecaptcha') ||
    lowerUrl.includes('/login') ||
    lowerUrl.includes('accounts.google.com') ||
    visibleLower.includes('enter the characters you see below') ||
    visibleLower.includes('type the characters you see in this image') ||
    visibleLower.includes('click the button below to continue shopping') ||
    visibleLower.includes("sorry, we just need to make sure you're not a robot") ||
    visibleLower.includes('sorry! something went wrong') ||
    visibleLower.includes('to discuss automated access to amazon') ||
    visibleLower.includes('select all squares containing a duck') ||
    visibleLower.includes('something went wrong! please try again later') ||
    (visibleLower.includes('e002') && visibleLower.includes('retry')) ||
    visibleLower.includes('access denied') ||
    visibleLower.includes('attention required!') ||
    (visibleLower.includes('just a moment') && visibleLower.includes('cloudflare')) ||
    (visibleLower.includes('captcha') && visibleLower.includes('verify')) ||
    visibleLower.includes('verify you are human') ||
    pageTitleLower.includes('503') ||
    pageTitleLower.includes('sorry! something went wrong') ||
    $('form[action*="validateCaptcha"], #captchacharacters, input[name*="captcha"]').length > 0
  ) {
    return 'blocked';
  }

  const amzContainers = lowerUrl.includes('flipkart.') ? 0 : $('[data-hook="review"], [id^="customer_review-"]').length;
  const fkContainers = lowerUrl.includes('amazon.')
    ? 0
    : (() => {
        const legacy = $('div.EPC-Eu, div._16PBlr, div._2wzgFH, div._27M-vq, div.col.EPCmJX, div.cPHDOP div.RcXBOT').length;
        return legacy > 0 || !lowerUrl.includes('flipkart.') ? legacy : countFlipkartStructuralCards($);
      })();

  const isSearchUrl =
    lowerUrl.includes('/s?') ||
    lowerUrl.includes('/search?') ||
    lowerUrl.includes('/search/') ||
    lowerUrl.includes('duckduckgo.com') ||
    lowerUrl.includes('bing.com/search');

  if (isSearchUrl || $('[data-component-type="s-search-result"], .result, .b_algo').length > 0) {
    return 'search';
  }

  if (lowerUrl.includes('/product-reviews/') && (amzContainers > 0 || fkContainers > 0)) {
    return 'reviews';
  }

  if (
    lowerUrl.includes('/dp/') ||
    lowerUrl.includes('/gp/product/') ||
    lowerUrl.includes('/p/') ||
    $('#productTitle').length > 0 ||
    $('span.VU-ZEz').length > 0
  ) {
    return 'product';
  }

  if (amzContainers > 0 || fkContainers > 0) {
    return 'reviews';
  }

  return 'other';
}

function detectDiagnosticPageType(html = '', finalUrl = '', $pre = null) {
  return detectPageType(html, finalUrl, $pre);
}

function countDiagnosticReviewContainers(html = '', url = '') {
  if (!html) return 0;
  const $ = cheerio.load(html);
  const lower = String(url || '').toLowerCase();
  if (lower.includes('amazon')) {
    return $('[data-hook="review"], [id^="customer_review-"]').length;
  }
  if (lower.includes('flipkart')) {
    return (
      $('div.EPC-Eu, div._16PBlr, div._2wzgFH, div._27M-vq, div.col.EPCmJX, div.cPHDOP div.RcXBOT').length +
      countFlipkartStructuralCards($)
    );
  }
  return 0;
}

function logFetchDebug(payload) {
  if (!isScraperDebugEnabled()) return;
  console.log('[SCRAPER_DEBUG]', JSON.stringify(payload));
}

function getRandomUserAgent() {
  return USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
}

// -------------------------------------------------------------
// Product Name Simplifier (Prevents 0 results from long spec titles)
// -------------------------------------------------------------
function getSearchKeywords(name = '') {
  if (!name) return '';
  const clean = name.replace(/[^\w\s-]/g, ' ').replace(/\s+/g, ' ').trim();
  const words = clean.split(' ').filter(Boolean);
  if (words.length <= 6) return clean;
  // Return up to the first 6 core terms (Brand + Model Name + Category)
  return words.slice(0, 6).join(' ');
}

// -------------------------------------------------------------
// URL Decoding for Search Redirects (DuckDuckGo //uddg= & Bing /ck/a?u=a1...)
// -------------------------------------------------------------
function decodeDdgUrl(rawUrl = '') {
  if (!rawUrl) return '';
  let url = rawUrl.trim();
  if (url.startsWith('//')) {
    url = 'https:' + url;
  }

  // DuckDuckGo redirect: uddg=
  if (url.includes('uddg=')) {
    const match = url.match(/uddg=([^&]+)/);
    if (match && match[1]) {
      try {
        url = decodeURIComponent(match[1]);
      } catch {}
    }
  }

  // Bing click redirect: https://www.bing.com/ck/a?...&u=a1<base64url>
  if (/bing\.com\/ck\/a/i.test(url)) {
    try {
      const parsed = new URL(url);
      const u = parsed.searchParams.get('u');
      if (u && u.startsWith('a1')) {
        const b64 = u.slice(2).replace(/-/g, '+').replace(/_/g, '/');
        const decoded = Buffer.from(b64, 'base64').toString('utf8');
        if (decoded.startsWith('http://') || decoded.startsWith('https://')) {
          url = decoded;
        }
      }
    } catch {}
  }

  return url;
}

// -------------------------------------------------------------
// Source-Type Gate: Reject Domains/Pages That Cannot Host Customer Reviews
// -------------------------------------------------------------
function isDisallowedReviewSourceUrl(rawUrl = '') {
  if (!rawUrl) return false;
  const decoded = decodeDdgUrl(rawUrl);
  try {
    const parsed = new URL(decoded);
    const host = parsed.hostname.toLowerCase();
    const pathAndQuery = (parsed.pathname + parsed.search).toLowerCase();

    if (DISALLOWED_REVIEW_DOMAINS.some((d) => host === d || host.endsWith('.' + d))) {
      return true;
    }

    // Store search, category, and brand directory pages
    if (host.includes('amazon.')) {
      if (pathAndQuery.startsWith('/s?') || pathAndQuery.startsWith('/b?') || pathAndQuery.includes('/b/') || pathAndQuery.includes('/ap/') || pathAndQuery.includes('/ax/')) {
        return true;
      }
    }
    if (host.includes('flipkart.com')) {
      if (pathAndQuery.startsWith('/search') || pathAndQuery.includes('/pr?') || pathAndQuery.includes('~brand/')) {
        return true;
      }
    }
    if (host.includes('google.') && (pathAndQuery.startsWith('/search') || pathAndQuery.startsWith('/url'))) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function hasValidProvenance(review) {
  if (!review || !review.provenance || typeof review.provenance !== 'object') return false;
  const { platform, listingId, pageUrl, pageType, containerSelector } = review.provenance;
  if (!platform || !listingId || !pageUrl || !containerSelector) return false;
  if (pageType !== 'reviews' && pageType !== 'product') return false;
  if (isDisallowedReviewSourceUrl(pageUrl)) return false;
  return true;
}

function normalizeReviewText(text = '') {
  return String(text || '')
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function dedupeReviews(reviews = []) {
  const byNorm = new Map();
  const unique = [];
  for (const r of reviews) {
    const norm = normalizeReviewText(r.text || r.content || '');
    if (!norm) continue;
    const imgs = Array.isArray(r.images) ? r.images.filter(Boolean) : [];
    const existing = byNorm.get(norm);
    if (existing) {
      if (imgs.length > 0 && (!existing.images || existing.images.length === 0)) {
        existing.images = imgs;
        existing.hasImages = true;
      }
      continue;
    }
    const entry = {
      ...r,
      images: imgs,
      hasImages: Boolean(r.hasImages || imgs.length > 0),
    };
    byNorm.set(norm, entry);
    unique.push(entry);
  }
  return unique;
}

// -------------------------------------------------------------
// -------------------------------------------------------------
// Text Sanitization & Review Cleaning
// -------------------------------------------------------------
function cleanReviewText(rawText = '') {
  if (!rawText) return '';
  let clean = String(rawText)
    // Remove HTML tags
    .replace(/<[^>]*>/g, ' ')
    // Remove common e-commerce review noise and badges
    .replace(/\b(?:READ MORE|Read more|Verified Purchase|Certified Buyer|Report abuse|Helpful|One person found this helpful|\d+ people found this helpful)\b/gi, '')
    // Remove Amazon/Flipkart date & location stamps (e.g., "Reviewed in India on 12 October 2024")
    .replace(/Reviewed in (?:India|the United States|the United Kingdom) on [0-9]{1,2} [A-Za-z]+ [0-9]{4}/gi, '')
    // Remove pattern ": Amazon.in: Electronics" or similar trailing category tags
    .replace(/\s*:\s*Amazon\.[a-z.]+\s*:\s*[A-Za-z\s]+/gi, '')
    // Decode HTML entities
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    // Normalize spaces
    .replace(/\s+/g, ' ')
    .trim();
  return clean;
}

// -------------------------------------------------------------
// Strict Review Verification: Blacklists + Positive-Evidence Gate (>= 2 signals)
// -------------------------------------------------------------
function countPositiveReviewSignals(title = '', text = '', meta = {}) {
  const rawCombined = `${title} ${text}`;
  const signals = [];

  if (
    (typeof meta.rating === 'number' && Number.isFinite(meta.rating) && meta.rating >= 1 && meta.rating <= 5) ||
    /\b\d(?:\.\d)?\s*(?:out of 5|\/5)\s*stars?\b/i.test(rawCombined)
  ) {
    signals.push('rating');
  }

  if (
    Boolean(meta.reviewDate && String(meta.reviewDate).trim().length >= 4) ||
    /\b(?:reviewed in [a-z\s]+ on \d{1,2}\s+[a-z]+\s+\d{4}|on \d{1,2}\s+[a-z]{3,9}\s+\d{4})\b/i.test(rawCombined)
  ) {
    signals.push('date');
  }

  if (Boolean(meta.reviewerName && String(meta.reviewerName).trim().length >= 2)) {
    signals.push('reviewer');
  }

  if (
    Boolean(meta.verifiedPurchase) ||
    /\b(?:verified purchase|certified buyer)\b/i.test(rawCombined)
  ) {
    signals.push('verified_marker');
  }

  if (
    /\b(?:i bought|i purchased|i've been using|i have been using|i am using|i'm using|i used|i use it|my experience|after \d+ (?:days|weeks|months|years)|using this for|works great for me|regret buying|worth the money|in my opinion|would recommend|would not recommend|i loved|i hated|i faced|my unit|my phone|my laptop|my headphones?|my headset|my earbuds|my keyboard|my mouse|my car|my vehicle|typing feel|sound quality|noise cancelling|noise cancellation|battery life|comfort|comfortable|mileage|driving|i got this|for me it)\b/i.test(rawCombined)
  ) {
    signals.push('first_person_experience');
  }

  if (
    Boolean(meta.helpfulVotes) ||
    /\b(?:\d+|one)\s+people?\s+found\s+this\s+helpful\b/i.test(rawCombined)
  ) {
    signals.push('helpful_votes');
  }

  return signals;
}

function isValidCustomerReview(title = '', text = '', url = '', meta = {}) {
  const rawText = String(text || '').trim();
  if (!rawText || rawText.length < 25 || rawText.length > 5000) return false;

  const wordCount = rawText.split(/\s+/).filter(Boolean).length;
  if (wordCount < 5) return false;

  // Reject search-engine snippet metadata & disallowed domains
  if (/^\d+\s+(?:seconds?|minutes?|hours?|days?|weeks?|months?|years?)\s+ago\s*·/i.test(rawText)) {
    return false;
  }
  if (meta.fromSearchSnippet === true) return false;
  if (url && isDisallowedReviewSourceUrl(url)) return false;
  if (meta.requireProvenance && !hasValidProvenance({ provenance: meta.provenance })) return false;

  const combined = `${title} ${rawText}`.toLowerCase().trim();

  // 1. Blacklist Site Meta Descriptions (exact boilerplate prefixes & sentences)
  if (combined.startsWith('read latest reviews of')) return false;
  if (combined.startsWith('find helpful customer reviews')) return false;
  if (combined.includes('read honest and unbiased product reviews from our users')) return false;
  if (combined.includes('find genuine customer reviews and ratings')) return false;
  if (combined.includes('unbiased product reviews from our users')) return false;
  if (combined.includes('customer reviews and review ratings for') && (combined.includes('at amazon') || combined.includes('on amazon'))) return false;
  if (combined.includes('read latest reviews of') && combined.includes('on flipkart')) return false;
  if (combined.startsWith('ratings & reviews of') && combined.includes('on flipkart')) return false;

  // 2. Blacklist Amazon AI "Customers say" & Aggregate Summary Section
  if (combined.includes('ai generated from the text of customer reviews')) return false;
  if (combined.includes('generated from the text of customer reviews')) return false;
  if (combined.startsWith('customers say') || combined.startsWith('customers find the')) return false;
  if (combined.includes('opinions are divided on') && combined.includes('receives mixed feedback')) return false;
  if (combined.includes('select to learn more') && (combined.includes('generated from the text') || combined.includes('quality ('))) return false;
  if (combined.includes('customers appreciate') && combined.includes('mixed feedback')) return false;

  // 3. Blacklist EMI, Financing, and Bank Disclosures (Amazon/Flipkart catalog offers)
  const emiAndBankPhrases = [
    'emi options',
    'no cost emi',
    'credit/debit cards',
    'interest to be charged',
    'upfront discount on payment',
    'upfront discount',
    'payments page based on',
    'total order amount',
    'down payment',
    'bank discount',
    'bank offers',
    'emi available',
    'interest to be charged by the bank',
  ];
  for (const phrase of emiAndBankPhrases) {
    if (combined.includes(phrase)) return false;
  }

  // 4. Blacklist Category Catalog, Shopping Directory & Retailer Marketing Blurbs
  const catalogAndMarketingPhrases = [
    'online shopping for',
    'from a great selection at',
    'electronics store',
    'all categories',
    'free delivery on eligible',
    'eligible purchases: cell phones',
    'free shipping on millions of items',
    'find deals and compare prices',
    'find deals and compare',
    'only genuine products',
    '30 day replacement',
    'cash on delivery',
    '4nm process for peak performance',
    'pc-level productivity experience',
    'is it enough to make it the best',
    'read on to find out',
    'read our full review to find out',
    'here is our full comparison',
    'shop now',
    'shop smarter',
    'shop online',
    'compare amazon',
    'find here comparison of',
    'compare now and shop smarter',
    'stop browsing online stores',
    'full specifications at',
    'on the basis of screen size',
    'price, specs, reviews',
    'price, specs and reviews',
    'features and specifications include',
    'get price history',
    'price drop alert',
    'lowest price in',
    'welcome to r/',
    'cookies and privacy',
    'spend less. smile more',
    'skip to main content',
    'online at best price with offers in india',
    'did you check ebay',
    'oneclearwinner',
    'one clear winner',
    '.com - stop browsing',
    'compare now',
    'comparison of',
    'comparison between',
    'amazon.in: electronics',
    'amazon.com: electronics',
  ];

  for (const phrase of catalogAndMarketingPhrases) {
    if (combined.includes(phrase)) {
      return false;
    }
  }

  // 5. Must not start with retail shopping action verbs or meta actions
  if (/^(shop|buy|order|purchase|compare|find deals|browse|discover top products|read latest reviews|find helpful customer reviews)\b/i.test(rawText)) {
    return false;
  }

  // 6. Reject pure Hardware Specification lines (e.g. "8GB RAM | 128GB ROM | 11.2-inch | 8000 mAh")
  const specPatterns = [
    /\b\d+\s*gb\s*ram\b/i,
    /\b\d+\s*gb\s*rom\b/i,
    /\b\d+\s*gb\s*(?:storage|internal)\b/i,
    /\b\d+(?:\.\d+)?\s*(?:inch|-inch|cm)\b/i,
    /\b(?:lcd|oled|amoled|ips)\s*\d+(?:\.\d+)?k?\b/i,
    /\b\d{3,5}\s*mah\b/i,
    /\b\d+\s*hz\b/i,
    /\bwi-fi\s*\d*\b/i,
  ];
  const specMatches = specPatterns.filter((pattern) => pattern.test(combined)).length;
  if (specMatches >= 2 && (combined.includes('|') || combined.includes(' · ') || specMatches >= 3)) {
    const hasConversationalOpinion = /(?:i bought|i have been using|using this for|my experience|after \d+ (?:days|weeks|months)|worth the|waste of|disappointed|happy with|lags|smooth|issues?|in my opinion)/i.test(combined);
    if (!hasConversationalOpinion) {
      return false;
    }
  }

  // 7. Reject SEO domain tags in snippet
  if (/\b(?:[a-z0-9-]+\.(?:com|org|net|in|co))\s*-\s*/i.test(rawText)) {
    return false;
  }

  // 8. Positive-Evidence Gate: require at least 2 concrete customer-review signals
  const signals = countPositiveReviewSignals(title, rawText, meta);
  return signals.length >= 2;
}

// -------------------------------------------------------------
// Image / Verified Buyer Detection (Authentic Customer Photo Evidence)
// -------------------------------------------------------------
function detectReviewImages(title = '', text = '', rawItem = {}) {
  const combined = (title + ' ' + text).toLowerCase();
  const hasImageText = /(?:reviews with images|customer image|customer photo|with photos|pictures? attached|images? attached|photos? attached|see all photos|shared (?:a )?photo|attached photo|attached image)/i.test(combined);
  const hasImageUrl = Boolean(rawItem.imageUrl || rawItem.image || (rawItem.images && rawItem.images.length > 0));
  return hasImageText || hasImageUrl;
}

// -------------------------------------------------------------
// Canonical URL Helpers (Prevents Amazon "Sorry! Something went wrong!" & Broken Links)
// -------------------------------------------------------------
function canonicalizeAmazonUrl(rawUrl, productName = '') {
  const decoded = decodeDdgUrl(rawUrl);

  if (!decoded || !decoded.includes('amazon.')) {
    return `https://www.amazon.in/s?k=${encodeURIComponent(productName || 'product')}`;
  }

  const asinMatch = decoded.match(
    /(?:\/dp\/|\/gp\/product\/|\/product-reviews\/|\/clp\/|\/d\/)([A-Z0-9]{10})/i
  );
  if (asinMatch && asinMatch[1]) {
    const asin = asinMatch[1].toUpperCase();
    const domain = decoded.includes('amazon.in') ? 'amazon.in' : 'amazon.com';
    return `https://www.${domain}/dp/${asin}`;
  }

  try {
    const parsed = new URL(decoded);
    const domain = parsed.hostname.includes('amazon.in') ? 'amazon.in' : 'amazon.com';
    const k = parsed.searchParams.get('k') || productName;
    return `https://www.${domain}/s?k=${encodeURIComponent(k)}`;
  } catch {
    return `https://www.amazon.in/s?k=${encodeURIComponent(productName || 'product')}`;
  }
}

function canonicalizeFlipkartUrl(rawUrl, productName = '') {
  const decoded = decodeDdgUrl(rawUrl);

  if (!decoded || !decoded.includes('flipkart.com')) {
    return `https://www.flipkart.com/search?q=${encodeURIComponent(productName || 'product')}`;
  }

  try {
    const parsed = new URL(decoded);
    if (parsed.pathname === '/search' || parsed.pathname === '/search/') {
      return `https://www.flipkart.com/search?q=${encodeURIComponent(productName || 'product')}`;
    }
    const pid = parsed.searchParams.get('pid');
    return pid
      ? `https://www.flipkart.com${parsed.pathname}?pid=${pid}`
      : `https://www.flipkart.com${parsed.pathname}`;
  } catch {
    return `https://www.flipkart.com/search?q=${encodeURIComponent(productName || 'product')}`;
  }
}

function extractAmazonAsin(rawUrl = '') {
  const match = String(rawUrl || '').match(
    /(?:\/dp\/|\/gp\/product\/|\/product-reviews\/|\/clp\/|\/d\/)([A-Z0-9]{10})/i
  );
  return match && match[1] ? match[1].toUpperCase() : null;
}

function extractFlipkartPid(rawUrl = '') {
  try {
    const parsed = new URL(decodeDdgUrl(rawUrl));
    const pid = parsed.searchParams.get('pid');
    if (pid) return pid;
    const itmMatch = parsed.pathname.match(/\/p\/(itm[a-z0-9]+)/i);
    return itmMatch && itmMatch[1] ? itmMatch[1] : null;
  } catch {
    return null;
  }
}

const ENGLISH_COMMON_WORDS = new Set([
  'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had',
  'do', 'does', 'did', 'will', 'would', 'can', 'could', 'should', 'i', 'my', 'me',
  'we', 'our', 'you', 'your', 'it', 'its', 'this', 'that', 'these', 'those', 'and',
  'or', 'but', 'if', 'for', 'with', 'on', 'in', 'at', 'to', 'from', 'of', 'by',
  'not', 'no', 'very', 'good', 'great', 'best', 'bad', 'poor', 'nice', 'awesome',
  'excellent', 'amazing', 'worst', 'love', 'like', 'works', 'work', 'lasts', 'all',
  'day', 'phone', 'battery', 'camera', 'display', 'screen', 'quality', 'price', 'worth',
  'value', 'money', 'fast', 'slow', 'using', 'used', 'bought', 'buy', 'after', 'only',
]);

const HINGLISH_MARKERS = new Set([
  'hai', 'hain', 'nahi', 'nhi', 'bahut', 'bohot', 'accha', 'achha', 'badiya', 'badhiya',
  'lekin', 'paisa', 'vasool', 'kaisa', 'kaisi', 'mera', 'meri', 'mere', 'mujhe', 'bhai',
  'chalta', 'chalti', 'bekaar', 'bakwas', 'mast', 'thoda', 'thodi', 'yaar', 'kyu', 'kyuki',
  'laga', 'liya', 'diya', 'hua', 'raha', 'rahi', 'gaya', 'karna', 'mat', 'lena', 'behtar',
  'sahi', 'bilkul', 'ekdum', 'kaafi', 'zyada', 'jyada', 'kam', 'karo', 'rha', 'rhe',
]);

const NON_ENGLISH_LATIN_MARKERS = new Set([
  'el', 'la', 'los', 'las', 'que', 'para', 'pero', 'muy', 'bueno', 'buena', 'móvil',
  'movil', 'reacondicionado', 'reembolso', 'cumplió', 'expectativas', 'gracias', 'producto',
  'très', 'avec', 'pour', 'mais', 'pas', 'nicht', 'sehr', 'das', 'und', 'ist', 'mit',
]);

function isEnglishReview(text = '') {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return false;

  // Reject non-Latin scripts (Devanagari, Cyrillic, Arabic, CJK, etc.)
  const allLetters = clean.match(/\p{L}/gu) || [];
  if (allLetters.length === 0) return false;
  const latinLetters = clean.match(/[A-Za-zÀ-ÖØ-öø-ÿ]/g) || [];
  const latinShare = latinLetters.length / allLetters.length;
  if (latinShare < 0.75) return false;

  // Reject heavily accented Latin scripts (e.g. Spanish/French/Portuguese)
  const asciiLetters = clean.match(/[A-Za-z]/g) || [];
  if (asciiLetters.length / allLetters.length < 0.75) return false;

  const words = clean.toLowerCase().match(/[a-zÀ-ÖØ-öø-ÿ]+/gi) || [];
  if (words.length === 0) return false;

  let hinglishHits = 0;
  let foreignHits = 0;
  let englishHits = 0;
  for (const w of words) {
    if (HINGLISH_MARKERS.has(w)) hinglishHits++;
    if (NON_ENGLISH_LATIN_MARKERS.has(w)) foreignHits++;
    if (ENGLISH_COMMON_WORDS.has(w)) englishHits++;
  }

  if (hinglishHits >= 2 || foreignHits >= 2) return false;

  // Short-text fallback (< 40 chars or < 7 words): Latin share + English word hit rate
  if (clean.length < 40 || words.length < 7) {
    if (hinglishHits >= 1 || foreignHits >= 1) return false;
    return englishHits / words.length >= 0.2 && englishHits >= 1;
  }

  const detected = languageDetector.detect(clean, 3);
  if (Array.isArray(detected) && detected.length > 0) {
    const topLang = String(detected[0][0] || '').toLowerCase();
    if (topLang === 'english') return true;
    // Allow close English tie only when strong English stopword presence exists
    const englishEntry = detected.find(([lang]) => String(lang).toLowerCase() === 'english');
    if (
      englishEntry &&
      detected[0][1] - englishEntry[1] <= 0.025 &&
      englishHits / words.length >= 0.35
    ) {
      return true;
    }
    return false;
  }

  return englishHits / words.length >= 0.25;
}

function filterVerifiedCustomerReviewsWithStats(reviews = []) {
  let skippedNonEnglish = 0;
  const englishCandidates = [];

  for (const r of reviews || []) {
    if (!hasValidProvenance(r)) continue;
    const rawText = r.text || r.content || '';
    if (
      !isValidCustomerReview(r.title, rawText, r.provenance.pageUrl, {
        ...r,
        requireProvenance: true,
      })
    ) {
      continue;
    }

    const cleaned = cleanReviewText(rawText);
    if (!cleaned || cleaned.length < 25) continue;

    // Enforce English-only BEFORE dedupe and BEFORE MIN_VERIFIED_REVIEWS counting
    if (!isEnglishReview(cleaned)) {
      skippedNonEnglish++;
      continue;
    }

    englishCandidates.push({
      ...r,
      text: cleaned,
      content: cleaned,
    });
  }

  return {
    reviews: dedupeReviews(englishCandidates),
    skippedNonEnglish,
  };
}

function filterVerifiedCustomerReviews(reviews = []) {
  return filterVerifiedCustomerReviewsWithStats(reviews).reviews;
}

// -------------------------------------------------------------
// Direct DOM Parser: Amazon Product Page & Reviews Page
// -------------------------------------------------------------
function parseAmazonReviewsFromHtml(html, productUrl, meta = {}) {
  if (!html) return [];
  const pageUrl = meta.finalUrl || productUrl;
  const pageType = meta.pageType || detectPageType(html, pageUrl);
  if (pageType !== 'reviews' && pageType !== 'product') return [];

  const listingId = meta.listingId || extractAmazonAsin(pageUrl) || extractAmazonAsin(productUrl);
  if (!listingId) return [];

  const $ = cheerio.load(html);
  const reviews = [];
  const containerSelector = '[data-hook="review"], [id^="customer_review-"]';

  $(containerSelector).each((_, el) => {
    if (reviews.length >= 15) return;
    // Exclude Amazon "Top reviews from other countries" section
    if (
      $(el).closest(
        '#internationalTopReviews, #internationalTopReviewsList, #cm-cr-global-reviews-list, [data-hook="cr-global-reviews"], [data-hook="global-reviews-widget"]'
      ).length > 0
    ) {
      return;
    }
    let title = $(el).find('[data-hook="review-title"] span, [data-hook="reviewTitle"]').first().text().trim() ||
                $(el).find('[data-hook="review-title"], .review-title').first().text().trim();
    title = title.replace(/^\d(?:\.\d)?\s*out of \d\s*stars\s*/i, '').trim();

    const rawText = $(el).find('[data-hook="reviewRichContentContainer"]').first().text().trim() ||
                    $(el).find('[data-hook="review-body"] span, [data-hook="review-body"]').first().text().trim() ||
                    $(el).find('[data-hook="reviewText"]').first().text().trim().replace(/^Brief content visible[\s\S]*?brief content\.\s*/i, '') ||
                    $(el).find('.review-text').first().text().trim();
    const text = cleanReviewText(rawText);

    const ratingStr = $(el).find('[data-hook="review-star-rating"] span, [data-hook="cmps-review-star-rating"] span, .review-rating span, i.a-icon-star span').first().text().trim();
    const ratingMatch = ratingStr.match(/(\d(?:\.\d)?)/);
    const parsedRating = ratingMatch ? parseFloat(ratingMatch[1]) : null;
    const rating = Number.isFinite(parsedRating) && parsedRating >= 1 && parsedRating <= 5 ? parsedRating : null;

    const reviewDate = $(el).find('[data-hook="review-date"]').first().text().trim() || null;
    const reviewerName = $(el).find('.a-profile-name').first().text().trim() || null;
    const helpfulVotes = $(el).find('[data-hook="helpful-vote-statement"]').first().text().trim() || null;
    const images = extractReviewImages($, $(el), AMAZON_REVIEW_IMAGE_SELECTORS);
    const hasImages =
      images.length > 0 ||
      $(el).find('img.review-image-tile, .review-image-tile-section img, [data-hook="review-image-tile"], img.cr-lightbox-image-thumbnail').length > 0;
    const isVerified = $(el).find('[data-hook="avp-badge"]').length > 0 || $(el).text().includes('Verified Purchase');

    const provenance = {
      platform: 'Amazon',
      listingId,
      pageUrl,
      pageType,
      containerSelector,
    };

    if (
      text &&
      text.length >= 25 &&
      isValidCustomerReview(title, rawText, pageUrl, {
        rating,
        reviewDate,
        reviewerName,
        verifiedPurchase: Boolean(isVerified),
        helpfulVotes,
        provenance,
        requireProvenance: true,
      })
    ) {
      reviews.push({
        title: title || 'Amazon Customer Review',
        text,
        content: text,
        rating,
        reviewDate,
        reviewerName,
        helpfulVotes,
        source: hasImages ? 'Amazon India (with Photos)' : isVerified ? 'Amazon India Verified Purchase' : 'Amazon India',
        platform: 'Amazon',
        url: productUrl,
        images,
        hasImages,
        verifiedPurchase: Boolean(isVerified),
        isGenuine: true,
        provenance,
      });
    }
  });

  return reviews;
}

// -------------------------------------------------------------
// Direct DOM Parser: Flipkart Product Page & Reviews Page
// -------------------------------------------------------------
function parseFlipkartReviewsFromHtml(html, productUrl, meta = {}) {
  if (!html) return [];
  const pageUrl = meta.finalUrl || productUrl;
  const pageType = meta.pageType || detectPageType(html, pageUrl);
  if (pageType !== 'reviews' && pageType !== 'product') return [];

  const listingId = meta.listingId || extractFlipkartPid(pageUrl) || extractFlipkartPid(productUrl);
  if (!listingId) return [];

  const $ = cheerio.load(html);
  const reviews = [];
  const containerSelector = 'div.EPC-Eu, div._16PBlr, div._2wzgFH, div._27M-vq, div.col.EPCmJX, div.cPHDOP div.RcXBOT';

  $(containerSelector).each((_, el) => {
    if (reviews.length >= 15) return;
    const title = $(el).find('p._2-N8zT, div._2-N8zT, p.z9E0IG').text().trim();
    const rawText = $(el).find('div.t-ZTKy div, div.t-ZTKy, div._6K-7Co, div.ZmyHeo div, div.ZmyHeo').text().trim();
    const text = cleanReviewText(rawText);

    const ratingStr = $(el).find('div._3LWZlK, div._1BLPMq, div.XQDdHH').first().text().trim();
    const parsedRating = parseFloat(ratingStr);
    const rating = Number.isFinite(parsedRating) && parsedRating >= 1 && parsedRating <= 5 ? parsedRating : null;

    const containerText = $(el).text();
    const isCertified = containerText.includes('Certified Buyer');
    const reviewerName = $(el).find('p._2sc7ZR, p._2V5EHH').first().text().trim() || null;
    const dateElText = $(el).find('p._2sc7ZR').eq(1).text().trim() || '';
    const dateMatch = dateElText || (containerText.match(/\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec),?\s+\d{4}\b|\b\d+\s+(?:days?|months?|years?)\s+ago\b/i) || [null])[0];
    const images = (() => {
      const own = extractReviewImages($, $(el), FLIPKART_REVIEW_IMAGE_SELECTORS);
      if (own.length > 0) return own;
      const $parent = $(el).parent();
      if ($parent.length && $parent.find(containerSelector).length <= 1) {
        return extractReviewImages($, $parent, FLIPKART_REVIEW_IMAGE_SELECTORS);
      }
      return own;
    })();
    const hasImages = images.length > 0;

    const provenance = {
      platform: 'Flipkart',
      listingId,
      pageUrl,
      pageType,
      containerSelector,
    };

    if (
      text &&
      text.length >= 25 &&
      isValidCustomerReview(title, rawText, pageUrl, {
        rating,
        reviewDate: dateMatch,
        reviewerName,
        verifiedPurchase: Boolean(isCertified),
        provenance,
        requireProvenance: true,
      })
    ) {
      reviews.push({
        title: title || 'Flipkart Customer Review',
        text,
        content: text,
        rating,
        reviewDate: dateMatch,
        reviewerName,
        source: hasImages ? 'Flipkart (with Photos)' : isCertified ? 'Flipkart Certified Buyer' : 'Flipkart',
        platform: 'Flipkart',
        url: productUrl,
        images,
        hasImages,
        verifiedPurchase: Boolean(isCertified),
        isGenuine: true,
        provenance,
      });
    }
  });

  // Structural React-Native-Web fallback (Flipkart rotating class names):
  // Anchor on leaf nodes saying "Verified Purchase" or "Certified Buyer" and walk up to the card root.
  if (reviews.length === 0) {
    const seenCards = new Set();
    const structuralSelector = 'structural:verified-purchase-card';

    $('*')
      .filter((_, e) => {
        if ($(e).children().length !== 0) return false;
        return isVerifiedBadgeText($(e).text());
      })
      .each((_, leaf) => {
        if (reviews.length >= 15) return;
        let card = $(leaf).parent();
        for (let depth = 0; depth < 7; depth++) {
          if (!card.length) break;
          const hasRatingNode = card
            .find('div[dir="auto"], div._3LWZlK, div.XQDdHH, div, span')
            .toArray()
            .some((d) => $(d).children().length <= 1 && /^[1-5](?:\.\d)?$/.test($(d).text().trim()));
          if (hasRatingNode && card.children().length >= 3) {
            break;
          }
          card = card.parent();
        }
        const cardNode = card.get(0);
        if (!cardNode || seenCards.has(cardNode)) return;
        seenCards.add(cardNode);

        const tokens = [];
        const hasDirAuto = card.find('div[dir="auto"]').length >= 3;
        const tokenNodes = hasDirAuto
          ? card.find('div[dir="auto"]')
          : card.find('div, p, span');
        tokenNodes.each((__, d) => {
          if (!hasDirAuto && $(d).children().length > 0) return;
          const t = $(d).text().replace(/\s+/g, ' ').trim();
          if (t) tokens.push(t);
        });
        if (tokens.length < 4) return;

        let rating = null;
        let title = '';
        let reviewDate = null;
        let reviewerName = null;
        let helpfulVotes = null;

        for (let i = 0; i < tokens.length; i++) {
          const tok = tokens[i];
          if (rating === null && /^[1-5](?:\.\d)?$/.test(tok)) {
            rating = parseFloat(tok);
            if (tokens[i + 1] === '•' && tokens[i + 2] && !tokens[i + 2].startsWith('Review for:')) {
              title = tokens[i + 2];
            }
          } else if (/^·\s*(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|\d+\s+(?:days?|months?|years?)\s+ago)/i.test(tok)) {
            reviewDate = tok.replace(/^·\s*/, '').trim();
          } else if (/^,\s*[A-Za-z]/.test(tok) && i > 0 && !reviewerName) {
            reviewerName = tokens[i - 1];
          } else if (/^Helpful for\b/i.test(tok)) {
            const nextNum = tokens[i + 1] && /^\d+$/.test(tokens[i + 1]) ? tokens[i + 1] : '';
            helpfulVotes = `${tok}${nextNum}`.trim();
          }
        }

        // Body is the longest content token that isn't metadata
        const metaSet = new Set([title, reviewDate ? `· ${reviewDate}` : '', reviewerName, 'Verified Purchase', 'Certified Buyer', '•'].filter(Boolean));
        const bodyCandidates = tokens.filter((t) => {
          if (metaSet.has(t)) return false;
          if (/^[1-5](?:\.\d)?$/.test(t)) return false;
          if (t.startsWith('Review for:')) return false;
          if (/^,\s*[A-Za-z]/.test(t)) return false;
          if (/^Helpful for/i.test(t) || /^\d+$/.test(t)) return false;
          if (/^·\s*/.test(t)) return false;
          return t.length >= 20;
        });

        const rawText = bodyCandidates.sort((a, b) => b.length - a.length)[0] || '';
        const text = cleanReviewText(rawText);
        const images = (() => {
          const own = extractReviewImages($, card, FLIPKART_REVIEW_IMAGE_SELECTORS);
          if (own.length > 0) return own;
          const $parent = card.parent();
          const badgeCount = $parent
            .find('*')
            .filter((_, e) => $(e).children().length === 0 && isVerifiedBadgeText($(e).text())).length;
          if ($parent.length && badgeCount <= 1) {
            return extractReviewImages($, $parent, FLIPKART_REVIEW_IMAGE_SELECTORS);
          }
          return own;
        })();
        const hasImages = images.length > 0;
        const provenance = {
          platform: 'Flipkart',
          listingId,
          pageUrl,
          pageType,
          containerSelector: structuralSelector,
        };

        if (
          text &&
          text.length >= 25 &&
          isValidCustomerReview(title, rawText, pageUrl, {
            rating,
            reviewDate,
            reviewerName,
            verifiedPurchase: true,
            helpfulVotes,
            provenance,
            requireProvenance: true,
          })
        ) {
          reviews.push({
            title: title || 'Flipkart Customer Review',
            text,
            content: text,
            rating,
            reviewDate,
            reviewerName,
            helpfulVotes,
            source: hasImages ? 'Flipkart (with Photos)' : 'Flipkart Verified Purchase',
            platform: 'Flipkart',
            url: productUrl,
            images,
            hasImages,
            verifiedPurchase: true,
            isGenuine: true,
            provenance,
          });
        }
      });
  }

  return reviews;
}

// -------------------------------------------------------------
// Fast Resilient Multi-Engine Search (DDG HTML + DDG Lite + Bing + Puppeteer)
// -------------------------------------------------------------
function isLoginWallUrl(url = '') {
  return /\/(?:ap\/signin|ap\/cvf|account\/login|login(?:\?|$|\/))/i.test(String(url || ''));
}

async function queryDuckDuckGoResults(query, timeout = 4500) {
  const reqTimeout = Math.min(timeout, 4500);
  const headers = {
    'User-Agent': getRandomUserAgent(),
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'en-IN,en-US;q=0.9,en;q=0.8',
  };

  const fetchDdgHtml = async () => {
    const ddgUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
    const response = await axios.get(ddgUrl, { headers, timeout: reqTimeout });
    const finalUrl = response.request?.res?.responseUrl || ddgUrl;
    if (!response.data) throw new Error('Empty DDG HTML response');
    const $ = cheerio.load(response.data);
    const items = [];
    $('.result').each((_, el) => {
      const titleEl = $(el).find('.result__title a');
      const snippetEl = $(el).find('.result__snippet');
      const title = titleEl.text().trim();
      const href = titleEl.attr('href');
      const snippet = snippetEl.text().trim();
      if (title && href) {
        items.push({ title, href, snippet: snippet || '' });
      }
    });
    if (isScraperDebugEnabled()) {
      logFetchDebug({
        stage: 'search:ddg-html',
        requestedUrl: ddgUrl,
        finalUrl,
        detectedPageType: detectDiagnosticPageType(response.data, finalUrl, $),
        reviewContainerCount: items.length,
        first200Chars: (items[0]?.snippet || $('body').text().replace(/\s+/g, ' ').trim()).slice(0, 200),
      });
    }
    if (items.length === 0) throw new Error('No DDG HTML results');
    return items;
  };

  const fetchDdgLite = async () => {
    const liteUrl = `https://lite.duckduckgo.com/lite/?q=${encodeURIComponent(query)}`;
    const response = await axios.get(liteUrl, { headers, timeout: reqTimeout });
    const finalUrl = response.request?.res?.responseUrl || liteUrl;
    if (!response.data) throw new Error('Empty DDG Lite response');
    const $ = cheerio.load(response.data);
    const items = [];
    $('a.result-link').each((_, el) => {
      const title = $(el).text().trim();
      const href = $(el).attr('href');
      const snippet = $(el).closest('tr').next().find('.result-snippet').text().trim();
      if (title && href) {
        items.push({ title, href, snippet: snippet || '' });
      }
    });
    if (isScraperDebugEnabled()) {
      logFetchDebug({
        stage: 'search:ddg-lite',
        requestedUrl: liteUrl,
        finalUrl,
        detectedPageType: detectDiagnosticPageType(response.data, finalUrl, $),
        reviewContainerCount: items.length,
        first200Chars: (items[0]?.snippet || $('body').text().replace(/\s+/g, ' ').trim()).slice(0, 200),
      });
    }
    if (items.length === 0) throw new Error('No DDG Lite results');
    return items;
  };

  const fetchBingSearch = async () => {
    const bingUrl = `https://www.bing.com/search?q=${encodeURIComponent(query)}&setlang=en-in`;
    const response = await axios.get(bingUrl, { headers, timeout: reqTimeout });
    const finalUrl = response.request?.res?.responseUrl || bingUrl;
    if (!response.data) throw new Error('Empty Bing response');
    const $ = cheerio.load(response.data);
    const items = [];
    $('.b_algo').each((_, el) => {
      const titleEl = $(el).find('h2 a');
      const snippetEl = $(el).find('.b_caption p, p');
      const title = titleEl.text().trim();
      const href = titleEl.attr('href');
      const snippet = snippetEl.first().text().trim();
      if (title && href) {
        items.push({ title, href, snippet: snippet || '' });
      }
    });
    if (isScraperDebugEnabled()) {
      logFetchDebug({
        stage: 'search:bing',
        requestedUrl: bingUrl,
        finalUrl,
        detectedPageType: detectDiagnosticPageType(response.data, finalUrl, $),
        reviewContainerCount: items.length,
        first200Chars: (items[0]?.snippet || $('body').text().replace(/\s+/g, ' ').trim()).slice(0, 200),
      });
    }
    if (items.length === 0) throw new Error('No Bing results');
    return items;
  };

  try {
    return await Promise.any([fetchDdgHtml(), fetchDdgLite(), fetchBingSearch()]);
  } catch {
    // All fast HTTP search engines returned empty/failed
  }

  // Puppeteer fallback only if browser is already warm
  const browser = getBrowser();
  if (!browser) {
    logFetchDebug({ stage: 'search:puppeteer', requestedUrl: query, finalUrl: null, detectedPageType: 'unavailable', reviewContainerCount: 0, first200Chars: 'getBrowser() returned null' });
    return [];
  }

  let page = null;
  try {
    page = await browser.newPage();
    await page.setUserAgent(getRandomUserAgent());
    await page.setViewport({ width: 1280, height: 720 });
    await page.setDefaultNavigationTimeout(reqTimeout);

    const ddgUrl = `https://duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
    await page.goto(ddgUrl, { waitUntil: 'domcontentloaded', timeout: reqTimeout });

    const results = await page.evaluate(() => {
      const items = [];
      document.querySelectorAll('.result').forEach((el) => {
        const titleEl = el.querySelector('.result__title a');
        const snippetEl = el.querySelector('.result__snippet');
        if (titleEl && snippetEl) {
          items.push({
            title: titleEl.innerText.trim(),
            href: titleEl.href,
            snippet: snippetEl.innerText.trim(),
          });
        }
      });
      return items;
    });

    await page.close();
    page = null;
    return results;
  } catch (err) {
    if (page) {
      try {
        await page.close();
      } catch {}
    }
    return [];
  }
}

// -------------------------------------------------------------
// Fast HTML fetcher (Supports ScraperAPI + Direct Stealthed Axios)
// -------------------------------------------------------------
async function fetchHtml(targetUrl, options = {}) {
  const normalizedUrl = normalizeUrl(targetUrl);
  if (!normalizedUrl) {
    throw new Error(`Invalid URL: ${targetUrl}`);
  }

  const timeout = options.timeout || 12000;
  const scraperApiKey = process.env.ENABLE_SCRAPER_API === 'true' ? process.env.SCRAPER_API_KEY : null;

  // 1. Optional opt-in ScraperAPI proxy (only when ENABLE_SCRAPER_API=true)
  const isEcommerce = /amazon\.|flipkart\./i.test(normalizedUrl);
  if (scraperApiKey && isEcommerce) {
    try {
      const scraperUrl = `https://api.scraperapi.com?api_key=${scraperApiKey}&url=${encodeURIComponent(normalizedUrl)}&country_code=in&keep_headers=true`;
      const response = await axios.get(scraperUrl, {
        timeout: 15000,
        headers: {
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        },
      });
      if (
        response.data &&
        typeof response.data === 'string' &&
        response.data.length > 500 &&
        detectPageType(response.data, normalizedUrl) !== 'blocked'
      ) {
        const $ = cheerio.load(response.data);
        logFetchDebug({
          stage: 'fetchHtml:scraperapi',
          requestedUrl: normalizedUrl,
          finalUrl: normalizedUrl,
          detectedPageType: detectDiagnosticPageType(response.data, normalizedUrl),
          reviewContainerCount: countDiagnosticReviewContainers(response.data, normalizedUrl),
          first200Chars: $('body').text().replace(/\s+/g, ' ').trim().slice(0, 200),
        });
        return { html: response.data, source: 'scraperapi', finalUrl: normalizedUrl };
      }
    } catch (scraperErr) {
      console.warn(`ScraperAPI attempt note for ${normalizedUrl}: ${scraperErr.message}`);
    }
  }

  // 2. Direct HTTP request with realistic browser headers, lazy Puppeteer fallback on blocked / JS shell / error
  try {
    const response = await axios.get(normalizedUrl, {
      headers: {
        'User-Agent': getRandomUserAgent(),
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-IN,en-US;q=0.9,en;q=0.8',
        'Cache-Control': 'no-cache',
        'Pragma': 'no-cache',
        'Sec-Ch-Ua': '"Chromium";v="124", "Google Chrome";v="124", "Not-A.Brand";v="99"',
        'Sec-Ch-Ua-Mobile': '?0',
        'Sec-Ch-Ua-Platform': '"Windows"',
        'Sec-Fetch-Dest': 'document',
        'Sec-Fetch-Mode': 'navigate',
        'Sec-Fetch-Site': 'none',
        'Sec-Fetch-User': '?1',
        'Upgrade-Insecure-Requests': '1',
        ...options.headers,
      },
      timeout,
      maxRedirects: 5,
    });
    const finalUrl = response.request?.res?.responseUrl || normalizedUrl;
    const htmlStr = typeof response.data === 'string' ? response.data : '';
    const $ = htmlStr ? cheerio.load(htmlStr) : null;
    const visibleText = $ ? getVisibleBodyText($) : '';
    const directType = detectPageType(htmlStr, finalUrl, $, visibleText.toLowerCase());
    if (isScraperDebugEnabled()) {
      logFetchDebug({
        stage: 'fetchHtml:direct',
        requestedUrl: normalizedUrl,
        finalUrl,
        detectedPageType: directType,
        reviewContainerCount: countDiagnosticReviewContainers(htmlStr, finalUrl),
        first200Chars: visibleText.slice(0, 200),
      });
    }

    // Only launch Puppeteer lazily when Axios returned blocked or a JS shell (skip auth login redirects)
    const needsBrowser =
      options.allowBrowser !== false &&
      !isLoginWallUrl(finalUrl) &&
      (directType === 'blocked' || isJsShell(htmlStr, finalUrl, $, visibleText));

    if (needsBrowser) {
      try {
        const bResult = await fetchPageWithBrowser(normalizedUrl, options);
        if (isScraperDebugEnabled()) {
          const $b = cheerio.load(bResult.html || '');
          const bType = detectPageType(bResult.html, bResult.finalUrl, $b);
          logFetchDebug({
            stage: 'fetchHtml:puppeteer',
            requestedUrl: normalizedUrl,
            finalUrl: bResult.finalUrl,
            detectedPageType: bType,
            reviewContainerCount: countDiagnosticReviewContainers(bResult.html, bResult.finalUrl),
            first200Chars: getVisibleBodyText($b).slice(0, 200),
          });
        }
        return bResult;
      } catch (pErr) {
        console.error(`[SCRAPER_ERROR] Lazy Puppeteer fallback failed for ${normalizedUrl}:`, pErr.message);
      }
    }

    return { html: response.data, htmlPages: [response.data], source: 'direct', finalUrl };
  } catch (directErr) {
    if (isScraperDebugEnabled()) {
      logFetchDebug({
        stage: 'fetchHtml:direct_error',
        requestedUrl: normalizedUrl,
        finalUrl: directErr.request?.res?.responseUrl || null,
        detectedPageType: 'error',
        reviewContainerCount: 0,
        first200Chars: directErr.message.slice(0, 200),
      });
    }
    if (options.allowBrowser !== false) {
      try {
        const bResult = await fetchPageWithBrowser(normalizedUrl, options);
        if (isScraperDebugEnabled()) {
          const $b = cheerio.load(bResult.html || '');
          logFetchDebug({
            stage: 'fetchHtml:puppeteer',
            requestedUrl: normalizedUrl,
            finalUrl: bResult.finalUrl,
            detectedPageType: detectPageType(bResult.html, bResult.finalUrl, $b),
            reviewContainerCount: countDiagnosticReviewContainers(bResult.html, bResult.finalUrl),
            first200Chars: getVisibleBodyText($b).slice(0, 200),
          });
        }
        return bResult;
      } catch (pErr) {
        console.error(`[SCRAPER_ERROR] Lazy Puppeteer fallback failed for ${normalizedUrl}:`, pErr.message);
      }
    }
    throw directErr;
  }
}

function extractNodeTextWithSpaces($, el) {
  if (!el || !el.length) return '';
  const parts = [];
  const walk = (node) => {
    if (!node) return;
    if (node.type === 'text') {
      const t = (node.data || '').replace(/\s+/g, ' ').trim();
      if (t) parts.push(t);
      return;
    }
    if (node.children && node.children.length) {
      node.children.forEach(walk);
    }
  };
  el.each((_, root) => walk(root));
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

function cleanListingTitle(rawTitle = '') {
  if (!rawTitle) return '';
  let title = String(rawTitle)
    .replace(/\s+/g, ' ')
    .trim();

  // Strip glued or standalone UI labels
  title = title
    .replace(/^(?:amazon\.(?:in|com)\s*:\s*)?customer reviews\s*:\s*/i, '')
    .replace(/(?:currently unavailable|add to compare|flipkart assured|f-assured|bestseller)\s*/gi, ' ')
    .replace(/^(?:compare|sponsored|ad|assured)\b[\s:|-]*/gi, ' ')
    .replace(/\b(?:sponsored|assured|compare)\b$/gi, ' ')
    // Strip trailing store suffixes & review-page suffixes
    .replace(/\s*(?:\||:|-)\s*(?:Amazon\.(?:in|com)|Flipkart(?:\.com)?).*$/i, '')
    .replace(/\s+Reviews(?:\s*:.*)?$/i, '')
    // Strip rating/review counts like "4.5 ★ (1,234)" or "4.5 1,234 Ratings & 120 Reviews"
    .replace(/\b\d(?:\.\d)?\s*★(?:\s*\([\d,]+\))?/g, ' ')
    .replace(/\b\d(?:\.\d)?\s*out of \d\s*stars\b/gi, ' ')
    .replace(/[\d,]+\s+Ratings?\s*&\s*[\d,]+\s+Reviews?/gi, ' ')
    .replace(/\(\s*[\d,]+\s*\)\s*$/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Remove stray unmatched trailing/leading brackets or punctuation
  title = title.replace(/^[\s\-|:,;()\[\]]+|[\s\-|:,;]+$/g, '').trim();
  const openParens = (title.match(/\(/g) || []).length;
  const closeParens = (title.match(/\)/g) || []).length;
  if (closeParens > openParens) {
    title = title.replace(/\)+$/g, '').trim();
  } else if (openParens > closeParens) {
    title = title.replace(/\(+$/g, '').trim();
  }

  return title.replace(/\s+/g, ' ').trim();
}

function extractJsonLdProduct($) {
  let found = null;
  $('script[type="application/ld+json"]').each((_, el) => {
    if (found) return;
    try {
      const parsed = JSON.parse($(el).text());
      const items = Array.isArray(parsed)
        ? parsed
        : parsed && Array.isArray(parsed['@graph'])
        ? parsed['@graph']
        : [parsed];
      for (const item of items) {
        if (item && item['@type'] === 'Product') {
          found = item;
          break;
        }
      }
    } catch {}
  });
  return found;
}

function normalizeProductImageUrl(rawUrl = '') {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed || /^data:/i.test(trimmed)) return null;
  const candidate = trimmed.startsWith('//') ? `https:${trimmed}` : trimmed;
  if (!/^https?:\/\//i.test(candidate)) return null;
  if (/(?:transparent-pixel|pixel\.gif|grey-pixel|sprite|favicon|amazon[-_]?logo|flipkart[-_]?logo|\.svg(?:\?|$))/i.test(candidate)) {
    return null;
  }
  return candidate.replace(/^http:\/\/((?:rukminim|m\.media-amazon|images-na\.ssl-images-amazon|images-eu\.ssl-images-amazon))/i, 'https://$1');
}

const AMAZON_REVIEW_IMAGE_SELECTORS = [
  '.review-image-tile-section img',
  '[data-hook="review-image-tile-section"] img',
  'img.review-image-tile',
  '[data-hook="review-image-tile"] img',
  '[data-hook="review-image-tile"]',
  'img.cr-lightbox-image-thumbnail',
];

const FLIPKART_REVIEW_IMAGE_SELECTORS = [
  'div._3n8fn2 img',
  'div.Be4x5X img',
  'img._3dqZ7d',
  'img.q6WwK-',
  'div._2n_j2S img',
  'img[src*="/blobio/"]',
  '[style*="url("]',
  'img',
];

const AMAZON_GALLERY_SELECTORS = [
  '#cm_cr-dp-image-gallery img',
  '[data-hook="cm_cr-media_gallery"] img',
  '.cr-media-carousel img',
  ...AMAZON_REVIEW_IMAGE_SELECTORS,
];

const FLIPKART_GALLERY_SELECTORS = [
  'img[src*="/blobio/"]',
  '[style*="/blobio/"]',
  'div._3n8fn2 [style*="url("]',
  'div._3n8fn2 img',
  'div.Be4x5X [style*="url("]',
  'div.Be4x5X img',
  'img._3dqZ7d',
  'img.q6WwK-',
];

const REVIEW_NON_PHOTO_URL_RE =
  /(?:\/avatar|default\._CR|\/www\/\d+\/\d+\/|\/badges?\/|\/icons?\/|star[-_]?rating|verified[-_]?badge|certified[-_]?buyer|thumbs?[-_]?up|\.gif(?:\?|$))/i;

function extractBgUrl(style = '') {
  const cleanedStyle = String(style || '').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  const match = cleanedStyle.match(/background(?:-image)?\s*:[^;]*url\(\s*['"]?([^'")]+)['"]?\s*\)/i);
  return match?.[1] || null;
}

function extractFirstSrcsetUrl(srcset = '') {
  const first = String(srcset || '').split(',')[0] || '';
  return first.trim().split(/\s+/)[0] || null;
}

function extractReviewImages($, $container, selectors = ['img'], maxImages = 4) {
  if (!$container || !$container.length) return [];
  const selector = Array.isArray(selectors) ? selectors.join(', ') : selectors;
  if (!selector) return [];

  const urls = [];
  const seen = new Set();

  const normalizeCandidate = (rawUrl) => {
    const clean = normalizeProductImageUrl(rawUrl);
    if (!clean || REVIEW_NON_PHOTO_URL_RE.test(clean)) return null;
    return clean;
  };

  $container.find(selector).each((_, node) => {
    if (urls.length >= maxImages) return false;
    const $node = $(node);
    // Skip reviewer profile avatars and verified-buyer badge nodes
    if ($node.closest('.a-profile-avatar, [data-hook="avp-badge"]').length > 0) return;

    const w = parseInt($node.attr('width') || '', 10);
    const h = parseInt($node.attr('height') || '', 10);
    if ((Number.isFinite(w) && w > 0 && w < 32) || (Number.isFinite(h) && h > 0 && h < 32)) return;

    const picked = [
      $node.attr('data-old-hires'),
      $node.attr('data-src'),
      $node.attr('data-lazy-src'),
      $node.attr('data-original'),
      $node.attr('data-image-src'),
      $node.attr('src'),
      extractFirstSrcsetUrl($node.attr('srcset')),
      extractBgUrl($node.attr('style')),
    ]
      .map(normalizeCandidate)
      .find(Boolean);

    if (picked && !seen.has(picked)) {
      seen.add(picked);
      urls.push(picked);
    }
  });

  return urls;
}

function extractCustomerGalleryImages(html, platform = 'Store', sourceUrl = '') {
  if (!html) return [];
  const $ = cheerio.load(html);
  const selectors =
    platform === 'Flipkart'
      ? FLIPKART_GALLERY_SELECTORS
      : platform === 'Amazon'
      ? AMAZON_GALLERY_SELECTORS
      : [];
  if (selectors.length === 0) return [];
  return extractReviewImages($, $('body'), selectors, 16).map((url) => ({
    url,
    platform,
    sourceUrl: sourceUrl || null,
  }));
}

function extractListingImage($, fallbackImage = null) {
  const jsonLd = extractJsonLdProduct($);
  const jsonLdImg = Array.isArray(jsonLd?.image) ? jsonLd.image[0] : jsonLd?.image?.url || jsonLd?.image;
  const dynamicImgAttr = $('#landingImage').attr('data-a-dynamic-image');
  let dynamicFirst = null;
  if (dynamicImgAttr) {
    try {
      dynamicFirst = Object.keys(JSON.parse(dynamicImgAttr))[0] || null;
    } catch {}
  }

  const candidates = [
    $('#landingImage').attr('data-old-hires'),
    $('#landingImage').attr('src'),
    dynamicFirst,
    $('#imgBlkFront').attr('src'),
    $('#main-image').attr('src'),
    $('img.DByuf4').first().attr('src'),
    $('img._396cs4').first().attr('src'),
    $('img._2r_T1I').first().attr('src'),
    jsonLdImg,
    $('meta[property="og:image"]').attr('content'),
    $('img.s-image').first().attr('src'),
    $('link[rel="image_src"]').attr('href'),
    fallbackImage,
  ];

  for (const raw of candidates) {
    const clean = normalizeProductImageUrl(raw);
    if (clean) return clean;
  }
  return null;
}

function extractListingTitle($, fallbackTitle = '') {
  const ogTitle = $('meta[property="og:title"]').attr('content') || '';
  const h1Title =
    $('#productTitle').first().text().trim() ||
    $('[data-hook="product-link"]').first().text().trim() ||
    $('span.VU-ZEz').first().text().trim() ||
    $('h1').first().text().trim();
  const jsonLdName = extractJsonLdProduct($)?.name ? String(extractJsonLdProduct($).name).trim() : '';

  const candidates = [ogTitle, h1Title, jsonLdName, fallbackTitle];
  for (const cand of candidates) {
    const cleaned = cleanListingTitle(cand);
    if (cleaned && cleaned.length >= 3 && !/^(?:customer\s+)?reviews$/i.test(cleaned)) {
      return cleaned;
    }
  }
  return cleanListingTitle(fallbackTitle) || '';
}

// Extract product name from a URL or title
async function extractProductNameFromUrl(productUrl) {
  try {
    const parsed = new URL(productUrl);
    const pathname = parsed.pathname;
    const segments = pathname.split('/').filter(Boolean);
    for (const seg of segments) {
      if (
        seg.length > 3 &&
        !seg.match(/^(dp|gp|product|product-reviews|p|clp|itm)/i)
      ) {
        const cleanName = decodeURIComponent(seg)
          .replace(/[-_+]/g, ' ')
          .replace(/\b(online|buy|at|best|price|india|reviews)\b/gi, '')
          .trim();
        if (cleanName.length > 3) {
          return cleanListingTitle(cleanName) || cleanName;
        }
      }
    }

    const { html } = await fetchHtml(productUrl);
    const $ = cheerio.load(html);

    const extracted = extractListingTitle($, $('title').text().trim());
    return extracted || 'Unknown Product';
  } catch (error) {
    console.error('Error extracting product name:', error.message);
    return 'Unknown Product';
  }
}

const ACCESSORY_WORDS = [
  'case', 'cover', 'charger', 'cable', 'adapter', 'protector', 'tempered',
  'strap', 'band', 'skin', 'pouch', 'sleeve', 'stand', 'holder',
  'earpad', 'earpads', 'cushion', 'cushions', 'keycap', 'keycaps',
  'mat', 'mats', 'bumper', 'toy', 'diecast',
];
const STRICT_TIER_WORDS = ['ultra', 'fe'];
const CONDITIONAL_TIER_WORDS = ['plus', 'pro', 'max', 'mini', 'lite', 'fold', 'flip', 'air'];
const PRIMARY_PRODUCT_WORDS = /\b(?:laptop|notebook|ultrabook|desktop|pc|headphone|headphones|headset|earbuds|earphones|keyboard|mouse|smartphone|phone|tablet|monitor|dash\s?cam|dashcam|camera|speaker|soundbar|tv|television|smartwatch|watch|console|printer|router|vacuum|trimmer|appliance|car)\b/i;

function isAccessoryListing(qLower, titleLower) {
  const queryHasAccessory = ACCESSORY_WORDS.some((w) => new RegExp(`\\b${w}\\b`, 'i').test(qLower));
  if (queryHasAccessory) return false;

  // Reject screen/tempered/camera glass guards without false-rejecting "Corning Gorilla Glass" specs on phones
  if (/\b(?:tempered|screen|privacy|camera|lens|uv|9h|2\.5d)\s+(?:glass|guard)\b/i.test(titleLower)) {
    return true;
  }

  // Reject explicit "<accessory> ... for / fits <device>" listings (e.g., "Silicone Case for S24", "Glass for POCO F5")
  const explicitForPattern = new RegExp(
    `\\b(?:${[...ACCESSORY_WORDS, 'glass', 'guard'].join('|')})\\b[^.]{0,40}\\b(?:for|compatible with|fits)\\b`,
    'i'
  );
  if (explicitForPattern.test(titleLower)) {
    return true;
  }

  // Strip in-box bundled/support suffix clauses like "with Carrying Case", "Supports Focus Pen Pro"
  const primarySubject = titleLower
    .replace(/\b(?:supports?|compatible with|with|including|includes|featuring)\b[\s\S]*$/i, '')
    .replace(/[,(][^()]*(?:charger|adapter|cable|carrying case|pouch)[^()]*\)?$/i, '')
    .trim();

  // If the leading product subject clearly names a core product (e.g., laptop/headphones/keyboard) BEFORE an accessory word
  // and isn't a "<product> cover/case/stand", allow bundled accessory terms
  const subjectWords = primarySubject.split(/\s+/).slice(0, 8).join(' ');
  const hasPrimaryProduct = PRIMARY_PRODUCT_WORDS.test(subjectWords);

  return ACCESSORY_WORDS.some((w) => {
    if (!new RegExp(`\\b${w}\\b`, 'i').test(primarySubject)) return false;
    // Always reject covers/cases/sleeves/holders/stands/earpads/keycaps/toys/mats if not queried
    if (['case', 'cover', 'protector', 'tempered', 'strap', 'skin', 'pouch', 'sleeve', 'stand', 'holder', 'earpad', 'earpads', 'cushion', 'cushions', 'keycap', 'keycaps', 'mat', 'mats', 'bumper', 'toy', 'diecast'].includes(w)) {
      return true;
    }
    // For charger/cable/adapter/band: reject unless primary subject clearly names a non-accessory main device (e.g. laptop)
    return !hasPrimaryProduct;
  });
}

const QUERY_STOPWORDS = new Set(['for', 'the', 'and', 'with', 'buy', 'of', 'in', 'on', 'to', 'by', 'from']);
const QUERY_OPTIONAL_WORDS = new Set(['review', 'reviews', 'price', 'india', 'online', 'series', 'edition']);

function expandAlternateSearchTerms(searchTerms = '') {
  const words = String(searchTerms || '').trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return null;
  // Dynamically join adjacent short spaced words (e.g. "Mac Book Air" -> "MacBook Air", "Zen Book 14" -> "ZenBook 14")
  for (let i = 0; i < words.length - 1; i++) {
    const a = words[i].toLowerCase();
    const b = words[i + 1].toLowerCase();
    if (
      /^[a-z]{1,3}$/.test(a) &&
      /^[a-z]{3,6}$/.test(b) &&
      !QUERY_STOPWORDS.has(a) &&
      !QUERY_STOPWORDS.has(b) &&
      !QUERY_OPTIONAL_WORDS.has(a) &&
      !QUERY_OPTIONAL_WORDS.has(b)
    ) {
      const joined = [...words.slice(0, i), `${words[i]}${words[i + 1]}`, ...words.slice(i + 2)].join(' ');
      return joined.toLowerCase() !== String(searchTerms).toLowerCase() ? joined : null;
    }
  }
  return null;
}

function stripUrlQueryAndRef(rawUrl = '') {
  return String(rawUrl || '')
    .split(/[?#]/)[0]
    .replace(/\/ref=[^/]+/gi, '')
    // Strip opaque ASIN/PID/ITM IDs so hex digits (e.g. /p/itm3abc) never false-match model numbers
    .replace(/\/(?:dp|gp\/product)\/[A-Z0-9]{10}\b/gi, '')
    .replace(/\/p\/itm[a-z0-9]+\b/gi, '');
}

function stripSupportClauses(titleLower = '') {
  return String(titleLower || '')
    .replace(/\b(?:supports?|compatible with)\b[^,|()]*/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function matchesSingleToken(token, target, targetCompact) {
  const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Pure-digit model numbers (e.g. "3", "8", "15") must not match decimals (1.3), hex IDs, or specs (8 GB, 300mAh)
  if (/^\d+$/.test(token)) {
    return new RegExp(
      `(?<![0-9.])${escaped}(?:rd|nd|th|st)?(?![0-9a-z.])(?!\\s*(?:gb|tb|mb|kb|mp|hz|mah|wh|w|mm|cm|inch|inches|hrs?|hours?|days?|rating|star|stars)\\b)`,
      'i'
    ).test(target);
  }
  const boundarySuffix = token.length >= 4 ? '(?:\\d|s?\\b)' : '(?:\\d|\\b)';
  if (new RegExp(`\\b${escaped}${boundarySuffix}`, 'i').test(target)) return true;
  if (token.length >= 5 && token.endsWith('s')) {
    const stem = token.slice(0, -1).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`\\b${stem}s?\\b`, 'i').test(target)) return true;
  }
  if ((/\d/.test(token) && token.length >= 2 || token.length >= 6) && targetCompact.includes(token)) {
    return true;
  }
  return false;
}

function matchesLeadingBrandAbbreviation(brandToken, target) {
  if (!brandToken || /\d/.test(brandToken)) return false;
  const escaped = brandToken.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Short brand prefix (e.g. "moto" -> "motorola", "logi" -> "logitech")
  if (brandToken.length >= 3 && new RegExp(`\\b${escaped}[a-z]{2,}\\b`, 'i').test(target)) {
    return true;
  }
  // 2-char sub-brand suffix/rebrand (e.g. "mi" -> "xiaomi")
  if (brandToken.length === 2 && new RegExp(`\\b[a-z]{2,}${escaped}\\b`, 'i').test(target)) {
    return true;
  }
  return false;
}

function candidateHasToken(token, target, targetCompact) {
  return matchesSingleToken(token, target, targetCompact);
}

function getCompoundCoveredWords(tokens = [], target = '', targetCompact = '') {
  const covered = new Set();
  for (let i = 0; i < tokens.length - 1; i++) {
    const a = tokens[i];
    const b = tokens[i + 1];
    if (/\d/.test(a) || /\d/.test(b)) continue;
    const combined = `${a}${b}`;
    if (combined.length >= 4 && matchesSingleToken(combined, target, targetCompact)) {
      covered.add(a);
      covered.add(b);
    }
  }
  return covered;
}

function extractQueryMatchTokens(query = '') {
  const tokens = String(query || '').toLowerCase().match(/[a-z0-9]+/g) || [];
  const significant = tokens.filter((t) => t.length >= 2 && !QUERY_STOPWORDS.has(t));
  const modelTokens = tokens.filter((t) => /\d/.test(t));
  const alphaRequired = significant.filter((t) => !/\d/.test(t) && !QUERY_OPTIONAL_WORDS.has(t));
  return { tokens, significant, modelTokens, alphaRequired };
}

function matchesCandidateTitle(query = '', candidateTitle = '', candidateUrl = '') {
  const cleanedCandidate = cleanListingTitle(candidateTitle);
  const qLower = String(query || '').toLowerCase();
  const titleLower = cleanedCandidate.toLowerCase();
  const primaryTitleLower = stripSupportClauses(titleLower);
  const cleanUrl = stripUrlQueryAndRef(candidateUrl);
  const target = `${cleanedCandidate} ${cleanUrl}`.toLowerCase();
  const targetCompact = target.replace(/[\s_-]+/g, '');

  if (isAccessoryListing(qLower, titleLower)) {
    return false;
  }

  // Always reject mismatched Ultra / FE variants unless requested (ignoring "Supports ... Pen Pro" clauses)
  for (const vw of STRICT_TIER_WORDS) {
    const qHas = new RegExp(`\\b${vw}\\b`, 'i').test(qLower);
    const tHas = new RegExp(`\\b${vw}\\b`, 'i').test(primaryTitleLower);
    if (tHas && !qHas) {
      return false;
    }
  }

  const { tokens, significant, modelTokens, alphaRequired } = extractQueryMatchTokens(qLower);
  if (significant.length === 0) return true;

  // Model tokens excluding leading brand token (e.g., "70mai" at index 0 shouldn't count as a strict phone tier lock)
  const nonLeadingModelTokens = tokens.slice(1).filter((t) => /\d/.test(t));
  const queryHasTier = [...STRICT_TIER_WORDS, ...CONDITIONAL_TIER_WORDS].some((vw) =>
    new RegExp(`\\b${vw}\\b`, 'i').test(qLower)
  );

  // Enforce Pro/Plus/Max/Mini/Lite/Fold/Flip/Air differences when query specifies a model number or tier
  if (nonLeadingModelTokens.length > 0 || queryHasTier) {
    for (const vw of CONDITIONAL_TIER_WORDS) {
      const qHas = new RegExp(`\\b${vw}\\b`, 'i').test(qLower);
      const tHas = new RegExp(`\\b${vw}\\b`, 'i').test(primaryTitleLower);
      if (tHas && !qHas) {
        return false;
      }
    }
  }

  // Every numeric/alphanumeric model token (contains a digit) MUST appear in candidate
  for (const mt of modelTokens) {
    if (!candidateHasToken(mt, target, targetCompact)) {
      return false;
    }
  }

  const compoundCovered = getCompoundCoveredWords(tokens, target, targetCompact);

  // Every distinctive brand/product/variant word MUST match (allowing joined compounds or leading brand abbreviations when remaining product/model tokens match)
  const requiredWords = alphaRequired.length > 0 ? alphaRequired : significant.filter((t) => !/\d/.test(t));
  const nonLeadingTotal = Math.max(0, requiredWords.length - 1) + modelTokens.length;
  const hasStrongModelOrMultipleRest =
    nonLeadingTotal >= 2 || modelTokens.some((m) => m.length >= 3);
  for (let i = 0; i < requiredWords.length; i++) {
    const word = requiredWords[i];
    if (compoundCovered.has(word) || candidateHasToken(word, target, targetCompact)) continue;
    if (
      i === 0 &&
      (word.length >= 3 ? nonLeadingTotal >= 1 : hasStrongModelOrMultipleRest) &&
      matchesLeadingBrandAbbreviation(word, target)
    ) {
      continue;
    }
    return false;
  }

  return true;
}

function isLooseCandidateMatch(query = '', candidateTitle = '', candidateUrl = '') {
  const cleanedCandidate = cleanListingTitle(candidateTitle);
  const qLower = String(query || '').toLowerCase();
  const titleLower = cleanedCandidate.toLowerCase();
  if (!cleanedCandidate || cleanedCandidate.length < 4 || isAccessoryListing(qLower, titleLower)) {
    return false;
  }
  const cleanUrl = stripUrlQueryAndRef(candidateUrl);
  const target = `${cleanedCandidate} ${cleanUrl}`.toLowerCase();
  const targetCompact = target.replace(/[\s_-]+/g, '');
  const { tokens, significant, alphaRequired } = extractQueryMatchTokens(qLower);
  const compoundCovered = getCompoundCoveredWords(tokens, target, targetCompact);
  const coreWords = alphaRequired.length > 0 ? alphaRequired : significant;
  if (coreWords.length === 0) return false;
  const hitCount = coreWords.filter(
    (w) => compoundCovered.has(w) || candidateHasToken(w, target, targetCompact)
  ).length;
  return hitCount >= 1 && (hitCount >= Math.min(2, coreWords.length) || compoundCovered.size > 0);
}

function extractVariantHint(title = '') {
  const parts = [];
  const sizeMatch =
    String(title).match(/\b(\d{1,2}(?:\.\d{1,2})?)\s*(?:-?\s*inch(?:es)?|")\b/i) ||
    String(title).match(/\b([34]\d)\s*mm\b/i);
  if (sizeMatch) {
    parts.push(/mm\b/i.test(sizeMatch[0]) ? `${sizeMatch[1]}mm` : `${sizeMatch[1]}-inch`);
  }
  const specMatch =
    String(title).match(/\b((?:M[1-5]|Core\s+(?:Ultra\s+)?i?[3579]|Ryzen\s+[3579]|Snapdragon\s+[0-9a-z+]+|\d+(?:st|nd|rd|th)\s+Gen)(?:\s+(?:Pro|Max|Ultra))?)\b/i) ||
    String(title).match(/\b(\d{2,4}\s*(?:GB|TB))\b/i);
  if (specMatch) parts.push(specMatch[1].toUpperCase().replace(/\s+/g, ' '));
  const yearMatch = String(title).match(/\b(20[12]\d)\b/);
  if (yearMatch) parts.push(yearMatch[1]);
  const tierMatch = String(title).match(/\b(Ultra|Plus|Pro|Max|Mini|Lite|FE|SE)\b/i);
  if (tierMatch && !parts.some((p) => p.toLowerCase().includes(tierMatch[1].toLowerCase()))) {
    parts.push(tierMatch[1].toUpperCase());
  }
  return parts.length > 0 ? parts.slice(0, 3).join(' · ') : null;
}

function scoreCandidateMatch(query = '', candidateTitle = '', candidateUrl = '', opts = {}) {
  const qLower = String(query || '').toLowerCase().trim();
  const titleLower = cleanListingTitle(candidateTitle).toLowerCase();
  const titleCompact = titleLower.replace(/[\s_-]+/g, '');
  const { tokens, significant } = extractQueryMatchTokens(qLower);
  const compoundCovered = getCompoundCoveredWords(tokens, titleLower, titleCompact);

  let score = 0;
  const matchedInTitle = significant.filter(
    (t) => compoundCovered.has(t) || candidateHasToken(t, titleLower, titleCompact)
  ).length;
  if (significant.length > 0) {
    score += Math.round((matchedInTitle / significant.length) * 40);
    if (matchedInTitle === significant.length) score += 35;
  }
  const qCompact = qLower.replace(/[\s_-]+/g, '');
  if (qLower.length >= 4 && (titleLower.includes(qLower) || (qCompact.length >= 6 && titleCompact.includes(qCompact)))) {
    score += 30;
  }
  if (/amazon\.in/i.test(candidateUrl || '')) score += 10;
  if (opts.isSponsored) score -= 25;
  if (typeof opts.index === 'number') score -= opts.index * 0.5;
  return score;
}

// -------------------------------------------------------------
// Amazon Scraper: Discovery -> Canonical ASIN -> DOM Review Containers Only
// -------------------------------------------------------------
function mergeTentativeLists(targetList, items = [], maxItems = 6) {
  const seen = new Set(targetList.map((t) => t.listingId || t.listingUrl));
  for (const item of items) {
    if (!item || targetList.length >= maxItems) break;
    const key = item.listingId || item.listingUrl;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    targetList.push(item);
  }
}

async function discoverStoreCandidate({
  searchUrl,
  ddgQuery,
  altDdgQuery = null,
  waitForSelector,
  parseSearchHtml,
  parseSearchItem,
  label,
}) {
  let sawBlocked = false;
  const tentative = [];
  const directPromise = fetchHtml(searchUrl, { timeout: 6500, allowBrowser: false });
  const searchEnginePromise = altDdgQuery
    ? Promise.allSettled([
        queryDuckDuckGoResults(ddgQuery, 4500),
        queryDuckDuckGoResults(altDdgQuery, 4500),
      ]).then((settled) =>
        settled.flatMap((s) => (s.status === 'fulfilled' && Array.isArray(s.value) ? s.value : []))
      )
    : queryDuckDuckGoResults(ddgQuery, 4500);
  const [directRes, searchRes] = await Promise.allSettled([directPromise, searchEnginePromise]);

  if (directRes.status === 'fulfilled' && directRes.value?.html) {
    const { html, finalUrl } = directRes.value;
    if (detectPageType(html, finalUrl || searchUrl) === 'blocked') {
      sawBlocked = true;
    } else {
      const parsed = parseSearchHtml(html);
      if (parsed?.tentative) mergeTentativeLists(tentative, parsed.tentative);
      const hit = parsed?.candidate !== undefined ? parsed.candidate : parsed;
      if (hit) return { candidate: hit, tentative, sawBlocked: false };
    }
  } else if (directRes.status === 'rejected') {
    const errMsg = directRes.reason?.message || '';
    if (/\b(?:403|429|503)\b/.test(errMsg)) {
      sawBlocked = true;
    }
    console.log(`${label} direct search note (${searchUrl}): ${errMsg}`);
  }

  if (searchRes.status === 'fulfilled' && Array.isArray(searchRes.value)) {
    let bestHit = null;
    const ddgCandidates = [];
    for (const item of searchRes.value) {
      const parsedItem = parseSearchItem(item);
      if (parsedItem?.candidate) {
        ddgCandidates.push(parsedItem.candidate);
        if (!bestHit || (parsedItem.candidate.score || 0) > (bestHit.score || 0)) {
          bestHit = parsedItem.candidate;
        }
      } else if (parsedItem?.tentativeItem) {
        ddgCandidates.push(parsedItem.tentativeItem);
      } else if (parsedItem && parsedItem.listingId) {
        ddgCandidates.push(parsedItem);
        if (!bestHit || (parsedItem.score || 0) > (bestHit.score || 0)) {
          bestHit = parsedItem;
        }
      }
    }
    ddgCandidates.sort((a, b) => (b.score || 0) - (a.score || 0));
    mergeTentativeLists(
      tentative,
      ddgCandidates.filter((c) => !bestHit || c.listingId !== bestHit.listingId)
    );
    if (bestHit) return { candidate: bestHit, tentative, sawBlocked: false };
  }

  try {
    const { html, finalUrl } = await fetchHtml(searchUrl, {
      timeout: 11000,
      skipScroll: true,
      waitForSelector,
    });
    if (detectPageType(html, finalUrl || searchUrl) === 'blocked') {
      return { candidate: null, tentative, sawBlocked: true };
    }
    const parsed = parseSearchHtml(html);
    if (parsed?.tentative) mergeTentativeLists(tentative, parsed.tentative);
    const hit = parsed?.candidate !== undefined ? parsed.candidate : parsed;
    if (hit) return { candidate: hit, tentative, sawBlocked: false };
    const $p = cheerio.load(html || '');
    if ($p('[data-component-type="s-search-result"], div.s-result-item[data-asin], a[href*="/p/"]').length > 0) {
      sawBlocked = false;
    }
  } catch (err) {
    console.log(`${label} browser search note (${searchUrl}): ${err.message}`);
  }

  return { candidate: null, tentative, sawBlocked };
}

async function collectStoreReviews({
  candidateUrls,
  pageOptions,
  productName,
  meta,
  parseDom,
  targetVerified = 6,
}) {
  let reviews = [];
  let sawBlocked = false;
  const browserCandidates = [];

  const hasEnough = () => filterVerifiedCustomerReviewsWithStats(reviews).reviews.length >= targetVerified;

  const processFetchResult = (res, targetUrl, allowQueueBrowser) => {
    const { html, htmlPages, finalUrl } = res;
    const resolvedUrl = finalUrl || targetUrl;
    if (isLoginWallUrl(resolvedUrl)) {
      sawBlocked = true;
      return;
    }
    const pageType = detectPageType(html, resolvedUrl);
    if (pageType === 'blocked') {
      sawBlocked = true;
      if (allowQueueBrowser) browserCandidates.push(targetUrl);
      return;
    }
    if (pageType !== 'reviews' && pageType !== 'product') {
      if (allowQueueBrowser && isJsShell(html, resolvedUrl)) {
        browserCandidates.push(targetUrl);
      }
      return;
    }

    const $ = cheerio.load(html);
    const domTitle = extractListingTitle($, meta?.pageTitle || '');
    if (domTitle && productName) {
      if (!matchesCandidateTitle(productName, domTitle, resolvedUrl)) return;
      if (meta) meta.pageTitle = domTitle;
    }
    if (meta && (!meta.imageUrl || pageType === 'product')) {
      const domImg = extractListingImage($, meta.imageUrl || null);
      if (domImg) meta.imageUrl = domImg;
    }

    const pages = Array.isArray(htmlPages) && htmlPages.length > 0 ? htmlPages : [html];
    let extractedHere = 0;
    for (const pageHtml of pages) {
      const domReviews = parseDom(pageHtml, resolvedUrl, pageType);
      if (domReviews.length > 0) {
        extractedHere += domReviews.length;
        if (meta && pageType === 'reviews') meta.listingUrl = targetUrl;
        reviews = [...reviews, ...domReviews];
        if (meta) {
          const existingGallery = meta.galleryImages || [];
          const seenUrls = new Set(existingGallery.map((g) => g.url));
          for (const item of extractCustomerGalleryImages(pageHtml, meta.platform, targetUrl)) {
            if (!seenUrls.has(item.url) && existingGallery.length < 16) {
              seenUrls.add(item.url);
              existingGallery.push(item);
            }
          }
          meta.galleryImages = existingGallery;
        }
      }
    }
    if (allowQueueBrowser && extractedHere === 0) {
      browserCandidates.push(targetUrl);
    }
  };

  for (const targetUrl of candidateUrls) {
    if (hasEnough()) break;
    try {
      const res = await fetchHtml(targetUrl, { ...pageOptions, timeout: 5500, allowBrowser: false });
      processFetchResult(res, targetUrl, true);
    } catch {
      browserCandidates.push(targetUrl);
    }
  }

  for (const targetUrl of browserCandidates) {
    if (hasEnough()) break;
    try {
      const res = await fetchHtml(targetUrl, { ...pageOptions, timeout: 11000 });
      processFetchResult(res, targetUrl, false);
    } catch (err) {
      console.log(`${meta?.platform || 'Store'} DOM fetch note (${targetUrl}): ${err.message}`);
    }
  }

  return { reviews, sawBlocked };
}

async function scrapeAmazonPlatform(productName) {
  const searchTerms = getSearchKeywords(productName);
  const searchFallbackUrl = `https://www.amazon.in/s?k=${encodeURIComponent(searchTerms || productName)}`;
  const meta = {
    platform: 'Amazon',
    hasVerifiedListing: false,
    listingId: null,
    listingUrl: searchFallbackUrl,
    status: 'not_found',
    pageTitle: null,
  };

  try {
    console.log(`Searching Amazon India for: "${productName}" (Keywords: "${searchTerms}")`);

    const parseAmazonSearchHtml = (html) => {
      const $ = cheerio.load(html);
      const cards = $('[data-component-type="s-search-result"], div.s-result-item[data-asin]');
      let bestMatch = null;
      const tentative = [];
      cards.each((index, el) => {
        const asin = ($(el).attr('data-asin') || '').trim().toUpperCase();
        if (!asin || !/^[A-Z0-9]{10}$/.test(asin)) return;
        const title = cleanListingTitle(
          extractNodeTextWithSpaces($, $(el).find('h2')) ||
          $(el).find('a.a-link-normal span.a-text-normal').first().text()
        );
        if (!title || title.length < 4) return;
        const candidateUrl = `https://www.amazon.in/dp/${asin}`;
        const isSponsored =
          $(el).hasClass('AdHolder') ||
          $(el).find('.puis-sponsored-label-text, [data-component-type="sp-sponsored-result"], [aria-label*="Sponsored"], span.puis-label-popover-default').length > 0;
        const score = scoreCandidateMatch(productName, title, candidateUrl, { isSponsored, index });
        const imageUrl = normalizeProductImageUrl($(el).find('img.s-image').attr('src'));
        const item = {
          listingId: asin,
          listingUrl: candidateUrl,
          pageTitle: title,
          imageUrl,
          platform: 'Amazon',
          variantHint: extractVariantHint(title),
          score,
        };

        const isStrict = matchesCandidateTitle(productName, title, candidateUrl);
        if (isStrict) {
          if (!bestMatch || score > bestMatch.score) bestMatch = item;
        }
        if (!isSponsored && (isStrict || isLooseCandidateMatch(productName, title, candidateUrl))) {
          tentative.push({ ...item, _strict: isStrict });
        }
      });
      const alternatives = tentative
        .filter((item) => !bestMatch || item.listingId !== bestMatch.listingId)
        .sort((a, b) => Number(b._strict) - Number(a._strict) || b.score - a.score)
        .slice(0, 6)
        .map(({ _strict, ...rest }) => rest);
      return { candidate: bestMatch, tentative: alternatives };
    };

    const parseAmazonSearchItem = (item) => {
      const decoded = decodeDdgUrl(item.href);
      if (isDisallowedReviewSourceUrl(decoded)) return null;
      const clean = canonicalizeAmazonUrl(decoded, productName);
      const asin = extractAmazonAsin(clean);
      if (!asin) return null;
      const cleanTitle = cleanListingTitle(item.title) || null;
      const entry = {
        listingId: asin,
        listingUrl: `https://www.amazon.in/dp/${asin}`,
        pageTitle: cleanTitle,
        platform: 'Amazon',
        variantHint: cleanTitle ? extractVariantHint(cleanTitle) : null,
        score: scoreCandidateMatch(productName, item.title, decoded),
      };
      if (matchesCandidateTitle(productName, item.title, decoded)) {
        return { candidate: entry };
      }
      if (cleanTitle && isLooseCandidateMatch(productName, item.title, decoded)) {
        return { tentativeItem: entry };
      }
      return null;
    };

    const altSearchTerms = expandAlternateSearchTerms(searchTerms);
    const discovery = await discoverStoreCandidate({
      searchUrl: searchFallbackUrl,
      ddgQuery: `site:amazon.in ${searchTerms}`,
      altDdgQuery: altSearchTerms ? `site:amazon.in ${altSearchTerms}` : null,
      waitForSelector: '[data-component-type="s-search-result"], div.s-result-item[data-asin]',
      parseSearchHtml: parseAmazonSearchHtml,
      parseSearchItem: parseAmazonSearchItem,
      label: 'Amazon',
    });

    meta.tentativeProducts = discovery.tentative || [];
    if (discovery.candidate) {
      meta.hasVerifiedListing = true;
      meta.listingId = discovery.candidate.listingId;
      meta.listingUrl = discovery.candidate.listingUrl;
      meta.pageTitle = discovery.candidate.pageTitle;
      meta.imageUrl = discovery.candidate.imageUrl || null;
      console.log(`Amazon India candidate: ${meta.listingId} (${meta.pageTitle || 'untitled'})`);
    } else {
      if (discovery.sawBlocked) meta.status = 'blocked';
      console.log(`Amazon India discovery: no verified listing (status: ${meta.status})`);
      return { reviews: [], meta };
    }

    const reviewUrlsToTry = [
      `https://www.amazon.in/dp/${meta.listingId}`,
      `https://www.amazon.in/product-reviews/${meta.listingId}/ref=cm_cr_dp_d_show_all_btm?reviewerType=all_reviews&pageNumber=1`,
    ];

    const collected = await collectStoreReviews({
      candidateUrls: reviewUrlsToTry,
      pageOptions: { waitForSelector: '[data-hook="review"], [id^="customer_review-"], #productTitle' },
      productName,
      meta,
      parseDom: (pageHtml, resolvedUrl, pageType) =>
        parseAmazonReviewsFromHtml(pageHtml, meta.listingUrl, {
          finalUrl: resolvedUrl,
          pageType,
          listingId: meta.listingId,
        }),
    });

    const filtered = filterVerifiedCustomerReviewsWithStats(collected.reviews);
    const reviews = filtered.reviews;
    meta.skippedNonEnglish = filtered.skippedNonEnglish;
    meta.status = reviews.length > 0 ? 'ok' : collected.sawBlocked ? 'blocked' : 'not_found';
    console.log(`Amazon India: Found ${reviews.length} genuine DOM reviews (status: ${meta.status}, skippedNonEnglish: ${meta.skippedNonEnglish})`);
    return { reviews, meta };
  } catch (error) {
    console.error('Amazon search error:', error.message);
    meta.status = 'error';
    return { reviews: [], meta };
  }
}

async function scrapeAmazonReviewsFromUrl(url) {
  try {
    const cleanUrl = canonicalizeAmazonUrl(url);
    const asin = extractAmazonAsin(cleanUrl);
    if (!asin) return { reviews: [], productImage: null };

    const meta = { platform: 'Amazon', listingUrl: cleanUrl, imageUrl: null };
    const reviewUrlsToTry = [
      cleanUrl,
      `https://www.amazon.in/product-reviews/${asin}/ref=cm_cr_dp_d_show_all_btm?reviewerType=all_reviews&pageNumber=1`,
    ];
    const collected = await collectStoreReviews({
      candidateUrls: reviewUrlsToTry,
      pageOptions: { waitForSelector: '[data-hook="review"], [id^="customer_review-"], #productTitle' },
      productName: null,
      meta,
      parseDom: (pageHtml, resolvedUrl, pageType) =>
        parseAmazonReviewsFromHtml(pageHtml, cleanUrl, {
          finalUrl: resolvedUrl,
          pageType,
          listingId: asin,
        }),
    });

    return {
      reviews: filterVerifiedCustomerReviews(collected.reviews),
      productImage: meta.imageUrl || null,
      galleryImages: meta.galleryImages || [],
    };
  } catch (error) {
    console.error('Amazon URL scraping error:', error.message);
    return { reviews: [], productImage: null, galleryImages: [] };
  }
}

// -------------------------------------------------------------
// Flipkart Scraper: Discovery -> Canonical PID -> DOM Review Containers Only
// -------------------------------------------------------------
async function scrapeFlipkartPlatform(productName) {
  const searchTerms = getSearchKeywords(productName);
  const searchFallbackUrl = `https://www.flipkart.com/search?q=${encodeURIComponent(searchTerms || productName)}`;
  const meta = {
    platform: 'Flipkart',
    hasVerifiedListing: false,
    listingId: null,
    listingUrl: searchFallbackUrl,
    status: 'not_found',
    pageTitle: null,
  };

  try {
    console.log(`Searching Flipkart for: "${productName}" (Keywords: "${searchTerms}")`);

    const parseFlipkartSearchHtml = (html) => {
      const $ = cheerio.load(html);
      const fkLinks = $('a[href*="/p/"]');
      let bestMatch = null;
      const looseByPid = new Map();
      fkLinks.each((index, el) => {
        const href = $(el).attr('href');
        const cardContainer = $(el).closest('[data-id], div.cPHDOP, div._1AtVbE, div._75nlfW, div.tUxRFH');
        const titleNode = cardContainer.find('div.KzDlHZ, div._4rR01T, a.wjcEIp, a.s1Q9rs, a.WKTcLC, a.IRpwTa').first();
        const rawCandidateTitle =
          $(el).find('div.KzDlHZ, div._4rR01T').first().text() ||
          $(el).attr('title') ||
          $(el).find('img').attr('alt') ||
          titleNode.attr('title') ||
          titleNode.text() ||
          extractNodeTextWithSpaces($, $(el)) ||
          extractNodeTextWithSpaces($, $(el).parent().parent()) ||
          '';
        const title = cleanListingTitle(rawCandidateTitle);
        if (!href || title.length < 4) return;
        const fullHref = href.startsWith('http') ? href : `https://www.flipkart.com${href}`;
        const clean = canonicalizeFlipkartUrl(fullHref, productName);
        const pid = extractFlipkartPid(clean);
        if (!clean.includes('/p/') || !pid) return;
        const score = scoreCandidateMatch(productName, title, clean, { index });
        const cardImg = normalizeProductImageUrl(
          cardContainer.find('img.DByuf4, img._396cs4, img._2r_T1I, img').first().attr('src') ||
          $(el).find('img').first().attr('src')
        );
        const entry = {
          listingId: pid,
          listingUrl: clean,
          pageTitle: title,
          imageUrl: cardImg,
          platform: 'Flipkart',
          variantHint: extractVariantHint(title),
          score,
        };
        const isStrict = matchesCandidateTitle(productName, title, clean);
        if (isStrict) {
          if (!bestMatch || score > bestMatch.score) bestMatch = entry;
        }
        if (isStrict || isLooseCandidateMatch(productName, title, clean)) {
          const candidateEntry = { ...entry, _strict: isStrict };
          const prev = looseByPid.get(pid);
          if (!prev || Number(candidateEntry._strict) > Number(prev._strict) || score > prev.score) {
            looseByPid.set(pid, candidateEntry);
          }
        }
      });
      const tentative = [...looseByPid.values()]
        .filter((item) => !bestMatch || item.listingId !== bestMatch.listingId)
        .sort((a, b) => Number(b._strict) - Number(a._strict) || b.score - a.score)
        .slice(0, 6)
        .map(({ _strict, ...rest }) => rest);
      return { candidate: bestMatch, tentative };
    };

    const parseFlipkartSearchItem = (item) => {
      const decoded = decodeDdgUrl(item.href);
      if (isDisallowedReviewSourceUrl(decoded)) return null;
      const clean = canonicalizeFlipkartUrl(decoded, productName);
      const pid = extractFlipkartPid(clean);
      if (!clean.includes('/p/') || !pid) return null;
      const cleanTitle = cleanListingTitle(item.title) || null;
      const entry = {
        listingId: pid,
        listingUrl: clean,
        pageTitle: cleanTitle,
        platform: 'Flipkart',
        variantHint: cleanTitle ? extractVariantHint(cleanTitle) : null,
        score: scoreCandidateMatch(productName, item.title, clean),
      };
      if (matchesCandidateTitle(productName, item.title, clean)) {
        return { candidate: entry };
      }
      if (cleanTitle && isLooseCandidateMatch(productName, item.title, clean)) {
        return { tentativeItem: entry };
      }
      return null;
    };

    const altSearchTerms = expandAlternateSearchTerms(searchTerms);
    const discovery = await discoverStoreCandidate({
      searchUrl: searchFallbackUrl,
      ddgQuery: `site:flipkart.com ${searchTerms}`,
      altDdgQuery: altSearchTerms ? `site:flipkart.com ${altSearchTerms}` : null,
      waitForSelector: 'a[href*="/p/"]',
      parseSearchHtml: parseFlipkartSearchHtml,
      parseSearchItem: parseFlipkartSearchItem,
      label: 'Flipkart',
    });

    meta.tentativeProducts = discovery.tentative || [];
    if (discovery.candidate) {
      meta.hasVerifiedListing = true;
      meta.listingId = discovery.candidate.listingId;
      meta.listingUrl = discovery.candidate.listingUrl;
      meta.pageTitle = discovery.candidate.pageTitle;
      meta.imageUrl = discovery.candidate.imageUrl || null;
      console.log(`Flipkart candidate: ${meta.listingId} (${meta.pageTitle || 'untitled'})`);
    } else {
      if (discovery.sawBlocked) meta.status = 'blocked';
      console.log(`Flipkart discovery: no verified listing (status: ${meta.status})`);
      return { reviews: [], meta };
    }

    const pagesToTry = [
      meta.listingUrl.replace(/\/p\//, '/product-reviews/'),
      meta.listingUrl,
    ];

    const collected = await collectStoreReviews({
      candidateUrls: pagesToTry,
      pageOptions: {
        waitForSelector: 'div.EPC-Eu, div._16PBlr, div._2wzgFH, div._27M-vq, div.col.EPCmJX, div.cPHDOP div.RcXBOT, span.VU-ZEz, h1',
        waitForText: ['Verified Purchase', 'Certified Buyer'],
        nextPageSelector: 'a._1LKTO3:last-child, a._9QVEpD:last-child',
      },
      productName,
      meta,
      parseDom: (pageHtml, resolvedUrl, pageType) =>
        parseFlipkartReviewsFromHtml(pageHtml, meta.listingUrl, {
          finalUrl: resolvedUrl,
          pageType,
          listingId: meta.listingId,
        }),
    });

    const filtered = filterVerifiedCustomerReviewsWithStats(collected.reviews);
    const reviews = filtered.reviews;
    meta.skippedNonEnglish = filtered.skippedNonEnglish;
    meta.status = reviews.length > 0 ? 'ok' : collected.sawBlocked ? 'blocked' : 'not_found';
    console.log(`Flipkart: Found ${reviews.length} genuine DOM reviews (status: ${meta.status}, skippedNonEnglish: ${meta.skippedNonEnglish})`);
    return { reviews, meta };
  } catch (error) {
    console.error('Flipkart search error:', error.message);
    meta.status = 'error';
    return { reviews: [], meta };
  }
}

async function scrapeFlipkartReviewsFromUrl(url) {
  try {
    const cleanUrl = canonicalizeFlipkartUrl(url);
    const pid = extractFlipkartPid(cleanUrl);
    if (!cleanUrl.includes('/p/') || !pid) return { reviews: [], productImage: null };

    const meta = { platform: 'Flipkart', listingUrl: cleanUrl, imageUrl: null };
    const pagesToTry = [
      cleanUrl.replace(/\/p\//, '/product-reviews/'),
      cleanUrl,
    ];

    const collected = await collectStoreReviews({
      candidateUrls: pagesToTry,
      pageOptions: {
        waitForSelector: 'div.EPC-Eu, div._16PBlr, div._2wzgFH, div._27M-vq, div.col.EPCmJX, div.cPHDOP div.RcXBOT, span.VU-ZEz, h1',
        waitForText: ['Verified Purchase', 'Certified Buyer'],
        nextPageSelector: 'a._1LKTO3:last-child, a._9QVEpD:last-child',
      },
      productName: null,
      meta,
      parseDom: (pageHtml, resolvedUrl, pageType) =>
        parseFlipkartReviewsFromHtml(pageHtml, cleanUrl, {
          finalUrl: resolvedUrl,
          pageType,
          listingId: pid,
        }),
    });

    return {
      reviews: filterVerifiedCustomerReviews(collected.reviews),
      productImage: meta.imageUrl || null,
      galleryImages: meta.galleryImages || [],
    };
  } catch (error) {
    console.error('Flipkart URL scraping error:', error.message);
    return { reviews: [], productImage: null, galleryImages: [] };
  }
}

// -------------------------------------------------------------
// Generic Store URL Handler (Amazon/Flipkart only; Google/editorial path removed)
// -------------------------------------------------------------
async function scrapeGenericReviewsFromUrl(productUrl) {
  try {
    const productName = await extractProductNameFromUrl(productUrl);
    return { productName, reviews: [] };
  } catch (error) {
    console.error('Generic URL scraping error:', error.message);
    return { productName: 'Unknown Product', reviews: [] };
  }
}

module.exports = {
  cleanReviewText,
  cleanListingTitle,
  extractProductNameFromUrl,
  decodeDdgUrl,
  detectPageType,
  isDisallowedReviewSourceUrl,
  hasValidProvenance,
  normalizeReviewText,
  dedupeReviews,
  isEnglishReview,
  filterVerifiedCustomerReviews,
  filterVerifiedCustomerReviewsWithStats,
  countPositiveReviewSignals,
  matchesCandidateTitle,
  scoreCandidateMatch,
  extractAmazonAsin,
  extractFlipkartPid,
  isValidCustomerReview,
  detectReviewImages,
  canonicalizeAmazonUrl,
  canonicalizeFlipkartUrl,
  parseAmazonReviewsFromHtml,
  parseFlipkartReviewsFromHtml,
  scrapeAmazonPlatform,
  scrapeFlipkartPlatform,
  scrapeAmazonReviewsFromUrl,
  scrapeFlipkartReviewsFromUrl,
  scrapeGenericReviewsFromUrl,
};
