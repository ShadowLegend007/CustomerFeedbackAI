// server/utils/keepAlive.js
const axios = require('axios');
const cron = require('node-cron');

const KEEP_ALIVE_CRON = '*/14 * * * *';

function resolveKeepAliveUrl(baseUrl) {
  const raw = String(
    baseUrl !== undefined
      ? baseUrl
      : process.env.KEEP_ALIVE_URL || process.env.RENDER_EXTERNAL_URL || ''
  ).trim();

  if (!raw || !/^https?:\/\//i.test(raw)) {
    return null;
  }

  const trimmed = raw.replace(/\/+$/, '');
  return /\/api\/health$/i.test(trimmed) ? trimmed : `${trimmed}/api/health`;
}

async function pingKeepAlive(targetUrl, httpClient = axios) {
  try {
    const res = await httpClient.get(targetUrl, { timeout: 10000 });
    console.log(`[KEEP-ALIVE] Pinged ${targetUrl} (${res?.status || 200})`);
  } catch (err) {
    console.warn(`[KEEP-ALIVE] Ping failed for ${targetUrl}: ${err.message}`);
  }
}

function startKeepAlive({ url, httpClient = axios } = {}) {
  const targetUrl = resolveKeepAliveUrl(url);
  if (!targetUrl) {
    console.log('[KEEP-ALIVE] Skipped (set RENDER_EXTERNAL_URL or KEEP_ALIVE_URL to enable)');
    return null;
  }

  const task = cron.schedule(
    KEEP_ALIVE_CRON,
    () => pingKeepAlive(targetUrl, httpClient),
    { noOverlap: true }
  );

  console.log(`[KEEP-ALIVE] Scheduled (${KEEP_ALIVE_CRON}) -> ${targetUrl}`);
  return task;
}

module.exports = {
  KEEP_ALIVE_CRON,
  resolveKeepAliveUrl,
  pingKeepAlive,
  startKeepAlive,
};
