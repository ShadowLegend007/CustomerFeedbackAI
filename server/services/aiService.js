// server/services/aiService.js
// Adapter pointing to on-device ML model and response builder
const { analyzeCustomerFeedbackML } = require('./mlModel');
const { filterVerifiedCustomerReviewsWithStats } = require('./scraperService');

function getMinVerifiedReviews() {
  const parsed = parseInt(process.env.MIN_VERIFIED_REVIEWS || '5', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 5;
}

function buildAnalysisResponse({
  name,
  url,
  rawReviews = [],
  editorialOpinions = [],
  sources = [],
  extraSkippedNonEnglish = 0,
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

  return {
    status,
    minVerifiedReviews,
    skippedNonEnglish: totalSkippedNonEnglish,
    name,
    ...(url ? { url } : {}),
    reviews: verifiedReviews,
    platformCounts,
    sources,
    editorialOpinions: Array.isArray(editorialOpinions) ? editorialOpinions : [],
    analysis,
  };
}

module.exports = {
  analyzeReviewsWithNLP: analyzeCustomerFeedbackML,
  analyzeCustomerFeedbackML,
  buildAnalysisResponse,
  getMinVerifiedReviews,
};
