// server/utils/urlHelper.js

function normalizeUrl(inputUrl) {
  try {
    if (!inputUrl) return null;

    let cleanUrl = inputUrl.trim();

    if (!cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://')) {
      cleanUrl = 'https://' + cleanUrl;
    }

    const urlObj = new URL(cleanUrl);
    return urlObj.toString();
  } catch (error) {
    console.error(`Error normalizing URL ${inputUrl}:`, error.message);
    return inputUrl;
  }
}

// Fast non-blocking auto-scroll (max ~800ms)
async function autoScroll(page, maxScrolls = 5) {
  try {
    await page.evaluate(async (max) => {
      await new Promise((resolve) => {
        let count = 0;
        const distance = 400;
        const timer = setInterval(() => {
          window.scrollBy(0, distance);
          count++;
          if (count >= max || window.scrollY + window.innerHeight >= document.body.scrollHeight) {
            clearInterval(timer);
            resolve();
          }
        }, 150);
      });
    }, maxScrolls);
  } catch {
    // ignore scroll errors
  }
}

module.exports = {
  normalizeUrl,
  autoScroll,
};
