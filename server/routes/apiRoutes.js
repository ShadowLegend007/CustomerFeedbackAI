// server/routes/apiRoutes.js
const express = require('express');
const router = express.Router();

const { getHealth } = require('../controllers/healthController');
const { searchProduct } = require('../controllers/searchController');
const { analyzeUrl } = require('../controllers/urlController');

// Health check
router.get('/health', getHealth);

// Product search by name
router.get('/search/:productName', searchProduct);

// Product search by URL
router.post('/url', analyzeUrl);

module.exports = router;

