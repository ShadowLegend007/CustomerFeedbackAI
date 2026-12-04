// server/utils/browser.js
const puppeteer = require('puppeteer');
const { autoScroll } = require('./urlHelper');

let browser = null;
let launchPromise = null;
let browserQueue = Promise.resolve();
let idleTimer = null;

const IDLE_CLOSE_MS = Math.max(5000, parseInt(process.env.PUPPETEER_IDLE_CLOSE_MS || '20000', 10) || 20000);
const BLOCKED_RESOURCE_TYPES = new Set(['image', 'font', 'media', 'stylesheet', 'other']);
const BLOCKED_HOST_REGEX = /(?:doubleclick\.net|googlesyndication\.com|googletagmanager\.com|google-analytics\.com|amazon-adsystem\.com|criteo\.com|scorecardresearch\.com)/i;

function clearIdleClose() {
  if (idleTimer) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
}

function scheduleIdleClose() {
  clearIdleClose();
  idleTimer = setTimeout(() => {
    idleTimer = null;
    closeBrowser().catch(() => {});
  }, IDLE_CLOSE_MS);
  if (typeof idleTimer.unref === 'function') {
    idleTimer.unref();
  }
}

function enqueueBrowserTask(taskFn) {
  clearIdleClose();
  const next = browserQueue.then(taskFn, taskFn);
  browserQueue = next.catch(() => {});
  return next.finally(() => {
    scheduleIdleClose();
  });
}

function getLaunchConfig() {
  const defaultHeadless = process.env.RENDER ? 'shell' : 'new';
  const headlessEnv = String(process.env.PUPPETEER_HEADLESS || defaultHeadless).trim().toLowerCase();
  const headless =
    headlessEnv === 'false' || headlessEnv === '0'
      ? false
      : headlessEnv === 'shell'
      ? 'shell'
      : 'new';

  const defaultArgs = [
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--disable-accelerated-2d-canvas',
    '--no-first-run',
    '--no-zygote',
    '--disable-gpu',
    '--disable-software-rasterizer',
    '--disable-extensions',
    '--disable-background-networking',
    '--disable-default-apps',
    '--disable-sync',
    '--mute-audio',
    '--disable-blink-features=AutomationControlled',
    '--blink-settings=imagesEnabled=false',
    '--renderer-process-limit=1',
    '--js-flags=--max-old-space-size=128',
    '--lang=en-IN',
  ];

  const envArgs = process.env.PUPPETEER_ARGS
    ? process.env.PUPPETEER_ARGS.split(/[,\s]+/).filter(Boolean)
    : null;

  const config = {
    headless,
    args: envArgs && envArgs.length > 0 ? envArgs : defaultArgs,
  };

  if (process.env.PUPPETEER_EXECUTABLE_PATH) {
    config.executablePath = process.env.PUPPETEER_EXECUTABLE_PATH;
  }

  return config;
}

async function ensureBrowser() {
  if (browser && browser.isConnected()) {
    return browser;
  }

  if (browser && !browser.isConnected()) {
    console.warn('[BROWSER_WARN] Shared Puppeteer browser disconnected; relaunching...');
    browser = null;
  }

  if (launchPromise) {
    return launchPromise;
  }

  launchPromise = (async () => {
    try {
      const config = getLaunchConfig();
      const instance = await puppeteer.launch(config);
      instance.on('disconnected', () => {
        if (browser === instance) {
          console.warn('[BROWSER_WARN] Puppeteer browser disconnected');
          browser = null;
        }
      });
      browser = instance;
      console.log('[BROWSER] Puppeteer browser launched lazily');
      return browser;
    } catch (error) {
      console.error('[BROWSER_ERROR] Failed to launch Puppeteer browser:', error.message);
      browser = null;
      return null;
    } finally {
      launchPromise = null;
    }
  })();

  return launchPromise;
}

function getBrowser() {
  return browser && browser.isConnected() ? browser : null;
}

async function closeBrowser() {
  const current = browser;
  browser = null;
  if (current) {
    try {
      await current.close();
    } catch (e) {
      console.error('[BROWSER_ERROR] Error closing browser:', e.message);
    }
  }
}

async function fetchPageWithBrowser(targetUrl, options = {}) {
  return enqueueBrowserTask(async () => {
    const instance = await ensureBrowser();
    if (!instance) {
      throw new Error('Puppeteer browser unavailable');
    }

    const timeout = options.timeout || parseInt(process.env.PUPPETEER_TIMEOUT_MS || '14000', 10) || 14000;
    const maxPages = Math.max(1, parseInt(process.env.PUPPETEER_MAX_PAGES || '1', 10) || 1);
    const pageDelayMs = Math.max(200, parseInt(process.env.PUPPETEER_PAGE_DELAY_MS || '600', 10) || 600);
    const selectorTimeout = options.selectorTimeout || 3500;

    let page = null;
    try {
      page = await instance.newPage();
      await page.evaluateOnNewDocument(() => {
        Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
      });
      await page.setUserAgent(
        options.userAgent ||
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36'
      );
      await page.setViewport({ width: 1366, height: 768 });
      await page.setExtraHTTPHeaders({
        'Accept-Language': 'en-IN,en;q=0.9',
      });
      page.setDefaultNavigationTimeout(timeout);
      page.setDefaultTimeout(timeout);

      // Block heavy visual assets & analytics/ad trackers to stay well under 512MB RAM
      await page.setRequestInterception(true);
      page.on('request', (req) => {
        const resourceType = req.resourceType();
        if (BLOCKED_RESOURCE_TYPES.has(resourceType) || BLOCKED_HOST_REGEX.test(req.url())) {
          req.abort().catch(() => {});
        } else {
          req.continue().catch(() => {});
        }
      });

      await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout });

      const settleFrameContent = async () => {
        try {
          return { html: await page.content(), url: page.url() };
        } catch (err) {
          if (/detached Frame|Execution context was destroyed/i.test(err?.message || '')) {
            await new Promise((r) => setTimeout(r, 700));
            return { html: await page.content(), url: page.url() };
          }
          throw err;
        }
      };

      if (options.waitForSelector) {
        await page.waitForSelector(options.waitForSelector, { timeout: selectorTimeout }).catch(() => {});
      }
      if (options.waitForText) {
        const textList = Array.isArray(options.waitForText) ? options.waitForText : [options.waitForText];
        await page
          .waitForFunction(
            (targets) =>
              Boolean(
                document.body &&
                  document.body.innerText &&
                  targets.some((txt) => document.body.innerText.includes(txt))
              ),
            { timeout: selectorTimeout },
            textList
          )
          .catch(() => {});
      }

      if (!options.skipScroll) {
        await autoScroll(page, 2);
      }

      const initialPage = await settleFrameContent();
      const htmlPages = [initialPage.html];
      let finalUrl = initialPage.url;

      // Optional pagination up to configurable cap with polite delay
      if (options.nextPageSelector && maxPages > 1) {
        for (let p = 1; p < maxPages; p++) {
          const nextBtn = await page.$(options.nextPageSelector).catch(() => null);
          if (!nextBtn) break;
          await new Promise((r) => setTimeout(r, pageDelayMs));
          await Promise.all([
            page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: Math.min(timeout, 6000) }).catch(() => {}),
            nextBtn.click().catch(() => {}),
          ]);
          if (options.waitForSelector) {
            await page.waitForSelector(options.waitForSelector, { timeout: selectorTimeout }).catch(() => {});
          }
          await autoScroll(page, 2);
          const settledNext = await settleFrameContent();
          htmlPages.push(settledNext.html);
          finalUrl = settledNext.url;
        }
      }

      await page.close();
      page = null;

      return {
        html: htmlPages[0],
        htmlPages,
        finalUrl,
        source: 'puppeteer',
      };
    } catch (error) {
      if (page) {
        await page.close().catch(() => {});
      }
      if (/Target closed|Session closed|Connection closed/i.test(error?.message || '')) {
        await closeBrowser().catch(() => {});
      }
      throw error;
    }
  });
}

module.exports = {
  ensureBrowser,
  getBrowser,
  closeBrowser,
  fetchPageWithBrowser,
};
