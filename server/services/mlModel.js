// server/services/mlModel.js
// On-device Machine Learning Model for Customer Feedback Analysis
// Uses Supervised Naive Bayes Classifier + Aspect-Based Sentiment Analysis (ABSA) + TF-IDF
const natural = require('natural');
const Sentiment = require('sentiment');

const sentimentLexicon = new Sentiment();
const tokenizer = new natural.SentenceTokenizer();
const wordTokenizer = new natural.WordTokenizer();

// -------------------------------------------------------------
// Sentence-Level Quality Filter: Rejects URL fragments, Ads & Spam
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
// 1. Train Naive Bayes Classifier on Customer Feedback Corpus
// -------------------------------------------------------------
let bayesClassifier = null;

function trainClassifier() {
  const classifier = new natural.BayesClassifier();

  // Positive customer feedback training samples across headphones, laptops, keyboards, cars, phones
  const positiveTraining = [
    'absolutely love this product works amazingly well',
    'best purchase I have made in a long time excellent quality',
    'fantastic battery life lasts easily through the day',
    'super fast performance smooth experience no lag whatsoever',
    'camera quality is outstanding takes crisp and vibrant pictures',
    'great value for money highly recommended to everyone',
    'premium build quality feels sturdy and well designed in hand',
    'display is gorgeous bright colors and smooth refresh rate',
    'fast delivery arrived in perfect condition well packaged',
    'exceeded all my expectations top notch experience',
    'sound quality is crisp and clear bass is punchy active noise cancellation works great',
    'very comfortable earcups lightweight headband can wear for hours',
    'typing feel is tactile responsive mechanical switches solid aluminum deck',
    'smooth engine pickup great highway mileage comfortable suspension',
    'very satisfied with the customer service and warranty support',
    'software is clean responsive and easy to navigate',
    'lightweight sleek design looks beautiful',
    'charges extremely quickly highly reliable and quiet thermal cooling',
    'worth every single penny best in this price segment',
    'impressive durability works like a charm no complaints whatsoever',
  ];

  // Negative customer feedback training samples
  const negativeTraining = [
    'terrible product stopped working after just a few days',
    'horrible battery life drains very quickly even on standby',
    'overheats terribly during normal use loud fan noise very uncomfortable',
    'screen cracked easily poor build quality cheap materials',
    'extremely disappointed with this purchase waste of money',
    'very slow performance lags constantly and freezes up',
    'camera is blurry and grainy poor low light performance',
    'sound is muddy weak bass and microphone picks up background noise',
    'keys started double typing chattering after two weeks stiff uncomfortable fit',
    'poor fuel mileage harsh suspension rattling dashboard noise',
    'customer support was completely unhelpful refusing refund',
    'arrived damaged box was crushed and item had scratches',
    'overpriced for what it offers much better alternatives available',
    'defective unit speaker stopped working within a week',
    'bluetooth keeps disconnecting stuttering connection issues',
    'charging port is loose and fails to charge reliably',
    'not worth the price definitely would not recommend',
    'poor quality control feels flimsy and fragile',
    'heating issues and terrible lag while doing basic tasks',
    'total waste of money regret buying this completely',
  ];

  // Neutral / Mixed customer feedback training samples
  const neutralTraining = [
    'average product nothing special works as advertised',
    'okay for the price has both pros and cons',
    'decent quality but battery could be better',
    'acceptable build quality meets basic expectations',
    'standard performance neither too fast nor too slow',
    'camera is okay in daylight but average at night',
    'fair value for money depends on your specific use case',
    'sound is balanced and keys are decent with minor flaws',
    'ride comfort is acceptable but infotainment feels dated',
    'mixed feelings performance is good but battery life is mediocre',
    'delivery was on time product is satisfactory',
    'decent alternative if you are on a tight budget',
  ];

  positiveTraining.forEach((text) => classifier.addDocument(text, 'positive'));
  negativeTraining.forEach((text) => classifier.addDocument(text, 'negative'));
  neutralTraining.forEach((text) => classifier.addDocument(text, 'neutral'));

  classifier.train();
  return classifier;
}

// Initialize classifier once
try {
  bayesClassifier = trainClassifier();
  console.log('✓ On-Device Naive Bayes ML Classifier trained and ready');
} catch (err) {
  console.error('Error training Naive Bayes Classifier:', err.message);
}

const DOMAIN_SENTIMENT_EXTRAS = {
  crisp: 2,
  punchy: 2,
  tactile: 2,
  responsive: 2,
  planted: 2,
  surgical: 2,
  ergonomic: 2,
  sturdy: 2,
  reliable: 2,
  smooth: 2,
  quiet: 2,
  spacious: 2,
  balanced: 1,
  lightweight: 1,
  uncomfortable: -2,
  overheats: -3,
  overheating: -3,
  heating: -2,
  laggy: -3,
  stutter: -2,
  stuttering: -2,
  muddy: -2,
  muffled: -2,
  misfire: -2,
  misfires: -2,
  rattle: -2,
  rattling: -2,
  chattering: -2,
  cramped: -2,
  blurry: -2,
  grainy: -2,
  disconnects: -2,
  disconnecting: -2,
  flimsy: -2,
  drains: -2,
  harsh: -2,
  bulky: -1,
};

let posTagger = null;
try {
  const lexicon = new natural.Lexicon('EN', 'NN', 'NNP');
  const rules = new natural.RuleSet('EN');
  posTagger = new natural.BrillPOSTagger(lexicon, rules);
} catch {
  posTagger = null;
}

// -------------------------------------------------------------
// 2. Product-Feature Verification & Dynamic Aspect Extraction
// Extracts genuine features/components belonging to the product category
// -------------------------------------------------------------
const NON_ASPECT_NOUNS = new Set([
  'product', 'products', 'item', 'items', 'unit', 'units', 'device', 'devices',
  'gadget', 'gadgets', 'thing', 'things', 'stuff', 'lot', 'lots', 'bit', 'way',
  'time', 'times', 'day', 'days', 'week', 'weeks', 'month', 'months', 'year', 'years',
  'hour', 'hours', 'minute', 'minutes', 'today', 'yesterday', 'morning', 'evening', 'night',
  'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
  'first', 'second', 'third', 'last', 'next', 'limit', 'limits', 'battle', 'thanks', 'thank',
  'purchase', 'order', 'review', 'reviews', 'buyer', 'buyers', 'user', 'users',
  'customer', 'customers', 'people', 'person', 'someone', 'everyone', 'anyone',
  'everything', 'nothing', 'something', 'friend', 'friends', 'man', 'woman', 'guy', 'guys',
  'issue', 'issues', 'problem', 'problems', 'flaw', 'flaws', 'complaint', 'complaints',
  'experience', 'reason', 'reasons', 'part', 'parts', 'aspect', 'aspects', 'feature', 'features',
  'quality', 'option', 'options', 'choice', 'alternative', 'alternatives', 'segment', 'level',
  'type', 'kind', 'sort', 'side', 'top', 'end', 'start', 'point', 'case', 'fact', 'number',
  'brand', 'company', 'seller', 'thought', 'thoughts', 'idea', 'claim', 'claims', 'comparison',
  'amazon', 'flipkart', 'store', 'india', 'spain', 'home', 'office', 'work', 'use', 'usage',
  'excel', 'file', 'files', 'sheet', 'sheets', 'youtube', 'shorts', 'channel', 'video',
  'pros', 'cons', 'verdict', 'summary', 'stars', 'star', 'rating', 'ratings',
  'phone', 'phones', 'smartphone', 'smartphones', 'mobile', 'mobiles', 'handset',
  'mouse', 'mice', 'tablet', 'tablets', 'ipad', 'pad', 'monitor', 'monitors',
  'router', 'trimmer', 'blender', 'printer', 'tv', 'dashcam', 'chair', 'table', 'desk',
  'headphone', 'headphones', 'headset', 'headsets', 'earbud', 'earbuds', 'earphone', 'earphones',
  'laptop', 'laptops', 'notebook', 'notebooks', 'macbook', 'computer', 'pc', 'keyboard', 'keyboards',
  'car', 'cars', 'vehicle', 'vehicles', 'bike', 'bikes', 'scooter', 'watch', 'watches', 'smartwatch',
  'money', 'rupees', 'dollars', 'bucks', 'rs', 'inr', 'usd',
  'good', 'great', 'best', 'worst', 'bad', 'poor', 'nice', 'awesome', 'fine', 'excellent',
  'airplane', 'cabin', 'flight', 'flights', 'roar', 'weather', 'session', 'sessions',
  'bump', 'bumps', 'pothole', 'potholes', 'rain', 'cold',
  'courier', 'bag', 'room', 'hand', 'hands', 'ear', 'ears', 'life', 'thumb',
  'blocks', 'feels', 'works', 'lasts', 'inspires', 'takes', 'makes', 'keeps', 'looks', 'runs',
  'rumour', 'rumours', 'rumor', 'rumors', 'confidence', 'pbt', 'c',
]);

const HARDWARE_ACRONYMS = new Set([
  'anc', 'enc', 'dpi', 'usb', 'hdr', 'oled', 'lcd', 'ram', 'ssd', 'cpu', 'gpu', 'gps', 'abs', 'fps', 'rgb', 'led', 'bt',
]);

const BIGRAM_SECOND_WHITELIST = new Set([
  'quality', 'life', 'backup', 'management', 'comfort', 'speed', 'pickup', 'clearance',
  'controls', 'cancellation', 'wheel', 'scroll', 'scrolling', 'charging', 'clicks', 'buttons',
  'switches', 'tracking', 'sensor', 'feel', 'refinement', 'mileage', 'screen', 'isolation', 'mode',
]);

const ADJ_ASPECT_MODIFIERS = new Set([
  'noise', 'active', 'fast', 'quick', 'wireless', 'mechanical', 'linear', 'tactile',
  'low', 'high', 'thermal', 'ground', 'touch', 'audio', 'video', 'build', 'sound',
  'battery', 'display', 'screen', 'charging', 'fuel', 'ride', 'voice', 'call',
  'horizontal', 'vertical', 'scroll', 'silent', 'side', 'power', 'type-c', 'usb-c',
  'highway', 'infotainment', 'engine', 'ergonomic', 'typing',
]);

// Head nouns that genuinely represent hardware/product features, components, or service attributes
const FEATURE_HEAD_NOUNS = new Set([
  'battery', 'life', 'backup', 'charging', 'power', 'management',
  'wheel', 'scroll', 'scrolling', 'sensor', 'dpi', 'tracking', 'glide', 'feet', 'skates',
  'switch', 'switches', 'keycap', 'keycaps', 'key', 'keys', 'button', 'buttons', 'click', 'clicks',
  'trackpad', 'touchpad', 'joystick', 'knob', 'crown',
  'sound', 'audio', 'bass', 'treble', 'vocals', 'anc', 'cancellation', 'isolation', 'mic', 'microphone',
  'speaker', 'speakers', 'loudness', 'volume',
  'display', 'screen', 'panel', 'brightness', 'resolution', 'refresh', 'colors', 'contrast',
  'camera', 'lens', 'autofocus', 'stabilization', 'photos', 'recording',
  'build', 'design', 'ergonomics', 'comfort', 'fit', 'grip', 'weight', 'size', 'finish',
  'material', 'materials', 'durability', 'hinge', 'portability',
  'port', 'ports', 'cable', 'dongle', 'connectivity', 'bluetooth', 'wifi', 'pairing', 'multipoint',
  'latency', 'lag', 'performance', 'speed', 'processor', 'chip', 'ram', 'memory', 'storage', 'ssd',
  'thermals', 'heating', 'cooling', 'fan', 'software', 'app', 'drivers', 'driver', 'firmware', 'macros',
  'backlight', 'backlighting', 'rgb', 'lighting',
  'engine', 'refinement', 'pickup', 'mileage', 'suspension', 'brakes', 'tyres', 'steering',
  'gearbox', 'clutch', 'infotainment', 'clearance', 'seat', 'seats', 'headrest',
  'earcups', 'earpads', 'headband', 'strap', 'band', 'bezel', 'stand', 'mount', 'suction', 'filter',
  'motor', 'blades', 'price', 'value', 'delivery', 'packaging', 'warranty', 'support', 'service',
]);

const ASPECT_ALIAS_MAP = new Map([
  ['anc', 'noise cancellation'],
  ['cancellation', 'noise cancellation'],
  ['noise canceling', 'noise cancellation'],
  ['noise cancelling', 'noise cancellation'],
  ['active noise', 'noise cancellation'],
  ['active noise cancellation', 'noise cancellation'],
  ['isolation', 'noise isolation'],
  ['mic', 'microphone'],
  ['microphones', 'microphone'],
  ['sound', 'sound quality'],
  ['audio', 'sound quality'],
  ['audio quality', 'sound quality'],
  ['battery', 'battery life'],
  ['batteries', 'battery life'],
  ['battery backup', 'battery life'],
  ['power', 'power management'],
  ['power management', 'power management'],
  ['power saving', 'power management'],
  ['charging speed', 'charging'],
  ['fast charging', 'charging'],
  ['wireless charging', 'charging'],
  ['type-c charging', 'charging'],
  ['type c charging', 'charging'],
  ['usb-c charging', 'charging'],
  ['charger', 'charging'],
  ['scroll', 'scroll wheel'],
  ['scrolling', 'scroll wheel'],
  ['scroll wheel', 'scroll wheel'],
  ['horizontal scroll', 'scroll wheel'],
  ['horizontal scroll wheel', 'scroll wheel'],
  ['vertical scroll', 'scroll wheel'],
  ['vertical scrolling', 'scroll wheel'],
  ['click', 'buttons & clicks'],
  ['clicks', 'buttons & clicks'],
  ['silent clicks', 'buttons & clicks'],
  ['button', 'buttons & clicks'],
  ['buttons', 'buttons & clicks'],
  ['side buttons', 'buttons & clicks'],
  ['dpi', 'sensor & dpi'],
  ['sensor', 'sensor & dpi'],
  ['tracking', 'sensor & dpi'],
  ['glide', 'glide & feet'],
  ['feet', 'glide & feet'],
  ['skates', 'glide & feet'],
  ['grip', 'comfort & ergonomics'],
  ['ergonomic', 'comfort & ergonomics'],
  ['ergonomics', 'comfort & ergonomics'],
  ['bluetooth', 'connectivity'],
  ['wireless', 'connectivity'],
  ['dongle', 'connectivity'],
  ['pairing', 'connectivity'],
  ['connection', 'connectivity'],
  ['connectivity', 'connectivity'],
  ['multipoint', 'connectivity'],
  ['build', 'build quality'],
  ['earcup', 'earcups'],
  ['earpad', 'earpads'],
  ['ear pads', 'earpads'],
  ['ear cushions', 'earpads'],
  ['keycap', 'keycaps'],
  ['switch', 'switches'],
  ['backlight', 'backlighting'],
  ['rgb', 'backlighting'],
  ['price', 'price & value'],
  ['pricing', 'price & value'],
  ['value', 'price & value'],
  ['value money', 'price & value'],
  ['value for money', 'price & value'],
  ['comfort', 'comfort & fit'],
  ['comfortable', 'comfort & fit'],
  ['fit', 'comfort & fit'],
  ['heat', 'thermals & heating'],
  ['heating', 'thermals & heating'],
  ['overheating', 'thermals & heating'],
  ['thermal', 'thermals & heating'],
  ['thermals', 'thermals & heating'],
  ['brake', 'brakes'],
  ['tyre', 'tyres'],
  ['tire', 'tyres'],
  ['pictures', 'camera & photos'],
  ['photos', 'camera & photos'],
  ['photo', 'camera & photos'],
  ['cameras', 'camera & photos'],
  ['camera', 'camera & photos'],
  ['screen', 'display & screen'],
  ['display', 'display & screen'],
  ['delivery', 'delivery & support'],
  ['packaging', 'delivery & support'],
  ['warranty', 'delivery & support'],
  ['customer service', 'delivery & support'],
]);

const COMPOUND_FEATURE_PHRASES = [
  'horizontal scroll wheel',
  'horizontal scroll',
  'vertical scrolling',
  'vertical scroll',
  'scroll wheel',
  'type-c charging',
  'type c charging',
  'usb-c charging',
  'fast charging',
  'wireless charging',
  'power management',
  'battery backup',
  'battery life',
  'active noise cancellation',
  'noise cancellation',
  'noise cancelling',
  'noise isolation',
  'mechanical switches',
  'typing feel',
  'build quality',
  'sound quality',
  'value for money',
  'highway mileage',
  'engine refinement',
  'infotainment screen',
  'ground clearance',
  'side buttons',
  'silent clicks',
  'customer service',
];

const CATEGORY_SIGNALS = {
  mouse: ['mouse', 'mice', 'scroll wheel', 'horizontal scroll', 'vertical scrolling', 'dpi', 'mousepad'],
  keyboard: ['keyboard', 'keycaps', 'keycap', 'mechanical switches', 'gasket', 'tkl', 'tenkeyless', 'typing feel'],
  audio: ['headphone', 'headphones', 'earbud', 'earbuds', 'earphone', 'earphones', 'headset', 'earcups', 'earpads', 'anc', 'noise cancellation', 'tws'],
  automotive: ['car', 'vehicle', 'suv', 'sedan', 'hatchback', 'engine', 'mileage', 'highway mileage', 'suspension', 'brakes', 'ground clearance', 'infotainment', 'gearbox', 'tyres', 'dashcam'],
  laptop: ['laptop', 'notebook', 'macbook', 'ultrabook', 'trackpad', 'touchpad', 'fan noise', 'hinge'],
  phone: ['phone', 'smartphone', 'iphone', 'galaxy', 'oneplus', 'pixel', 'redmi', 'realme', '5g', 'megapixel'],
  tablet: ['tablet', 'ipad', 'stylus'],
  watch: ['smartwatch', 'watch', 'dial', 'strap', 'spo2', 'heart rate'],
};

const CATEGORY_SELF_NOUNS = {
  mouse: new Set(['mouse', 'mice']),
  keyboard: new Set(['keyboard', 'keyboards']),
  audio: new Set(['headphone', 'headphones', 'headset', 'headsets', 'earbud', 'earbuds', 'earphone', 'earphones', 'tws']),
  automotive: new Set(['car', 'cars', 'vehicle', 'vehicles', 'suv', 'sedan', 'hatchback', 'bike', 'bikes', 'scooter']),
  laptop: new Set(['laptop', 'laptops', 'notebook', 'notebooks', 'macbook']),
  phone: new Set(['phone', 'phones', 'smartphone', 'smartphones', 'mobile', 'mobiles', 'handset']),
  tablet: new Set(['tablet', 'tablets', 'ipad', 'pad']),
  watch: new Set(['watch', 'watches', 'smartwatch', 'smartwatches']),
};

const CATEGORY_INCOMPATIBLE_FEATURES = {
  mouse: new Set(['engine', 'engine refinement', 'mileage', 'highway mileage', 'brakes', 'tyres', 'suspension', 'ground clearance', 'steering', 'gearbox', 'clutch', 'infotainment screen', 'camera & photos', 'keycaps', 'mechanical switches', 'earcups', 'earpads', 'noise cancellation', 'noise isolation']),
  keyboard: new Set(['engine', 'engine refinement', 'mileage', 'highway mileage', 'brakes', 'tyres', 'suspension', 'ground clearance', 'steering', 'gearbox', 'clutch', 'infotainment screen', 'camera & photos', 'earcups', 'earpads', 'scroll wheel', 'sensor & dpi', 'glide & feet', 'noise cancellation']),
  audio: new Set(['engine', 'engine refinement', 'mileage', 'highway mileage', 'brakes', 'tyres', 'suspension', 'ground clearance', 'steering', 'gearbox', 'clutch', 'infotainment screen', 'camera & photos', 'keycaps', 'mechanical switches', 'scroll wheel', 'sensor & dpi', 'glide & feet']),
  automotive: new Set(['keycaps', 'mechanical switches', 'scroll wheel', 'earcups', 'earpads', 'sensor & dpi', 'glide & feet', 'buttons & clicks']),
  laptop: new Set(['engine', 'engine refinement', 'mileage', 'highway mileage', 'brakes', 'tyres', 'suspension', 'ground clearance', 'steering', 'gearbox', 'clutch', 'infotainment screen', 'earcups', 'earpads', 'scroll wheel', 'sensor & dpi', 'glide & feet']),
  phone: new Set(['engine', 'engine refinement', 'mileage', 'highway mileage', 'brakes', 'tyres', 'suspension', 'ground clearance', 'steering', 'gearbox', 'clutch', 'infotainment screen', 'earcups', 'earpads', 'keycaps', 'mechanical switches', 'scroll wheel', 'sensor & dpi']),
  tablet: new Set(['engine', 'engine refinement', 'mileage', 'highway mileage', 'brakes', 'tyres', 'suspension', 'ground clearance', 'steering', 'gearbox', 'clutch', 'infotainment screen', 'earcups', 'earpads', 'keycaps', 'mechanical switches', 'scroll wheel']),
  watch: new Set(['engine', 'engine refinement', 'mileage', 'highway mileage', 'brakes', 'tyres', 'suspension', 'ground clearance', 'steering', 'gearbox', 'clutch', 'infotainment screen', 'keycaps', 'mechanical switches', 'scroll wheel', 'earcups', 'earpads']),
};

function inferProductCategory(productName = '', sentences = []) {
  const scores = {};
  const nameLower = String(productName || '').toLowerCase();
  const bodyLower = sentences.map((s) => s.text.toLowerCase()).join(' ');

  for (const [category, keywords] of Object.entries(CATEGORY_SIGNALS)) {
    let score = 0;
    for (const kw of keywords) {
      const rx = new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'g');
      const nameHits = (nameLower.match(rx) || []).length;
      const bodyHits = (bodyLower.match(rx) || []).length;
      score += nameHits * 4 + bodyHits;
    }
    if (score > 0) scores[category] = score;
  }

  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  return ranked.length > 0 ? ranked[0][0] : 'general';
}

function formatAspectLabel(canonicalKey = '') {
  return canonicalKey
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => {
      if (w === '&') return '&';
      if (w === 'anc' || w === 'enc' || w === 'usb' || w === 'hdr' || w === 'oled' || w === 'lcd' || w === 'ram' || w === 'ssd' || w === 'gps' || w === 'rgb' || w === 'dpi') {
        return w.toUpperCase();
      }
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(' ');
}

function getProductExcludedTerms(productName = '') {
  const words = String(productName || '')
    .toLowerCase()
    .match(/[a-z0-9]+/g) || [];
  return new Set(words.filter((w) => w.length >= 2));
}

function isProductFeature(canonical = '', category = 'general') {
  if (!canonical) return false;
  const blockedForCategory = CATEGORY_INCOMPATIBLE_FEATURES[category];
  if (blockedForCategory && blockedForCategory.has(canonical)) {
    return false;
  }
  // Known mapped product feature canonical (includes '&' pairs like 'price & value')
  for (const mappedVal of ASPECT_ALIAS_MAP.values()) {
    if (canonical === mappedVal) return true;
  }

  const parts = canonical.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return FEATURE_HEAD_NOUNS.has(parts[0]) && !NON_ASPECT_NOUNS.has(parts[0]);
  }
  if (parts.length === 2) {
    const [first, second] = parts;
    if (NON_ASPECT_NOUNS.has(first) || (NON_ASPECT_NOUNS.has(second) && !BIGRAM_SECOND_WHITELIST.has(second))) {
      return false;
    }
    return FEATURE_HEAD_NOUNS.has(second);
  }
  return false;
}

function normalizeAspectCandidate(phrase = '', productTokens = new Set(), category = 'general') {
  const lower = String(phrase || '').toLowerCase().replace(/[^a-z0-9\s&-]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!lower || lower.length < 3 || /^\d+$/.test(lower)) return null;

  const words = lower.split(' ').filter(Boolean);
  const categorySelfNouns = CATEGORY_SELF_NOUNS[category];
  if (words.some((w) => productTokens.has(w) || (categorySelfNouns && categorySelfNouns.has(w)))) {
    return null;
  }

  if (ASPECT_ALIAS_MAP.has(lower)) {
    const mapped = ASPECT_ALIAS_MAP.get(lower);
    return isProductFeature(mapped, category) ? mapped : null;
  }

  if (words.length === 1 && (NON_ASPECT_NOUNS.has(lower) || Object.prototype.hasOwnProperty.call(DOMAIN_SENTIMENT_EXTRAS, lower))) {
    return null;
  }
  if (words.length === 2) {
    if (NON_ASPECT_NOUNS.has(words[0])) return null;
    if (NON_ASPECT_NOUNS.has(words[1]) && !BIGRAM_SECOND_WHITELIST.has(words[1])) return null;
    if (Object.prototype.hasOwnProperty.call(DOMAIN_SENTIMENT_EXTRAS, words[0]) && Object.prototype.hasOwnProperty.call(DOMAIN_SENTIMENT_EXTRAS, words[1])) {
      return null;
    }
  }

  return isProductFeature(lower, category) ? lower : null;
}

function scoreAspectClause(sentenceText, rawPhrase, fallbackScore) {
  const clauses = String(sentenceText || '')
    .split(/\s*(?:;|,\s*(?:but|though|although|however|whereas|while)\b|\b(?:but|however|whereas|although)\b)\s*/i)
    .filter(Boolean);

  const phraseLower = rawPhrase.toLowerCase();
  const matchingClause = clauses.find((c) => c.toLowerCase().includes(phraseLower)) || sentenceText;

  const clauseLex = sentimentLexicon.analyze(matchingClause, { extras: DOMAIN_SENTIMENT_EXTRAS });
  if (clauseLex.score !== 0) {
    return clauseLex.score;
  }

  // Fallback to classifier or full-sentence polarity only when clause lexicon is flat zero
  if (bayesClassifier && matchingClause.length > 8) {
    try {
      const cls = bayesClassifier.classify(matchingClause);
      if (cls === 'positive') return 1;
      if (cls === 'negative') return -1;
    } catch {}
  }
  return fallbackScore;
}

function extractAspectSentiments(sentences, productName = '') {
  const productTokens = getProductExcludedTerms(productName);
  const category = inferProductCategory(productName, sentences);
  const aspectMap = new Map();

  sentences.forEach((s) => {
    const rawTextLower = String(s.text || '').toLowerCase();
    const rawWords = wordTokenizer.tokenize(s.text) || [];
    if (rawWords.length < 2) return;

    const candidates = []; // { canonical, rawMatch }

    // 1. Detect explicit multi-word product feature phrases first (prevents splitting 'Type-C Charging' or 'Horizontal Scroll Wheel')
    for (const phrase of COMPOUND_FEATURE_PHRASES) {
      if (rawTextLower.includes(phrase)) {
        const canonical = normalizeAspectCandidate(phrase, productTokens, category);
        if (canonical) {
          candidates.push({ canonical, rawMatch: phrase });
        }
      }
    }

    let tagged = null;
    if (posTagger) {
      try {
        tagged = posTagger.tag(rawWords)?.taggedWords || null;
      } catch {
        tagged = null;
      }
    }

    const lowerWords = rawWords.map((w) => w.toLowerCase());

    if (tagged && tagged.length === rawWords.length) {
      for (let i = 0; i < tagged.length; i++) {
        const curTok = tagged[i].token.toLowerCase();
        const curTag = tagged[i].tag || '';
        const isProperNoun = /^NNP/.test(curTag) && !HARDWARE_ACRONYMS.has(curTok);
        const isNoun = /^NN/.test(curTag) && !isProperNoun;

        // Bigram feature phrase (NN + NN/feature or modifier + NN/feature)
        if (i + 1 < tagged.length) {
          const nextTok = tagged[i + 1].token.toLowerCase();
          const nextTag = tagged[i + 1].tag || '';
          const nextIsProper = /^NNP/.test(nextTag) && !HARDWARE_ACRONYMS.has(nextTok);
          const nextIsNounOrFeature = (/^NN/.test(nextTag) && !nextIsProper) || FEATURE_HEAD_NOUNS.has(nextTok);
          if (
            curTok.length >= 2 &&
            nextTok.length >= 2 &&
            !isProperNoun &&
            nextIsNounOrFeature &&
            (isNoun || ADJ_ASPECT_MODIFIERS.has(curTok))
          ) {
            const rawPhrase = `${curTok} ${nextTok}`;
            const canonical = normalizeAspectCandidate(rawPhrase, productTokens, category);
            if (canonical) {
              candidates.push({ canonical, rawMatch: rawPhrase });
              i++;
              continue;
            }
          }
        }

        // Skip product-type adjective modifiers (e.g. "wireless mouse", "wireless headphones")
        const nextNounTok = tagged[i + 1]?.token?.toLowerCase();
        if (curTok === 'wireless' && nextNounTok && (CATEGORY_SELF_NOUNS[category]?.has(nextNounTok) || NON_ASPECT_NOUNS.has(nextNounTok))) {
          continue;
        }
        // Single-word product feature token (skip verb "switches" unless preceded by modifier)
        if (curTok === 'switches' && i > 0 && /^NN/.test(tagged[i - 1]?.tag || '')) {
          continue;
        }
        if ((isNoun || FEATURE_HEAD_NOUNS.has(curTok) || ASPECT_ALIAS_MAP.has(curTok)) && curTok.length >= 3) {
          const canonical = normalizeAspectCandidate(curTok, productTokens, category);
          if (canonical) {
            candidates.push({ canonical, rawMatch: curTok });
          }
        }
      }
    } else {
      for (const w of lowerWords) {
        if (w.length >= 3 && !NON_ASPECT_NOUNS.has(w)) {
          const canonical = normalizeAspectCandidate(w, productTokens, category);
          if (canonical) candidates.push({ canonical, rawMatch: w });
        }
      }
    }

    // Deduplicate same aspect appearing multiple times within the same sentence
    const seenInSentence = new Set();
    for (const { canonical, rawMatch } of candidates) {
      if (seenInSentence.has(canonical)) continue;
      seenInSentence.add(canonical);

      if (!aspectMap.has(canonical)) {
        aspectMap.set(canonical, {
          label: formatAspectLabel(canonical),
          positive: 0,
          negative: 0,
          neutral: 0,
          total: 0,
          samples: [],
          sampleSet: new Set(),
        });
      }

      const entry = aspectMap.get(canonical);
      const clauseScore = scoreAspectClause(s.text, rawMatch, s.score);
      entry.total++;
      if (clauseScore > 0) entry.positive++;
      else if (clauseScore < 0) entry.negative++;
      else entry.neutral++;

      if (!entry.sampleSet.has(s.text) && entry.samples.length < 4) {
        entry.sampleSet.add(s.text);
        entry.samples.push({ text: s.text, score: clauseScore });
      }
    }
  });

  const entries = Array.from(aspectMap.entries());
  const activeAspects = entries
    .map(([canonical, data]) => {
      const posPct = Math.round((data.positive / data.total) * 100);
      const negPct = Math.round((data.negative / data.total) * 100);
      const neutralPct = Math.max(0, 100 - posPct - negPct);
      const orderedSamples = [
        ...data.samples.filter((q) => q.score !== 0),
        ...data.samples.filter((q) => q.score === 0),
      ].map((q) => q.text);

      return {
        aspect: canonical.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''),
        label: data.label,
        mentions: data.total,
        positiveCount: data.positive,
        negativeCount: data.negative,
        neutralCount: data.neutral,
        positivePercent: posPct,
        negativePercent: negPct,
        neutralPercent: neutralPct,
        sample: orderedSamples[0] || null,
        samples: orderedSamples,
      };
    })
    .filter((a) => a.label.length >= 3);

  activeAspects.sort((a, b) => {
    if (b.mentions !== a.mentions) return b.mentions - a.mentions;
    const bPolar = b.positiveCount + b.negativeCount;
    const aPolar = a.positiveCount + a.negativeCount;
    return bPolar - aPolar;
  });

  const multiWordKeys = activeAspects
    .filter((a) => a.label.includes(' '))
    .map((a) => a.label.toLowerCase().split(/\s+/));

  return activeAspects.filter((a) => {
    if (a.label.includes(' ')) return true;
    const single = a.label.toLowerCase();
    return !multiWordKeys.some((parts) => parts.includes(single));
  });
}

// -------------------------------------------------------------
// 4. Main ML Analysis Function
// -------------------------------------------------------------
function analyzeCustomerFeedbackML(reviews, productName) {
  if (!reviews || reviews.length === 0) {
    return {
      summary: `No reviews were found for ${productName}. Unable to perform sentiment analysis.`,
      sentiment: { positive: 0, neutral: 100, negative: 0 },
      keyPoints: ['No customer review data available'],
      pros: [],
      cons: [],
      aspects: [],
      totalAnalyzed: 0,
    };
  }

  // 1. Process and score each review using Naive Bayes + Lexicon
  let posCount = 0;
  let neuCount = 0;
  let negCount = 0;

  const scoredReviews = reviews.map((r) => {
    const text = (r.content || r.text || '').trim();
    const lexResult = sentimentLexicon.analyze(text, { extras: DOMAIN_SENTIMENT_EXTRAS });

    // Predict class using trained Naive Bayes classifier
    let bayesClass = 'neutral';
    if (bayesClassifier && text.length > 5) {
      try {
        bayesClass = bayesClassifier.classify(text);
      } catch {
        bayesClass = 'neutral';
      }
    }

    // Combine lexicon comparative score with Bayes classification
    let finalClass = bayesClass;
    if (lexResult.comparative > 0.08) {
      finalClass = 'positive';
    } else if (lexResult.comparative < -0.08) {
      finalClass = 'negative';
    }

    if (finalClass === 'positive') posCount++;
    else if (finalClass === 'negative') negCount++;
    else neuCount++;

    return {
      ...r,
      text,
      finalClass,
      score: lexResult.score,
      comparative: lexResult.comparative,
    };
  });

  const total = scoredReviews.length;
  const sentiment = {
    positive: Math.round((posCount / total) * 100),
    neutral: Math.round((neuCount / total) * 100),
    negative: Math.round((negCount / total) * 100),
  };

  // 2. Extract and classify polar sentences for Pros & Cons
  const allSentences = [];
  scoredReviews.forEach((r) => {
    try {
      const sentences = tokenizer.tokenize(r.text);
      sentences.forEach((s) => {
        const cleaned = s.trim();
        if (!isValidReviewSentence(cleaned)) return;

        const res = sentimentLexicon.analyze(cleaned, { extras: DOMAIN_SENTIMENT_EXTRAS });
        let sClass = 'neutral';
        if (bayesClassifier) {
          try {
            sClass = bayesClassifier.classify(cleaned);
          } catch {
            sClass = 'neutral';
          }
        }

        allSentences.push({
          text: cleaned,
          score: res.score,
          comparative: res.comparative,
          classification: sClass,
        });
      });
    } catch {
      // ignore tokenization glitches
    }
  });

  // Dynamic Aspect-Based Sentiment Analysis
  const aspects = extractAspectSentiments(allSentences, productName);

  // Pick top unique pros and cons
  allSentences.sort((a, b) => b.score - a.score);

  const seenPros = new Set();
  const pros = [];
  allSentences
    .filter((s) => s.score > 1 || (s.score > 0 && s.classification === 'positive'))
    .forEach((s) => {
      const key = s.text.toLowerCase().slice(0, 40);
      if (!seenPros.has(key) && pros.length < 4) {
        seenPros.add(key);
        pros.push(s.text);
      }
    });

  const seenCons = new Set();
  const cons = [];
  allSentences
    .filter((s) => s.score < -1 || (s.score < 0 && s.classification === 'negative'))
    .reverse()
    .forEach((s) => {
      const key = s.text.toLowerCase().slice(0, 40);
      if (!seenCons.has(key) && cons.length < 4) {
        seenCons.add(key);
        cons.push(s.text);
      }
    });

  // 3. TF-IDF Key Topic Extraction
  const tfidf = new natural.TfIdf();
  scoredReviews.forEach((r) => tfidf.addDocument(r.text));

  const STOPWORDS = new Set([
    'this', 'that', 'with', 'from', 'have', 'were', 'which', 'there',
    'they', 'would', 'about', 'after', 'also', 'will', 'some', 'than',
    'been', 'what', 'when', 'more', 'their', 'them', 'these', 'could',
    'just', 'very', 'really', 'good', 'great', 'nice', 'best', 'product',
    'item', 'unit', 'amazon', 'flipkart', 'bought', 'using', 'used'
  ]);

  const termMap = {};
  for (let i = 0; i < total; i++) {
    tfidf.listTerms(i).forEach((item) => {
      const term = item.term.toLowerCase();
      if (term.length > 3 && !STOPWORDS.has(term)) {
        termMap[term] = (termMap[term] || 0) + item.tfidf;
      }
    });
  }

  const keyPoints = Object.entries(termMap)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([term]) => term.charAt(0).toUpperCase() + term.slice(1));

  // Limit ABSA cards to top 6 discussed aspects for clean presentation
  const topAspects = aspects.slice(0, 6);

  // 4. Generate Comprehensive ML Summary
  let sentimentTone = 'balanced';
  if (sentiment.positive >= 65) {
    sentimentTone = 'strongly positive';
  } else if (sentiment.positive >= 45) {
    sentimentTone = 'favorable';
  } else if (sentiment.negative >= 45) {
    sentimentTone = 'predominantly critical';
  } else {
    sentimentTone = 'mixed';
  }

  const topAspect = topAspects[0] ? `${topAspects[0].label} (${topAspects[0].positivePercent}% positive)` : null;
  const summaryParts = [
    `Our on-device NLP model evaluated ${total} customer review(s) for ${productName}. Overall sentiment is ${sentimentTone} (${sentiment.positive}% positive, ${sentiment.neutral}% neutral, ${sentiment.negative}% negative).`
  ];

  if (topAspect) {
    summaryParts.push(`Key discussion was centered on ${topAspect}.`);
  }

  if (pros.length > 0) {
    summaryParts.push(`Users frequently highlighted overall reliability and day-to-day performance.`);
  }

  const summary = summaryParts.join(' ');

  return {
    summary,
    sentiment,
    keyPoints: keyPoints.length > 0 ? keyPoints : ['General Experience', 'Product Quality'],
    pros,
    cons,
    aspects: topAspects,
    totalAnalyzed: total,
  };
}

module.exports = {
  analyzeCustomerFeedbackML,
  trainClassifier,
};
