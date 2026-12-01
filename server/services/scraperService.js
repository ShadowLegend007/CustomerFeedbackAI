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

const EDITORIAL_DOMAINS = [
  'reddit.com',
  'gsmarena.com',
  'pcmag.com',
  'tomsguide.com',
  'techradar.com',
  '91mobiles.com',
  'smartprix.com',
  'engadget.com',
  'trustedreviews.com',
  'consumerreports.org',
  'theverge.com',
  'wired.com',
  'cnet.com',
  'gadgets360.com',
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
  return $('*').filter((_, e) => {
    const ch = $(e).children().length;
    if (ch !== 0) return false;
    return isVerifiedBadgeText($(e).text());
  }).length;
}

function isJsShell(html = '', finalUrl = '') {
  if (!html) return true;
  const $ = cheerio.load(html);
  const visibleText = getVisibleBodyText($);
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
    const fkStructural = countFlipkartStructuralCards($);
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

function detectPageType(html = '', finalUrl = '') {
  const lowerUrl = String(finalUrl || '').toLowerCase();
  if (!html) return 'other';

  const $ = cheerio.load(html);
  const visibleLower = getVisibleBodyText($).toLowerCase();

  // Blocked / Sign-in / Captcha URLs and visible DOM challenges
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
    visibleLower.includes('select all squares containing a duck') ||
    visibleLower.includes('something went wrong! please try again later') ||
    (visibleLower.includes('e002') && visibleLower.includes('retry')) ||
    (visibleLower.includes('captcha') && visibleLower.includes('verify')) ||
    (visibleLower.includes('verify you are human')) ||
    $('form[action*="validateCaptcha"]').length > 0
  ) {
    return 'blocked';
  }

  const amzContainers = $('[data-hook="review"], [id^="customer_review-"]').length;
  const fkContainers =
    $('div.EPC-Eu, div._16PBlr, div._2wzgFH, div._27M-vq, div.col.EPCmJX, div.cPHDOP div.RcXBOT').length +
    countFlipkartStructuralCards($);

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

function detectDiagnosticPageType(html = '', finalUrl = '') {
  return detectPageType(html, finalUrl);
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

function isEditorialDomain(rawUrl = '') {
  try {
    const decoded = decodeDdgUrl(rawUrl);
    const host = new URL(decoded).hostname.toLowerCase();
    return EDITORIAL_DOMAINS.some((d) => host === d || host.endsWith('.' + d));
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
  const seen = new Set();
  const unique = [];
  for (const r of reviews) {
    const norm = normalizeReviewText(r.text || r.content || '');
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    unique.push(r);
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
    'equipped with ai-powered tools',
    'seamless performance for work and play',
    'crystal-clear displays',
    'crystal-clear screens',
    'supports focus pen',
    'ultra slim metal design',
    'flagship snapdragon',
    'smartchoice',
    '[smartchoice]',
    'nano texture',
    'creator\'s edition',
    '68 bn+ colours',
    'hyperai',
    'wi-fi 7',
    'titanium blue',
    'graphite grey',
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
    'xiaomi singapore',
    'xiaomi official',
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

  // 6. Reject pure Hardware Specification lines (e.g. "8GB RAM, 128GB ROM, Wi-Fi, Quad Speakers...")
  const specPatterns = [
    /\b\d+\s*gb\s*ram\b/i,
    /\b\d+\s*gb\s*rom\b/i,
    /\b\d+\s*gb\s*(?:storage|internal)\b/i,
    /\b\d+(?:\.\d+)?\s*(?:inch|-inch|cm)\b/i,
    /\b(?:lcd|oled|amoled|ips)\s*\d+(?:\.\d+)?k\b/i,
    /\b\d{3,5}\s*mah\b/i,
    /\bquad speakers\b/i,
    /\bwi-fi\s*\d*\b/i,
  ];
  const specMatches = specPatterns.filter((pattern) => pattern.test(combined)).length;
  if (specMatches >= 2 && (combined.includes('|') || combined.includes('snapdragon') || combined.includes('dolby atmos') || combined.includes('quad speakers'))) {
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
// Sentence-Level Quality Filter for ML Pros & Cons
// -------------------------------------------------------------
function isValidReviewSentence(sentence = '') {
  if (!sentence || sentence.length < 20 || sentence.length > 250) return false;
  const lower = sentence.toLowerCase().trim();

  // Reject URL fragments, domain extensions, or malformed snippets
  if (/\b(?:https?:\/\/|www\.|\.com|\.in|\.org|\.net)\b/i.test(lower)) return false;
  if (/^(com\s*-|-|\d+\.|\/)/.test(lower)) return false;

  const spamPatterns = [
    'stop browsing online stores',
    'compare now',
    'shop smarter',
    'free shipping',
    'full specifications',
    'on the basis of',
    'price, specs',
    'snapdragon®',
    '4nm process',
    'productivity experience',
    'read on to find out',
    'is it enough to',
    'cookie',
    'privacy policy',
    'all rights reserved',
    'oneclearwinner',
    'read latest reviews of',
    'find helpful customer reviews',
    'emi options',
    'no cost emi',
    'credit/debit cards',
    'interest to be charged',
    'upfront discount',
    'total order amount',
    'online shopping for',
    'electronics store',
    'great selection at',
    'gb rom',
    'lcd 3.2k',
    'smartchoice',
    'nano texture',
    'creator\'s edition',
    'customers say',
    'generated from the text',
  ];

  if (/\b\d+\s*gb\s*ram\b.*\b\d+\s*gb\s*(?:rom|ssd|storage)\b/i.test(lower)) return false;

  return !spamPatterns.some((p) => lower.includes(p));
}

// -------------------------------------------------------------
// True Domain-Based Platform Attribution
// -------------------------------------------------------------
function getPlatformFromUrl(url = '') {
  try {
    const decoded = decodeDdgUrl(url);
    const parsed = new URL(decoded);
    const host = parsed.hostname.toLowerCase();
    if (host.includes('amazon')) return 'Amazon';
    if (host.includes('flipkart')) return 'Flipkart';
    if (host.includes('reddit')) return 'Reddit';
    if (host.includes('gsmarena')) return 'GSMArena';
    if (host.includes('pcmag')) return 'PCMag';
    if (host.includes('consumerreports')) return 'Consumer Reports';
    if (host.includes('trustedreviews')) return 'Trusted Reviews';
    if (host.includes('91mobiles')) return '91Mobiles';
    if (host.includes('smartprix')) return 'Smartprix';
    if (host.includes('techradar')) return 'TechRadar';
    if (host.includes('engadget')) return 'Engadget';
    return host.replace('www.', '');
  } catch {
    return 'Web Review';
  }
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
    const hasImages = $(el).find('img.review-image-tile, .review-image-tile-section img, [data-hook="review-image-tile"], img.cr-lightbox-image-thumbnail').length > 0;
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
    const hasImages = $(el).find('div._3n8fn2 img, img._3dqZ7d, img.q6WwK-').length > 0;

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
        const hasImages = card.find('img').length > 0;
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
async function queryDuckDuckGoResults(query, timeout = 8000) {
  const headers = {
    'User-Agent': getRandomUserAgent(),
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'en-IN,en-US;q=0.9,en;q=0.8',
  };

  // 1. DuckDuckGo HTML
  try {
    const ddgUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
    const response = await axios.get(ddgUrl, { headers, timeout: 5000 });
    const finalUrl = response.request?.res?.responseUrl || ddgUrl;

    if (response.data) {
      const $ = cheerio.load(response.data);
      const items = [];
      $('.result').each((_, el) => {
        const titleEl = $(el).find('.result__title a');
        const snippetEl = $(el).find('.result__snippet');
        const title = titleEl.text().trim();
        const href = titleEl.attr('href');
        const snippet = snippetEl.text().trim();
        if (title && snippet && href) {
          items.push({ title, href, snippet });
        }
      });
      logFetchDebug({
        stage: 'search:ddg-html',
        requestedUrl: ddgUrl,
        finalUrl,
        detectedPageType: detectDiagnosticPageType(response.data, finalUrl),
        reviewContainerCount: items.length,
        first200Chars: (items[0]?.snippet || $('body').text().replace(/\s+/g, ' ').trim()).slice(0, 200),
      });
      if (items.length > 0) {
        return items;
      }
    }
  } catch (err) {
    logFetchDebug({ stage: 'search:ddg-html', requestedUrl: `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, error: err.message });
  }

  // 2. DuckDuckGo Lite (Highly resilient, alternate rate limit bucket)
  try {
    const liteUrl = `https://lite.duckduckgo.com/lite/?q=${encodeURIComponent(query)}`;
    const response = await axios.get(liteUrl, { headers, timeout: 5000 });
    const finalUrl = response.request?.res?.responseUrl || liteUrl;

    if (response.data) {
      const $ = cheerio.load(response.data);
      const items = [];
      $('a.result-link').each((_, el) => {
        const title = $(el).text().trim();
        const href = $(el).attr('href');
        const snippet = $(el).closest('tr').next().find('.result-snippet').text().trim();
        if (title && href && snippet) {
          items.push({ title, href, snippet });
        }
      });
      logFetchDebug({
        stage: 'search:ddg-lite',
        requestedUrl: liteUrl,
        finalUrl,
        detectedPageType: detectDiagnosticPageType(response.data, finalUrl),
        reviewContainerCount: items.length,
        first200Chars: (items[0]?.snippet || $('body').text().replace(/\s+/g, ' ').trim()).slice(0, 200),
      });
      if (items.length > 0) {
        return items;
      }
    }
  } catch (err) {
    logFetchDebug({ stage: 'search:ddg-lite', requestedUrl: `https://lite.duckduckgo.com/lite/?q=${encodeURIComponent(query)}`, error: err.message });
  }

  // 3. Bing Search fallback
  try {
    const bingUrl = `https://www.bing.com/search?q=${encodeURIComponent(query)}&setlang=en-in`;
    const response = await axios.get(bingUrl, { headers, timeout: 5000 });
    const finalUrl = response.request?.res?.responseUrl || bingUrl;

    if (response.data) {
      const $ = cheerio.load(response.data);
      const items = [];
      $('.b_algo').each((_, el) => {
        const titleEl = $(el).find('h2 a');
        const snippetEl = $(el).find('.b_caption p, p');
        const title = titleEl.text().trim();
        const href = titleEl.attr('href');
        const snippet = snippetEl.first().text().trim();
        if (title && snippet && href) {
          items.push({ title, href, snippet });
        }
      });
      logFetchDebug({
        stage: 'search:bing',
        requestedUrl: bingUrl,
        finalUrl,
        detectedPageType: detectDiagnosticPageType(response.data, finalUrl),
        reviewContainerCount: items.length,
        first200Chars: (items[0]?.snippet || $('body').text().replace(/\s+/g, ' ').trim()).slice(0, 200),
      });
      if (items.length > 0) {
        return items;
      }
    }
  } catch (err) {
    logFetchDebug({ stage: 'search:bing', requestedUrl: `https://www.bing.com/search?q=${encodeURIComponent(query)}&setlang=en-in`, error: err.message });
  }

  // 4. Puppeteer fallback if browser is available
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
    await page.setDefaultNavigationTimeout(timeout);

    const ddgUrl = `https://duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
    await page.goto(ddgUrl, { waitUntil: 'domcontentloaded', timeout });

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
    const directType = detectPageType(htmlStr, finalUrl);
    logFetchDebug({
      stage: 'fetchHtml:direct',
      requestedUrl: normalizedUrl,
      finalUrl,
      detectedPageType: directType,
      reviewContainerCount: countDiagnosticReviewContainers(htmlStr, finalUrl),
      first200Chars: $ ? getVisibleBodyText($).slice(0, 200) : '',
    });

    // Only launch Puppeteer lazily when Axios returned blocked or a JS shell
    const needsBrowser =
      options.allowBrowser !== false &&
      (directType === 'blocked' || isJsShell(htmlStr, finalUrl));

    if (needsBrowser) {
      try {
        const bResult = await fetchPageWithBrowser(normalizedUrl, options);
        const $b = cheerio.load(bResult.html || '');
        const bType = detectPageType(bResult.html, bResult.finalUrl);
        logFetchDebug({
          stage: 'fetchHtml:puppeteer',
          requestedUrl: normalizedUrl,
          finalUrl: bResult.finalUrl,
          detectedPageType: bType,
          reviewContainerCount: countDiagnosticReviewContainers(bResult.html, bResult.finalUrl),
          first200Chars: getVisibleBodyText($b).slice(0, 200),
        });
        return bResult;
      } catch (pErr) {
        console.error(`[SCRAPER_ERROR] Lazy Puppeteer fallback failed for ${normalizedUrl}:`, pErr.message);
      }
    }

    return { html: response.data, htmlPages: [response.data], source: 'direct', finalUrl };
  } catch (directErr) {
    logFetchDebug({
      stage: 'fetchHtml:direct_error',
      requestedUrl: normalizedUrl,
      finalUrl: directErr.request?.res?.responseUrl || null,
      detectedPageType: 'error',
      reviewContainerCount: 0,
      first200Chars: directErr.message.slice(0, 200),
    });
    if (options.allowBrowser !== false) {
      try {
        const bResult = await fetchPageWithBrowser(normalizedUrl, options);
        const $b = cheerio.load(bResult.html || '');
        logFetchDebug({
          stage: 'fetchHtml:puppeteer',
          requestedUrl: normalizedUrl,
          finalUrl: bResult.finalUrl,
          detectedPageType: detectPageType(bResult.html, bResult.finalUrl),
          reviewContainerCount: countDiagnosticReviewContainers(bResult.html, bResult.finalUrl),
          first200Chars: getVisibleBodyText($b).slice(0, 200),
        });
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

function extractJsonLdProductName($) {
  let found = '';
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
        if (item && item['@type'] === 'Product' && item.name) {
          found = String(item.name).trim();
          break;
        }
      }
    } catch {}
  });
  return found;
}

function extractListingTitle($, fallbackTitle = '') {
  const ogTitle = $('meta[property="og:title"]').attr('content') || '';
  const h1Title =
    $('#productTitle').first().text().trim() ||
    $('span.VU-ZEz').first().text().trim() ||
    $('h1').first().text().trim();
  const jsonLdName = extractJsonLdProductName($);

  const candidates = [ogTitle, h1Title, jsonLdName, fallbackTitle];
  for (const cand of candidates) {
    const cleaned = cleanListingTitle(cand);
    if (cleaned && cleaned.length >= 3 && !/^reviews$/i.test(cleaned)) {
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
  'glass', 'strap', 'band', 'skin', 'pouch', 'sleeve', 'stand', 'holder',
  'earpad', 'earpads', 'cushion', 'cushions', 'keycap', 'keycaps',
  'mat', 'mats', 'bumper', 'toy', 'diecast',
];
const STRICT_TIER_WORDS = ['ultra', 'fe'];
const CONDITIONAL_TIER_WORDS = ['plus', 'pro', 'max', 'mini', 'lite', 'fold', 'flip', 'air'];
const PRIMARY_PRODUCT_WORDS = /\b(?:laptop|macbook|notebook|ultrabook|headphone|headphones|headset|earbuds|earphones|keyboard|mouse|smartphone|phone|tablet|monitor|dash\s?cam|dashcam|camera|speaker|tv|television|car)\b/i;

function isAccessoryListing(qLower, titleLower) {
  const queryHasAccessory = ACCESSORY_WORDS.some((w) => new RegExp(`\\b${w}\\b`, 'i').test(qLower));
  if (queryHasAccessory) return false;

  // Reject explicit "<accessory> ... for / fits <device>" listings (e.g., "Silicone Case for S24", "Earpads for XM5")
  const explicitForPattern = new RegExp(
    `\\b(?:${ACCESSORY_WORDS.join('|')})\\b[^.]{0,40}\\b(?:for|compatible with|fits)\\b`,
    'i'
  );
  if (explicitForPattern.test(titleLower)) {
    return true;
  }

  // Strip in-box bundled suffix clauses like "with Carrying Case", "with Type-C Cable", "(USB-C Charger Adapter)"
  const primarySubject = titleLower
    .replace(/\b(?:with|including|includes|featuring)\b[\s\S]*$/i, '')
    .replace(/[,(][^()]*(?:charger|adapter|cable|carrying case|pouch)[^()]*\)?$/i, '')
    .trim();

  // If the leading product subject clearly names a core product (e.g., laptop/headphones/keyboard) BEFORE an accessory word
  // and isn't a "<product> cover/case/stand", allow bundled accessory terms
  const subjectWords = primarySubject.split(/\s+/).slice(0, 8).join(' ');
  const hasPrimaryProduct = PRIMARY_PRODUCT_WORDS.test(subjectWords);

  return ACCESSORY_WORDS.some((w) => {
    if (!new RegExp(`\\b${w}\\b`, 'i').test(primarySubject)) return false;
    // Always reject covers/cases/sleeves/holders/stands/earpads/keycaps/toys/mats if not queried
    if (['case', 'cover', 'protector', 'tempered', 'glass', 'strap', 'skin', 'pouch', 'sleeve', 'stand', 'holder', 'earpad', 'earpads', 'cushion', 'cushions', 'keycap', 'keycaps', 'mat', 'mats', 'bumper', 'toy', 'diecast'].includes(w)) {
      return true;
    }
    // For charger/cable/adapter/band: reject unless primary subject clearly names a non-accessory main device (e.g. laptop)
    return !hasPrimaryProduct;
  });
}

function matchesCandidateTitle(query = '', candidateTitle = '', candidateUrl = '') {
  const cleanedCandidate = cleanListingTitle(candidateTitle);
  const qLower = String(query || '').toLowerCase();
  const titleLower = cleanedCandidate.toLowerCase();
  const target = `${cleanedCandidate} ${candidateUrl}`.toLowerCase();
  const targetCompact = target.replace(/[\s_-]+/g, '');

  if (isAccessoryListing(qLower, titleLower)) {
    return false;
  }

  // Always reject mismatched Ultra / FE variants unless requested
  for (const vw of STRICT_TIER_WORDS) {
    const qHas = new RegExp(`\\b${vw}\\b`, 'i').test(qLower);
    const tHas = new RegExp(`\\b${vw}\\b`, 'i').test(titleLower);
    if (tHas && !qHas) {
      return false;
    }
  }

  // Extract alphanumeric tokens (especially model numbers like s24, 15, 18, xm5, k2)
  const tokens = qLower.match(/[a-z0-9]+/g) || [];
  const significant = tokens.filter((t) => t.length >= 2 && !['for', 'the', 'and', 'with', 'buy'].includes(t));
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
      const tHas = new RegExp(`\\b${vw}\\b`, 'i').test(titleLower);
      if (tHas && !qHas) {
        return false;
      }
    }
  }

  // Every numeric/alphanumeric model token (contains a digit) MUST appear in candidate (hyphen/space tolerant)
  const modelTokens = tokens.filter((t) => /\d/.test(t));
  for (const mt of modelTokens) {
    const regexMatch = new RegExp(`\\b${mt}\\b`, 'i').test(target);
    const compactMatch = targetCompact.includes(mt);
    if (!regexMatch && !compactMatch) {
      return false;
    }
  }

  // Combine consecutive non-digit words check so at least core brand/product terms appear
  const brandTokens = significant.filter((t) => !/\d/.test(t));
  if (brandTokens.length > 0 && !brandTokens.some((bt) => target.includes(bt))) {
    return false;
  }

  return true;
}

// -------------------------------------------------------------
// Amazon Scraper: Discovery -> Canonical ASIN -> DOM Review Containers Only
// -------------------------------------------------------------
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

    // Step 1: Direct Amazon search -> DuckDuckGo/Bing fallback whenever no verified listing resolved
    try {
      const { html } = await fetchHtml(searchFallbackUrl, {
        timeout: 14000,
        skipScroll: true,
        waitForSelector: '[data-component-type="s-search-result"], div.s-result-item[data-asin]',
      });
      const $ = cheerio.load(html);
      const cards = $('[data-component-type="s-search-result"], div.s-result-item[data-asin]');
      cards.each((_, el) => {
        if (meta.hasVerifiedListing) return;
        const asin = ($(el).attr('data-asin') || '').trim().toUpperCase();
        const title = cleanListingTitle(
          extractNodeTextWithSpaces($, $(el).find('h2')) ||
          $(el).find('a.a-link-normal span.a-text-normal').first().text()
        );
        const candidateUrl = asin ? `https://www.amazon.in/dp/${asin}` : '';
        if (asin && /^[A-Z0-9]{10}$/.test(asin) && matchesCandidateTitle(productName, title, candidateUrl)) {
          meta.hasVerifiedListing = true;
          meta.listingId = asin;
          meta.listingUrl = candidateUrl;
          meta.pageTitle = title || null;
        }
      });
    } catch (searchErr) {
      console.log(`Amazon direct search note (${searchFallbackUrl}): ${searchErr.message}`);
    }

    if (!meta.hasVerifiedListing) {
      const searchResults = await queryDuckDuckGoResults(`site:amazon.in ${searchTerms}`);
      for (const item of searchResults) {
        const decoded = decodeDdgUrl(item.href);
        if (isDisallowedReviewSourceUrl(decoded)) continue;
        const clean = canonicalizeAmazonUrl(decoded, productName);
        const asin = extractAmazonAsin(clean);
        if (asin && matchesCandidateTitle(productName, item.title, clean)) {
          meta.hasVerifiedListing = true;
          meta.listingId = asin;
          meta.listingUrl = `https://www.amazon.in/dp/${asin}`;
          meta.pageTitle = cleanListingTitle(item.title) || null;
          break;
        }
      }
    }

    if (!meta.hasVerifiedListing || !meta.listingId) {
      return { reviews: [], meta };
    }

    let reviews = [];
    let sawBlocked = false;
    const reviewUrlsToTry = [
      `https://www.amazon.in/product-reviews/${meta.listingId}/ref=cm_cr_dp_d_show_all_btm?reviewerType=all_reviews&pageNumber=1`,
      `https://www.amazon.in/dp/${meta.listingId}`,
    ];

    // Step 2: Fetch & parse strictly from DOM review containers after Page-Type Gate
    for (const targetUrl of reviewUrlsToTry) {
      if (reviews.length >= 10) break;
      try {
        const { html, htmlPages, finalUrl } = await fetchHtml(targetUrl, {
          timeout: 15000,
          waitForSelector: '[data-hook="review"], [id^="customer_review-"], #productTitle',
        });
        const pageType = detectPageType(html, finalUrl || targetUrl);

        if (pageType === 'blocked') {
          sawBlocked = true;
          continue;
        }
        if (pageType !== 'reviews' && pageType !== 'product') {
          continue;
        }

        const $ = cheerio.load(html);
        const domTitle = extractListingTitle($, meta.pageTitle || '');
        if (domTitle) {
          if (!matchesCandidateTitle(productName, domTitle, finalUrl || targetUrl)) {
            continue;
          }
          meta.pageTitle = domTitle;
        }

        const pages = Array.isArray(htmlPages) && htmlPages.length > 0 ? htmlPages : [html];
        for (const pageHtml of pages) {
          const domReviews = parseAmazonReviewsFromHtml(pageHtml, meta.listingUrl, {
            finalUrl: finalUrl || targetUrl,
            pageType,
            listingId: meta.listingId,
          });
          if (domReviews.length > 0) {
            if (pageType === 'reviews') {
              meta.listingUrl = targetUrl;
            }
            reviews = [...reviews, ...domReviews];
          }
        }
      } catch (domErr) {
        console.log(`Amazon DOM fetch note (${targetUrl}): ${domErr.message}`);
      }
    }

    const filtered = filterVerifiedCustomerReviewsWithStats(reviews);
    reviews = filtered.reviews;
    meta.skippedNonEnglish = filtered.skippedNonEnglish;
    meta.status = reviews.length > 0 ? 'ok' : sawBlocked ? 'blocked' : 'not_found';
    console.log(`Amazon India: Found ${reviews.length} genuine DOM reviews (status: ${meta.status}, skippedNonEnglish: ${meta.skippedNonEnglish})`);
    return { reviews, meta };
  } catch (error) {
    console.error('Amazon search error:', error.message);
    meta.status = 'error';
    return { reviews: [], meta };
  }
}

async function scrapeAmazonReviews(productName) {
  const { reviews } = await scrapeAmazonPlatform(productName);
  return reviews;
}

async function scrapeAmazonReviewsFromUrl(url) {
  try {
    const cleanUrl = canonicalizeAmazonUrl(url);
    const asin = extractAmazonAsin(cleanUrl);
    if (!asin) return [];

    let reviews = [];
    const reviewUrlsToTry = [
      `https://www.amazon.in/product-reviews/${asin}/ref=cm_cr_dp_d_show_all_btm?reviewerType=all_reviews&pageNumber=1`,
      cleanUrl,
    ];
    for (const targetUrl of reviewUrlsToTry) {
      if (reviews.length >= 10) break;
      try {
        const { html, htmlPages, finalUrl } = await fetchHtml(targetUrl, {
          timeout: 15000,
          waitForSelector: '[data-hook="review"], [id^="customer_review-"], #productTitle',
        });
        const pageType = detectPageType(html, finalUrl || targetUrl);
        if (pageType !== 'reviews' && pageType !== 'product') continue;
        const pages = Array.isArray(htmlPages) && htmlPages.length > 0 ? htmlPages : [html];
        for (const pageHtml of pages) {
          const domReviews = parseAmazonReviewsFromHtml(pageHtml, cleanUrl, {
            finalUrl: finalUrl || targetUrl,
            pageType,
            listingId: asin,
          });
          if (domReviews.length > 0) {
            reviews = [...reviews, ...domReviews];
          }
        }
      } catch {}
    }

    return filterVerifiedCustomerReviews(reviews);
  } catch (error) {
    console.error('Amazon URL scraping error:', error.message);
    return [];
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

    // Step 1: Direct Flipkart search -> DuckDuckGo/Bing fallback whenever no verified listing resolved
    try {
      const { html } = await fetchHtml(searchFallbackUrl, {
        timeout: 14000,
        skipScroll: true,
        waitForSelector: 'a[href*="/p/"]',
      });
      const $ = cheerio.load(html);
      const fkLinks = $('a[href*="/p/"]');
      fkLinks.each((_, el) => {
        if (meta.hasVerifiedListing) return;
        const href = $(el).attr('href');
        const cardContainer = $(el).closest('[data-id], div.cPHDOP, div._1AtVbE, div._75nlfW, div.tUxRFH');
        const rawCandidateTitle =
          extractNodeTextWithSpaces($, $(el)) ||
          $(el).attr('title') ||
          $(el).find('img').attr('alt') ||
          cardContainer.find('a[title], div.KzDlHZ, div._4rR01T, a.s1Q9rs, a.wjcEIp, a.WKTcLC, a.IRpwTa').first().text() ||
          extractNodeTextWithSpaces($, $(el).parent().parent()) ||
          '';
        const title = cleanListingTitle(rawCandidateTitle);
        if (!href || title.length < 4) return;
        const fullHref = href.startsWith('http') ? href : `https://www.flipkart.com${href}`;
        const clean = canonicalizeFlipkartUrl(fullHref, productName);
        const pid = extractFlipkartPid(clean);
        if (clean.includes('/p/') && pid && matchesCandidateTitle(productName, title, clean)) {
          meta.hasVerifiedListing = true;
          meta.listingId = pid;
          meta.listingUrl = clean;
          meta.pageTitle = title || null;
        }
      });
    } catch (fkSearchErr) {
      console.log(`Flipkart direct search note (${searchFallbackUrl}): ${fkSearchErr.message}`);
    }

    if (!meta.hasVerifiedListing) {
      const searchResults = await queryDuckDuckGoResults(`site:flipkart.com ${searchTerms}`);
      for (const item of searchResults) {
        const decoded = decodeDdgUrl(item.href);
        if (isDisallowedReviewSourceUrl(decoded)) continue;
        const clean = canonicalizeFlipkartUrl(decoded, productName);
        const pid = extractFlipkartPid(clean);
        if (clean.includes('/p/') && pid && matchesCandidateTitle(productName, item.title, clean)) {
          meta.hasVerifiedListing = true;
          meta.listingId = pid;
          meta.listingUrl = clean;
          meta.pageTitle = cleanListingTitle(item.title) || null;
          break;
        }
      }
    }

    if (!meta.hasVerifiedListing || !meta.listingId) {
      return { reviews: [], meta };
    }

    let reviews = [];
    let sawBlocked = false;
    const pagesToTry = [
      meta.listingUrl.replace(/\/p\//, '/product-reviews/'),
      meta.listingUrl,
    ];

    for (const targetUrl of pagesToTry) {
      if (reviews.length >= 10) break;
      try {
        const { html, htmlPages, finalUrl } = await fetchHtml(targetUrl, {
          timeout: 15000,
          waitForSelector: 'div.EPC-Eu, div._16PBlr, div._2wzgFH, div._27M-vq, div.col.EPCmJX, div.cPHDOP div.RcXBOT, span.VU-ZEz, h1',
          waitForText: ['Verified Purchase', 'Certified Buyer'],
          nextPageSelector: 'a._1LKTO3:last-child, a._9QVEpD:last-child',
        });
        const pageType = detectPageType(html, finalUrl || targetUrl);

        if (pageType === 'blocked') {
          sawBlocked = true;
          continue;
        }
        if (pageType !== 'reviews' && pageType !== 'product') {
          continue;
        }

        const $ = cheerio.load(html);
        const domTitle = extractListingTitle($, meta.pageTitle || '');
        if (domTitle) {
          if (!matchesCandidateTitle(productName, domTitle, finalUrl || targetUrl)) {
            continue;
          }
          meta.pageTitle = domTitle;
        }

        const pages = Array.isArray(htmlPages) && htmlPages.length > 0 ? htmlPages : [html];
        for (const pageHtml of pages) {
          const domReviews = parseFlipkartReviewsFromHtml(pageHtml, meta.listingUrl, {
            finalUrl: finalUrl || targetUrl,
            pageType,
            listingId: meta.listingId,
          });
          if (domReviews.length > 0) {
            if (pageType === 'reviews') {
              meta.listingUrl = targetUrl;
            }
            reviews = [...reviews, ...domReviews];
          }
        }
      } catch (domErr) {
        console.log(`Flipkart DOM fetch note (${targetUrl}): ${domErr.message}`);
      }
    }

    const filtered = filterVerifiedCustomerReviewsWithStats(reviews);
    reviews = filtered.reviews;
    meta.skippedNonEnglish = filtered.skippedNonEnglish;
    meta.status = reviews.length > 0 ? 'ok' : sawBlocked ? 'blocked' : 'not_found';
    console.log(`Flipkart: Found ${reviews.length} genuine DOM reviews (status: ${meta.status}, skippedNonEnglish: ${meta.skippedNonEnglish})`);
    return { reviews, meta };
  } catch (error) {
    console.error('Flipkart search error:', error.message);
    meta.status = 'error';
    return { reviews: [], meta };
  }
}

async function scrapeFlipkartReviews(productName) {
  const { reviews } = await scrapeFlipkartPlatform(productName);
  return reviews;
}

async function scrapeFlipkartReviewsFromUrl(url) {
  try {
    const cleanUrl = canonicalizeFlipkartUrl(url);
    const pid = extractFlipkartPid(cleanUrl);
    if (!cleanUrl.includes('/p/') || !pid) return [];

    let reviews = [];
    const pagesToTry = [
      cleanUrl.replace(/\/p\//, '/product-reviews/'),
      cleanUrl,
    ];

    for (const targetUrl of pagesToTry) {
      if (reviews.length >= 10) break;
      try {
        const { html, htmlPages, finalUrl } = await fetchHtml(targetUrl, {
          timeout: 15000,
          waitForSelector: 'div.EPC-Eu, div._16PBlr, div._2wzgFH, div._27M-vq, div.col.EPCmJX, div.cPHDOP div.RcXBOT, span.VU-ZEz, h1',
          waitForText: ['Verified Purchase', 'Certified Buyer'],
          nextPageSelector: 'a._1LKTO3:last-child, a._9QVEpD:last-child',
        });
        const pageType = detectPageType(html, finalUrl || targetUrl);
        if (pageType !== 'reviews' && pageType !== 'product') continue;
        const pages = Array.isArray(htmlPages) && htmlPages.length > 0 ? htmlPages : [html];
        for (const pageHtml of pages) {
          const domReviews = parseFlipkartReviewsFromHtml(pageHtml, cleanUrl, {
            finalUrl: finalUrl || targetUrl,
            pageType,
            listingId: pid,
          });
          if (domReviews.length > 0) {
            reviews = [...reviews, ...domReviews];
          }
        }
      } catch {}
    }

    return filterVerifiedCustomerReviews(reviews);
  } catch (error) {
    console.error('Flipkart URL scraping error:', error.message);
    return [];
  }
}

// -------------------------------------------------------------
// Generic Store URL Handler (Amazon/Flipkart only; Google/editorial path removed)
// -------------------------------------------------------------
async function scrapeGenericReviewsFromUrl(productUrl) {
  try {
    const productName = await extractProductNameFromUrl(productUrl);
    return { productName, reviews: [], editorialOpinions: [] };
  } catch (error) {
    console.error('Generic URL scraping error:', error.message);
    return { productName: 'Unknown Product', reviews: [], editorialOpinions: [] };
  }
}

module.exports = {
  fetchHtml,
  cleanReviewText,
  cleanListingTitle,
  extractProductNameFromUrl,
  decodeDdgUrl,
  detectPageType,
  isDisallowedReviewSourceUrl,
  isEditorialDomain,
  hasValidProvenance,
  normalizeReviewText,
  dedupeReviews,
  isEnglishReview,
  filterVerifiedCustomerReviews,
  filterVerifiedCustomerReviewsWithStats,
  countPositiveReviewSignals,
  matchesCandidateTitle,
  extractAmazonAsin,
  extractFlipkartPid,
  isValidCustomerReview,
  isValidReviewSentence,
  detectReviewImages,
  getPlatformFromUrl,
  canonicalizeAmazonUrl,
  canonicalizeFlipkartUrl,
  parseAmazonReviewsFromHtml,
  parseFlipkartReviewsFromHtml,
  scrapeAmazonPlatform,
  scrapeFlipkartPlatform,
  scrapeAmazonReviews,
  scrapeAmazonReviewsFromUrl,
  scrapeFlipkartReviews,
  scrapeFlipkartReviewsFromUrl,
  scrapeGenericReviewsFromUrl,
};
