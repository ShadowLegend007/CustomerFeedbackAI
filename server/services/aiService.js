// server/services/aiService.js
// Adapter pointing to on-device ML model and response builder
const { analyzeCustomerFeedbackML } = require('./mlModel');
const { filterVerifiedCustomerReviewsWithStats } = require('./scraperService');

function getMinVerifiedReviews() {
  const parsed = parseInt(process.env.MIN_VERIFIED_REVIEWS || '5', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 5;
}

function collectReviewImagesGallery(verifiedReviews = [], galleryImages = [], maxTotal = 24) {
  const byPlatform = new Map();
  const seenUrls = new Set();

  const pushToBucket = (item) => {
    if (!item?.url || seenUrls.has(item.url)) return;
    seenUrls.add(item.url);
    const plat = item.platform || 'Store';
    if (!byPlatform.has(plat)) byPlatform.set(plat, []);
    byPlatform.get(plat).push(item);
  };

  for (const rev of verifiedReviews) {
    if (!Array.isArray(rev.images)) continue;
    for (const url of rev.images) {
      pushToBucket({
        url,
        platform: rev.platform || 'Store',
        reviewerName: rev.reviewerName || null,
        rating: typeof rev.rating === 'number' ? rev.rating : null,
        title: rev.title || null,
        reviewUrl: rev.url || null,
      });
    }
  }

  for (const item of galleryImages || []) {
    pushToBucket({
      url: item.url,
      platform: item.platform || 'Store',
      reviewerName: null,
      rating: null,
      title: item.platform ? `${item.platform} Customer Photo` : 'Customer Photo',
      reviewUrl: item.sourceUrl || null,
    });
  }

  // Round-robin interleave platforms so Amazon and Flipkart photos appear side-by-side
  const buckets = [...byPlatform.values()];
  const result = [];
  for (let i = 0; result.length < maxTotal; i++) {
    let added = false;
    for (const bucket of buckets) {
      if (i < bucket.length && result.length < maxTotal) {
        result.push(bucket[i]);
        added = true;
      }
    }
    if (!added) break;
  }
  return result;
}

function normalizeTentativeProducts(candidates = [], excludeIds = [], maxTotal = 8) {
  const excluded = new Set(excludeIds.filter(Boolean));
  const byPlatform = new Map();
  const seenKeys = new Set();

  for (const item of candidates || []) {
    if (!item?.listingUrl || !item?.pageTitle && !item?.title) continue;
    if (item.listingId && excluded.has(item.listingId)) continue;
    const key = item.listingId || item.listingUrl;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    const platform = item.platform || 'Store';
    if (!byPlatform.has(platform)) byPlatform.set(platform, []);
    byPlatform.get(platform).push({
      title: item.pageTitle || item.title,
      url: item.listingUrl || item.url,
      platform,
      listingId: item.listingId || null,
      imageUrl: item.imageUrl || null,
      variantHint: item.variantHint || null,
    });
  }

  const buckets = [...byPlatform.values()];
  const result = [];
  for (let i = 0; result.length < maxTotal; i++) {
    let added = false;
    for (const bucket of buckets) {
      if (i < bucket.length && result.length < maxTotal) {
        result.push(bucket[i]);
        added = true;
      }
    }
    if (!added) break;
  }
  return result;
}

function buildAnalysisResponse({
  name,
  url,
  productImage = null,
  rawReviews = [],
  sources = [],
  extraSkippedNonEnglish = 0,
  galleryImages = [],
  tentativeProducts = [],
  excludeListingIds = [],
}) {
  const { reviews: verifiedReviews, skippedNonEnglish } = filterVerifiedCustomerReviewsWithStats(rawReviews);
  const totalSkippedNonEnglish = skippedNonEnglish + (Number(extraSkippedNonEnglish) || 0);
  const minVerifiedReviews = getMinVerifiedReviews();
  const hasSufficient = verifiedReviews.length >= minVerifiedReviews;

  const platformCounts = verifiedReviews.reduce((acc, r) => {
    const p = r.platform || 'Other';
    acc[p] = (acc[p] || 0) + 1;
    return acc;
  }, {});

  const status = hasSufficient ? 'ok' : 'insufficient_reviews';
  const analysis = hasSufficient
    ? analyzeCustomerFeedbackML(verifiedReviews, name)
    : null;
  const reviewImages = hasSufficient
    ? collectReviewImagesGallery(verifiedReviews, galleryImages)
    : [];
  const normalizedTentative = normalizeTentativeProducts(
    tentativeProducts,
    hasSufficient ? excludeListingIds : [],
    hasSufficient ? 6 : 8
  );

  return {
    status,
    minVerifiedReviews,
    skippedNonEnglish: totalSkippedNonEnglish,
    name,
    ...(url ? { url } : {}),
    productImage: productImage || null,
    reviewImages,
    tentativeProducts: normalizedTentative,
    reviews: verifiedReviews,
    platformCounts,
    sources,
    analysis,
  };
}

module.exports = {
  analyzeCustomerFeedbackML,
  buildAnalysisResponse,
  getMinVerifiedReviews,
};
