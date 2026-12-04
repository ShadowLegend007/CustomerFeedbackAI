// server/controllers/searchController.js
const { getCachedData, setCachedData } = require('../utils/cache');
const {
  scrapeAmazonPlatform,
  scrapeFlipkartPlatform,
  canonicalizeAmazonUrl,
  canonicalizeFlipkartUrl,
  cleanListingTitle,
} = require('../services/scraperService');
const { buildAnalysisResponse, getMinVerifiedReviews } = require('../services/aiService');

function buildStoreSourceCard(meta, productName, verifiedReviews) {
  const platform = meta?.platform || 'Store';
  const count = verifiedReviews.filter((r) => r.platform === platform).length;
  const fallbackSearchUrl =
    platform === 'Amazon'
      ? canonicalizeAmazonUrl('', productName)
      : canonicalizeFlipkartUrl('', productName);

  if (meta && meta.hasVerifiedListing && meta.listingUrl) {
    const cleanedTitle = cleanListingTitle(meta.pageTitle || '');
    return {
      platform,
      name: `${platform} (${cleanedTitle ? cleanedTitle.slice(0, 48) : 'Product Listing'})`,
      url: meta.listingUrl,
      icon: platform === 'Amazon' ? 'fab fa-amazon' : 'fas fa-shopping-bag',
      linkType: 'reviews',
      hasVerifiedListing: true,
      listingId: meta.listingId || null,
      status: meta.status === 'blocked' ? 'blocked' : 'verified_listing',
      reviewCount: count,
    };
  }

  const fallbackStatus =
    meta?.status === 'timeout'
      ? 'timed out'
      : meta?.status === 'blocked'
      ? 'blocked'
      : 'no verified listing found';

  return {
    platform,
    name: `Search on ${platform}`,
    url: (meta && meta.listingUrl) || fallbackSearchUrl,
    icon: platform === 'Amazon' ? 'fab fa-amazon' : 'fas fa-shopping-bag',
    linkType: 'search',
    hasVerifiedListing: false,
    listingId: null,
    status: fallbackStatus,
    reviewCount: 0,
  };
}

async function searchProduct(req, res) {
  try {
    const productName = req.params.productName;
    const minVerified = getMinVerifiedReviews();

    // Check cache first (only sufficient verified results are cached)
    const cachedData = getCachedData(productName);
    if (
      cachedData &&
      cachedData.status === 'ok' &&
      Array.isArray(cachedData.reviews) &&
      cachedData.reviews.length >= minVerified
    ) {
      console.log(`Returning cached data for ${productName} (${cachedData.reviews.length} reviews)`);
      return res.json(cachedData);
    }

    console.log(`Searching for reviews of ${productName}`);

    const fetchWithTimeout = async (fn, name, label, fallbackValue, timeout = 45000) => {
      let timer;
      const timeoutPromise = new Promise((resolve) => {
        timer = setTimeout(() => {
          console.error(`${label} search timed out after ${timeout}ms`);
          resolve({ status: 'timeout', value: fallbackValue });
        }, timeout);
      });

      const fetchPromise = new Promise(async (resolve) => {
        try {
          const result = await fn(name);
          clearTimeout(timer);
          resolve({ status: 'fulfilled', value: result || fallbackValue });
        } catch (error) {
          clearTimeout(timer);
          console.error(`${label} search error:`, error.message);
          resolve({ status: 'rejected', value: fallbackValue });
        }
      });

      return Promise.race([fetchPromise, timeoutPromise]);
    };

    const emptyAmazon = {
      reviews: [],
      meta: { platform: 'Amazon', hasVerifiedListing: false, listingUrl: canonicalizeAmazonUrl('', productName), status: 'timeout' },
    };
    const emptyFlipkart = {
      reviews: [],
      meta: { platform: 'Flipkart', hasVerifiedListing: false, listingUrl: canonicalizeFlipkartUrl('', productName), status: 'timeout' },
    };

    // Parallel fetch: customer review platforms (Amazon & Flipkart)
    const [amazonRes, flipkartRes] = await Promise.all([
      fetchWithTimeout(scrapeAmazonPlatform, productName, 'Amazon', emptyAmazon),
      fetchWithTimeout(scrapeFlipkartPlatform, productName, 'Flipkart', emptyFlipkart),
    ]);

    const amazonData = amazonRes.value || emptyAmazon;
    const flipkartData = flipkartRes.value || emptyFlipkart;

    const rawReviews = [
      ...(amazonData.reviews || []),
      ...(flipkartData.reviews || []),
    ];
    const extraSkippedNonEnglish =
      (amazonData.meta?.skippedNonEnglish || 0) +
      (flipkartData.meta?.skippedNonEnglish || 0);

    const productImage = amazonData.meta?.imageUrl || flipkartData.meta?.imageUrl || null;
    const galleryImages = [
      ...(flipkartData.meta?.galleryImages || []),
      ...(amazonData.meta?.galleryImages || []),
    ];
    const tentativeProducts = [
      ...(amazonData.meta?.tentativeProducts || []),
      ...(flipkartData.meta?.tentativeProducts || []),
    ];
    const excludeListingIds = [
      amazonData.meta?.listingId,
      flipkartData.meta?.listingId,
    ].filter(Boolean);

    const prelimPayload = buildAnalysisResponse({
      name: productName,
      productImage,
      rawReviews,
      sources: [],
      extraSkippedNonEnglish,
      galleryImages,
      tentativeProducts,
      excludeListingIds,
    });

    const sources = [
      buildStoreSourceCard(amazonData.meta, productName, prelimPayload.reviews),
      buildStoreSourceCard(flipkartData.meta, productName, prelimPayload.reviews),
    ];

    const responseData = {
      ...prelimPayload,
      sources,
    };

    // Never cache insufficient or empty results
    if (responseData.status === 'ok' && responseData.reviews.length >= minVerified) {
      setCachedData(productName, responseData);
    }

    res.json(responseData);
  } catch (error) {
    console.error('Search error:', error);
    res.status(500).json({
      message: 'Error searching for product',
      error: error.message,
    });
  }
}

module.exports = { searchProduct };
