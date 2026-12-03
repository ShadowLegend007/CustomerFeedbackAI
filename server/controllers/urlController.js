// server/controllers/urlController.js
const urlModule = require('url');
const { getCachedData, setCachedData } = require('../utils/cache');
const {
  extractProductNameFromUrl,
  canonicalizeAmazonUrl,
  canonicalizeFlipkartUrl,
  extractAmazonAsin,
  extractFlipkartPid,
  scrapeAmazonReviewsFromUrl,
  scrapeFlipkartReviewsFromUrl,
  scrapeGenericReviewsFromUrl,
} = require('../services/scraperService');
const { buildAnalysisResponse, getMinVerifiedReviews } = require('../services/aiService');

async function analyzeUrl(req, res) {
  try {
    const { productUrl } = req.body;

    if (!productUrl) {
      return res.status(400).json({ message: 'Product URL is required' });
    }

    console.log(`Processing URL: ${productUrl}`);
    const minVerified = getMinVerifiedReviews();

    // Check cache (only sufficient verified results are cached)
    const cachedData = getCachedData(productUrl);
    if (
      cachedData &&
      cachedData.status === 'ok' &&
      Array.isArray(cachedData.reviews) &&
      cachedData.reviews.length >= minVerified
    ) {
      console.log(`Returning cached data for URL: ${productUrl} (${cachedData.reviews.length} reviews)`);
      return res.json(cachedData);
    }

    let hostname = '';
    try {
      const parsedUrl = urlModule.parse(productUrl);
      hostname = parsedUrl.hostname ? parsedUrl.hostname.toLowerCase() : '';
    } catch (parseError) {
      console.error(`Error parsing URL ${productUrl}:`, parseError.message);
    }

    let cleanUrl = productUrl;
    let listingId = null;
    if (hostname.includes('amazon')) {
      cleanUrl = canonicalizeAmazonUrl(productUrl);
      listingId = extractAmazonAsin(cleanUrl);
    } else if (hostname.includes('flipkart')) {
      cleanUrl = canonicalizeFlipkartUrl(productUrl);
      listingId = extractFlipkartPid(cleanUrl);
    }

    let rawReviews = [];
    let productName = 'Unknown Product';
    let productImage = null;
    let galleryImages = [];

    if (hostname.includes('amazon')) {
      productName = await extractProductNameFromUrl(productUrl);
      const amzRes = await scrapeAmazonReviewsFromUrl(productUrl);
      rawReviews = amzRes.reviews || [];
      productImage = amzRes.productImage || null;
      galleryImages = amzRes.galleryImages || [];
    } else if (hostname.includes('flipkart')) {
      productName = await extractProductNameFromUrl(productUrl);
      const fkRes = await scrapeFlipkartReviewsFromUrl(productUrl);
      rawReviews = fkRes.reviews || [];
      productImage = fkRes.productImage || null;
      galleryImages = fkRes.galleryImages || [];
    } else {
      const result = await scrapeGenericReviewsFromUrl(productUrl);
      productName = result.productName;
      rawReviews = result.reviews || [];
    }

    const platform = hostname.includes('amazon')
      ? 'Amazon'
      : hostname.includes('flipkart')
      ? 'Flipkart'
      : 'Original Store';

    const hasVerifiedListing =
      (platform === 'Amazon' && Boolean(listingId)) ||
      (platform === 'Flipkart' && cleanUrl.includes('/p/') && Boolean(listingId));

    const prelimPayload = buildAnalysisResponse({
      name: productName,
      url: cleanUrl,
      productImage,
      rawReviews,
      sources: [],
      galleryImages,
    });

    const sources = [
      hasVerifiedListing
        ? {
            platform,
            name: `${platform} (${productName})`,
            url: cleanUrl,
            icon: platform === 'Amazon' ? 'fab fa-amazon' : 'fas fa-shopping-bag',
            linkType: 'reviews',
            hasVerifiedListing: true,
            listingId,
            status: prelimPayload.reviews.length > 0 ? 'verified_listing' : 'blocked',
            reviewCount: prelimPayload.reviews.length,
          }
        : {
            platform: platform === 'Original Store' ? 'Store' : platform,
            name: hostname || 'Submitted URL',
            url: cleanUrl,
            icon: 'fas fa-external-link-alt',
            linkType: 'search',
            hasVerifiedListing: false,
            listingId: null,
            status: 'no verified listing found',
            reviewCount: 0,
          },
    ];

    const responseData = {
      ...prelimPayload,
      sources,
    };

    if (responseData.status === 'ok' && responseData.reviews.length >= minVerified) {
      setCachedData(productUrl, responseData);
    }

    res.json(responseData);
  } catch (error) {
    console.error('URL processing error:', error);
    res.status(500).json({
      message: 'Error processing product URL',
      error: error.message,
    });
  }
}

module.exports = { analyzeUrl };
