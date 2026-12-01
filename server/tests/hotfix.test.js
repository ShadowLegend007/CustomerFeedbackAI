const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  isValidCustomerReview,
  decodeDdgUrl,
  isDisallowedReviewSourceUrl,
  filterVerifiedCustomerReviews,
  matchesCandidateTitle,
  cleanListingTitle,
  isEnglishReview,
  detectPageType,
  parseAmazonReviewsFromHtml,
  parseFlipkartReviewsFromHtml,
} = require('../services/scraperService');
const { buildAnalysisResponse, analyzeCustomerFeedbackML } = require('../services/aiService');
const { resolveKeepAliveUrl, pingKeepAlive, startKeepAlive } = require('../utils/keepAlive');

const REGRESSION_SNIPPETS = [
  'iPhone has evolved to include the first foldable iPhone with a dual-display system. When open, iPhone Duo features the largest, …',
  '7 hours ago · Buy Apple Mobile phones online at lowest prices. Check the latest series of iPhones : iPhone 18 pro, iPhone 18 pro …',
  "The iPhone, which operates using Apple's proprietary iOS operating system, is one of the two major smartphone platforms in the …",
];

test('rejects exact Bing/marketing/Wikipedia regression snippets and returns insufficient_reviews', () => {
  for (const snippet of REGRESSION_SNIPPETS) {
    assert.equal(
      isValidCustomerReview('iPhone snippet', snippet, 'https://example.com/review'),
      false,
      `Expected snippet to be rejected: ${snippet}`
    );
  }

  const fakePipelineInput = REGRESSION_SNIPPETS.map((text, i) => ({
    title: `Snippet ${i}`,
    text,
    content: text,
    platform: 'Web',
    url: 'https://www.bing.com/ck/a?u=a1aHR0cHM6Ly93d3cuYXBwbGUuY29tL2luL2lwaG9uZS8',
  }));

  const payload = buildAnalysisResponse({
    name: 'iphone 18',
    rawReviews: fakePipelineInput,
    editorialOpinions: [],
    sources: [],
  });

  assert.equal(payload.status, 'insufficient_reviews');
  assert.equal(payload.reviews.length, 0);
  assert.equal(payload.analysis, null);
});

test('enforces provenance and drops reviews missing provenance or from search pages', () => {
  const validText = 'I bought this phone last month and the battery easily lasts me a full day with heavy usage.';
  const validProvenance = {
    platform: 'Amazon',
    listingId: 'B0CS69DGSW',
    pageUrl: 'https://www.amazon.in/dp/B0CS69DGSW',
    pageType: 'product',
    containerSelector: 'div[data-hook="review"]',
  };

  const kept = filterVerifiedCustomerReviews([
    {
      title: 'Missing provenance',
      text: validText,
      rating: 5,
      verifiedPurchase: true,
    },
    {
      title: 'Search page provenance rejected',
      text: validText,
      rating: 5,
      verifiedPurchase: true,
      provenance: { ...validProvenance, pageType: 'search' },
    },
    {
      title: 'Genuine review',
      text: validText,
      rating: 5,
      verifiedPurchase: true,
      provenance: validProvenance,
    },
  ]);

  assert.equal(kept.length, 1);
  assert.equal(kept[0].provenance.listingId, 'B0CS69DGSW');
});

test('decodes Bing ck/a URLs and rejects Wikipedia, manufacturer pages, and store search/category URLs', () => {
  const bingUrl =
    'https://www.bing.com/ck/a?!&&p=abc&u=a1aHR0cHM6Ly93d3cuZmxpcGthcnQuY29tL21vYmlsZXMvYXBwbGV-YnJhbmQvcHI_c2lkPXR5eSw0aW8&ntb=1';
  const decoded = decodeDdgUrl(bingUrl);
  assert.equal(decoded, 'https://www.flipkart.com/mobiles/apple~brand/pr?sid=tyy,4io');

  assert.equal(isDisallowedReviewSourceUrl('https://www.apple.com/in/iphone/'), true);
  assert.equal(isDisallowedReviewSourceUrl('https://en.wikipedia.org/wiki/IPhone'), true);
  assert.equal(isDisallowedReviewSourceUrl(decoded), true);
  assert.equal(isDisallowedReviewSourceUrl('https://www.amazon.in/s?k=iphone+18'), true);
  assert.equal(isDisallowedReviewSourceUrl('https://www.amazon.in/dp/B0CS69DGSW'), false);
});

test('DOM parsers return rating: null when no rating element exists and dedupe normalizes duplicates', () => {
  const amazonHtml = `
    <html><body>
      <div id="productTitle">Samsung Galaxy S24</div>
      <div data-hook="review" id="customer_review-R1">
        <span class="a-profile-name">Rahul</span>
        <a data-hook="review-title"><span>Great daily phone</span></a>
        <span data-hook="review-date">Reviewed in India on 12 October 2024</span>
        <span data-hook="avp-badge">Verified Purchase</span>
        <span data-hook="review-body"><span>I bought this phone two weeks ago and my experience with the battery and camera has been very solid.</span></span>
      </div>
      <div data-hook="review" id="customer_review-R2">
        <span class="a-profile-name">Rahul</span>
        <a data-hook="review-title"><span>Great daily phone</span></a>
        <span data-hook="review-date">Reviewed in India on 12 October 2024</span>
        <span data-hook="avp-badge">Verified Purchase</span>
        <span data-hook="review-body"><span>I bought this phone two weeks ago and my experience with the battery and camera has been very solid!</span></span>
      </div>
    </body></html>
  `;

  const parsed = parseAmazonReviewsFromHtml(amazonHtml, 'https://www.amazon.in/dp/B0CS69DGSW', {
    finalUrl: 'https://www.amazon.in/dp/B0CS69DGSW',
    pageType: 'product',
    listingId: 'B0CS69DGSW',
  });
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].rating, null);

  const flipkartHtml = `
    <html><body>
      <span class="VU-ZEz">Samsung Galaxy S24</span>
      <div class="EPC-Eu">
        <p class="_2-N8zT">Solid phone</p>
        <div class="t-ZTKy"><div>I have been using this phone for a month and the display is very crisp for my daily work.</div></div>
        <p class="_2sc7ZR">Anita</p>
        <span>Certified Buyer</span>
      </div>
    </body></html>
  `;
  const fkParsed = parseFlipkartReviewsFromHtml(
    flipkartHtml,
    'https://www.flipkart.com/samsung-s24/p/itm12345?pid=MOB123',
    {
      finalUrl: 'https://www.flipkart.com/samsung-s24/p/itm12345?pid=MOB123',
      pageType: 'product',
      listingId: 'MOB123',
    }
  );
  assert.equal(fkParsed.length, 1);
  assert.equal(fkParsed[0].rating, null);

  // Dedupe drops duplicate text across R1 and R2; < 5 reviews triggers insufficient_reviews
  const payload = buildAnalysisResponse({
    name: 'Samsung Galaxy S24',
    rawReviews: [...parsed, ...fkParsed],
    editorialOpinions: [],
    sources: [],
  });
  assert.equal(payload.reviews.length, 2);
  assert.equal(payload.status, 'insufficient_reviews');
  assert.equal(payload.analysis, null);
});

test('matchesCandidateTitle rejects wrong variants and accessories while matching concatenated titles', () => {
  assert.equal(matchesCandidateTitle('Samsung Galaxy S24', 'SamsungGalaxy S24 5G AI Smartphone (Amber Yellow, 8GB, 128GB)', 'https://www.amazon.in/dp/B0CS5ZZMN8'), true);
  assert.equal(matchesCandidateTitle('Samsung Galaxy S24', 'Samsung Galaxy S24 Ultra 5G (Titanium Gray)', 'https://www.amazon.in/dp/B012345678'), false);
  assert.equal(matchesCandidateTitle('Samsung Galaxy S24', 'Samsung Galaxy S24 FE 5G Smartphone', 'https://www.amazon.in/dp/B012345679'), false);
  assert.equal(matchesCandidateTitle('Samsung Galaxy S24', 'Spigen Silicone Back Cover Case for Samsung Galaxy S24', 'https://www.amazon.in/dp/B012345680'), false);
});

test('parses live Amazon /dp/ camelCase reviewTitle and reviewRichContentContainer DOM', () => {
  const liveStyleHtml = `
    <html><body>
      <div id="productTitle">Samsung Galaxy S24 5G</div>
      <div data-hook="review" id="R3C92QCOV7W8M8">
        <span class="a-profile-name">Hetav Shah</span>
        <i data-hook="review-star-rating"><span>5 out of 5 stars</span></i>
        <a data-hook="reviewTitle">Battery Life is Improved</a>
        <span data-hook="review-date">Reviewed in India on 2 January 2026</span>
        <span data-hook="avp-badge">Verified Purchase</span>
        <div data-hook="reviewRichContentContainer">Good phone, initially I was sceptical due to poor battery rumours, but after using it for two weeks my experience is great.</div>
      </div>
    </body></html>
  `;
  const parsed = parseAmazonReviewsFromHtml(liveStyleHtml, 'https://www.amazon.in/dp/B0CS5ZZMN8', {
    finalUrl: 'https://www.amazon.in/dp/B0CS5ZZMN8',
    pageType: 'product',
    listingId: 'B0CS5ZZMN8',
  });
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].rating, 5);
  assert.equal(parsed[0].title, 'Battery Life is Improved');
  assert.equal(parsed[0].provenance.listingId, 'B0CS5ZZMN8');
});

test('cleanListingTitle strips UI labels and stray punctuation', () => {
  assert.equal(
    cleanListingTitle('Add to CompareSamsung Galaxy S24 Exynos )'),
    'Samsung Galaxy S24 Exynos'
  );
  assert.equal(
    cleanListingTitle('Currently unavailable Add to Compare Flipkart Assured Samsung Galaxy S24 (1,234)'),
    'Samsung Galaxy S24'
  );
});

test('isEnglishReview rejects Spanish, Hinglish, and non-Latin text while accepting short and normal English', () => {
  assert.equal(
    isEnglishReview('Bueno, he de decir que el móvil no cumplió mis expectativas, supuestamente era reacondicionado y pedí el reembolso.'),
    false
  );
  assert.equal(
    isEnglishReview('Bhai phone bahut mast hai lekin battery thodi kam chalti hai paisa vasool nahi laga mujhe'),
    false
  );
  assert.equal(
    isEnglishReview('यह फोन बहुत अच्छा है और बैटरी भी काफी अच्छी चलती है।'),
    false
  );
  assert.equal(
    isEnglishReview('Good phone, initially I was sceptical due to poor battery rumours, but after using it for two weeks my experience is great.'),
    true
  );
  assert.equal(isEnglishReview('Great phone, battery lasts all day'), true);
});

test('excludes Amazon internationalTopReviews section and counts skippedNonEnglish before MIN_VERIFIED_REVIEWS', () => {
  const html = `
    <html><body>
      <div id="localTopReviews">
        <ul id="localTopReviewsList">
          <div data-hook="review" id="R_LOCAL_1">
            <span class="a-profile-name">Amit</span>
            <i data-hook="review-star-rating"><span>5 out of 5 stars</span></i>
            <a data-hook="reviewTitle">Great phone</a>
            <span data-hook="review-date">Reviewed in India on 10 October 2025</span>
            <span data-hook="avp-badge">Verified Purchase</span>
            <div data-hook="reviewRichContentContainer">I bought this phone last month and my experience with the display and performance has been fantastic.</div>
          </div>
        </ul>
      </div>
      <div id="internationalTopReviews">
        <ul id="internationalTopReviewsList">
          <div data-hook="review" id="R_INTL_ES">
            <span class="a-profile-name">Laura</span>
            <i data-hook="review-star-rating"><span>2 out of 5 stars</span></i>
            <a data-hook="reviewTitle">Malo</a>
            <span data-hook="review-date">Reviewed in Spain on 2 March 2026</span>
            <span data-hook="avp-badge">Verified Purchase</span>
            <div data-hook="reviewRichContentContainer">Bueno, he de decir que el móvil no cumplió mis expectativas, era reacondicionado y pedí el reembolso.</div>
          </div>
        </ul>
      </div>
    </body></html>
  `;

  const parsed = parseAmazonReviewsFromHtml(html, 'https://www.amazon.in/dp/B0CS5ZZMN8', {
    finalUrl: 'https://www.amazon.in/dp/B0CS5ZZMN8',
    pageType: 'product',
    listingId: 'B0CS5ZZMN8',
  });
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].reviewerName, 'Amit');

  const prov = {
    platform: 'Amazon',
    listingId: 'B0CS5ZZMN8',
    pageUrl: 'https://www.amazon.in/dp/B0CS5ZZMN8',
    pageType: 'product',
    containerSelector: 'div[data-hook="review"]',
  };
  const makeReview = (text, reviewerName) => ({
    title: 'Review',
    text,
    content: text,
    rating: 4,
    verifiedPurchase: true,
    reviewerName,
    provenance: prov,
  });

  const payload = buildAnalysisResponse({
    name: 'Samsung Galaxy S24',
    rawReviews: [
      makeReview('I bought this phone and my experience with the battery life has been very good.', 'U1'),
      makeReview('I have been using this camera for two weeks and the photos look super crisp in daylight.', 'U2'),
      makeReview('After using this device for a month, my daily experience is smooth without lag.', 'U3'),
      makeReview('I purchased this unit during sale and the compact display feels great in hand.', 'U4'),
      makeReview('Bueno, he de decir que el móvil no cumplió mis expectativas, reacondicionado y reembolso.', 'Laura'),
      makeReview('Bueno, he de decir que el móvil no cumplió mis expectativas, reacondicionado y reembolso.', 'LauraDup'),
    ],
    editorialOpinions: [],
    sources: [],
  });

  assert.equal(payload.skippedNonEnglish, 2);
  assert.equal(payload.reviews.length, 4);
  assert.equal(payload.status, 'insufficient_reviews');
  assert.equal(payload.analysis, null);
});

test('Flipkart saved HTML fixture parses verified reviews structurally when present', (t) => {
  const fixturePath = path.join(__dirname, 'fixtures', 'flipkart-reviews.html');
  if (!fs.existsSync(fixturePath)) {
    t.skip('Flipkart fixture not saved at server/tests/fixtures/flipkart-reviews.html');
    return;
  }
  const html = fs.readFileSync(fixturePath, 'utf8');
  const fkParsed = parseFlipkartReviewsFromHtml(
    html,
    'https://www.flipkart.com/samsung-galaxy-s24-5g-snapdragon-marble-gray-256-gb/product-reviews/itmc60e0c4fb63b7?pid=MOBHDVFKAWDVHJTU'
  );
  assert.ok(fkParsed.length >= 5, `Expected >= 5 parsed reviews, got ${fkParsed.length}`);
  assert.equal(fkParsed[0].provenance.platform, 'Flipkart');
  assert.equal(fkParsed[0].provenance.pageType, 'reviews');
});

test('matchesCandidateTitle supports headphones, laptops, keyboards, and dashcams while rejecting accessories and wrong variants', () => {
  assert.equal(
    matchesCandidateTitle(
      'Sony WH-1000XM5',
      'Sony WH1000XM5 Wireless Noise Cancelling Headphones with Mic & Carrying Case, Black',
      'https://www.amazon.in/dp/B09XS7JWHH'
    ),
    true
  );
  assert.equal(
    matchesCandidateTitle(
      'Apple MacBook Air M2',
      'Apple MacBook Air Laptop M2 chip: 13.6-inch Liquid Retina Display, 8GB RAM, 256GB SSD, USB-C Charger Adapter',
      'https://www.amazon.in/dp/B0B3C5HNXQ'
    ),
    true
  );
  assert.equal(
    matchesCandidateTitle(
      'Apple MacBook Air M2',
      'Apple MacBook Pro M2 Laptop',
      'https://www.amazon.in/dp/B0B3C5TEST'
    ),
    false
  );
  assert.equal(
    matchesCandidateTitle(
      'Keychron K2',
      'Keychron K2 V2 Wireless Mechanical Keyboard with Type-C Cable',
      'https://www.amazon.in/dp/B07Y9S6W9D'
    ),
    true
  );
  assert.equal(
    matchesCandidateTitle(
      '70mai Dash Cam',
      '70mai Pro Plus+ A500S Dual Channel Car Dash Cam Built-in GPS',
      'https://www.amazon.in/dp/B08X27W3B7'
    ),
    true
  );
  assert.equal(
    matchesCandidateTitle(
      'Sony WH-1000XM5',
      'Replacement Earpads Cushion Case for Sony WH-1000XM5',
      'https://www.amazon.in/dp/B0TEST999'
    ),
    false
  );
  assert.equal(
    matchesCandidateTitle(
      'Tata Nexon',
      'Waterproof Car Cover for Tata Nexon',
      'https://www.amazon.in/dp/B0TEST888'
    ),
    false
  );
});

test('Dynamic ABSA discovers product-specific aspects and clause polarity for headphones, keyboards, and cars', () => {
  const hpReviews = [
    { text: 'Active noise cancellation is surgical and quiet, however touch controls misfire in cold weather.' },
    { text: 'Sound quality has punchy bass and battery life lasts easily all week.' },
  ];
  const hpResult = analyzeCustomerFeedbackML(hpReviews, 'Sony WH-1000XM5');
  const hpLabels = hpResult.aspects.map((a) => a.label);
  assert.ok(hpLabels.includes('Noise Cancellation'), `Expected Noise Cancellation, got ${hpLabels.join(', ')}`);
  assert.ok(hpLabels.includes('Sound Quality'), `Expected Sound Quality, got ${hpLabels.join(', ')}`);
  const touchAspect = hpResult.aspects.find((a) => a.label === 'Touch Controls');
  assert.ok(touchAspect, `Expected Touch Controls, got ${hpLabels.join(', ')}`);
  assert.equal(touchAspect.negativePercent, 100);
  assert.ok(!hpLabels.some((l) => /Trackpad|Camera/i.test(l)), `Headphones got irrelevant aspect: ${hpLabels.join(', ')}`);

  const kbResult = analyzeCustomerFeedbackML(
    [{ text: 'The mechanical switches and keycaps feel tactile and crisp, and aluminum build quality is sturdy.' }],
    'Keychron K2'
  );
  const kbLabels = kbResult.aspects.map((a) => a.label);
  assert.ok(kbLabels.includes('Mechanical Switches'), `Expected Mechanical Switches, got ${kbLabels.join(', ')}`);
  assert.ok(kbLabels.includes('Keycaps'), `Expected Keycaps, got ${kbLabels.join(', ')}`);

  const carResult = analyzeCustomerFeedbackML(
    [{ text: 'Engine refinement and highway mileage are impressive, though infotainment screen lags occasionally.' }],
    'Honda City'
  );
  const carLabels = carResult.aspects.map((a) => a.label);
  assert.ok(carLabels.some((l) => /Mileage|Engine/i.test(l)), `Expected car aspect, got ${carLabels.join(', ')}`);
  const screenAsp = carResult.aspects.find((a) => /Infotainment Screen/i.test(a.label));
  assert.ok(screenAsp && screenAsp.negativePercent === 100);
});

test('parses Amazon <li data-hook="review">, Flipkart Certified Buyer with city, and detects continue-shopping blocks', () => {
  const amzLiHtml = `
    <html><body>
      <span id="productTitle">Sony WH-1000XM5 Wireless Headphones</span>
      <ul id="cm-cr-dp-review-list">
        <li id="R1ABC234" data-hook="review" class="review">
          <span class="a-profile-name">Rohan K</span>
          <i data-hook="review-star-rating"><span>5.0 out of 5 stars</span></i>
          <a data-hook="review-title"><span>Incredible ANC</span></a>
          <span data-hook="review-date">Reviewed in India on 11 November 2025</span>
          <span data-hook="avp-badge">Verified Purchase</span>
          <span data-hook="review-body"><span>I bought these headphones for daily commute and the sound isolation is unreal.</span></span>
        </li>
      </ul>
    </body></html>
  `;
  const amzReviews = parseAmazonReviewsFromHtml(amzLiHtml, 'https://www.amazon.in/dp/B09XS7JWHH');
  assert.equal(amzReviews.length, 1);
  assert.equal(amzReviews[0].rating, 5);
  assert.equal(amzReviews[0].reviewerName, 'Rohan K');

  const fkCityHtml = `
    <html><body>
      <div>
        <div>5</div><div>•</div><div>Superb keyboard</div>
        <div dir="auto">Typing feel on these mechanical switches is responsive and sturdy.</div>
        <div>Vikram</div>
        <div>Certified Buyer, Bengaluru</div>
        <div>· Nov, 2025</div>
      </div>
    </body></html>
  `;
  const fkReviews = parseFlipkartReviewsFromHtml(
    fkCityHtml,
    'https://www.flipkart.com/keychron-k2/product-reviews/itm123?pid=KEY123'
  );
  assert.equal(fkReviews.length, 1);
  assert.equal(fkReviews[0].rating, 5);

  assert.equal(
    detectPageType(
      '<html><body><p>Click the button below to continue shopping</p></body></html>',
      'https://www.amazon.in/dp/B09XS7JWHH'
    ),
    'blocked'
  );
});

test('keepAlive resolves Render health URL, skips when unset, and schedules/destroys node-cron cleanly', async () => {
  assert.equal(resolveKeepAliveUrl(''), null);
  assert.equal(resolveKeepAliveUrl('https://neuraglance.onrender.com/'), 'https://neuraglance.onrender.com/api/health');
  assert.equal(resolveKeepAliveUrl('https://neuraglance.onrender.com/api/health'), 'https://neuraglance.onrender.com/api/health');

  assert.equal(startKeepAlive({ url: '' }), null);

  let requestedUrl = null;
  await pingKeepAlive('https://neuraglance.onrender.com/api/health', {
    get: async (url) => {
      requestedUrl = url;
      return { status: 200 };
    },
  });
  assert.equal(requestedUrl, 'https://neuraglance.onrender.com/api/health');

  const task = startKeepAlive({ url: 'https://neuraglance.onrender.com' });
  assert.ok(task && typeof task.destroy === 'function');
  task.destroy();
});
