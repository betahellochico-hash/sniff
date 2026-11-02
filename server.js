const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const projectRoot = __dirname;
const root = path.join(projectRoot, 'public');
const publicFiles = new Set(['index.html', 'dashboard.js', 'styles.css', 'vercel-analytics.js']);
const mimeTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
};

function loadEnvFile() {
  const file = path.join(projectRoot, '.env');
  if (!fs.existsSync(file)) return;

  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match || match[1].startsWith('#') || process.env[match[1]] !== undefined) continue;
    process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

function getPostHogSettings() {
  const projectId = process.env.POSTHOG_PROJECT_ID || '';
  const personalApiKey = process.env.POSTHOG_PERSONAL_API_KEY || '';
  const appHost = (process.env.POSTHOG_APP_HOST || 'https://us.posthog.com').replace(/\/+$/, '');
  const missing = [];

  if (!/^\d+$/.test(projectId)) missing.push('POSTHOG_PROJECT_ID');
  if (!personalApiKey) missing.push('POSTHOG_PERSONAL_API_KEY');
  if (!['https://us.posthog.com', 'https://eu.posthog.com'].includes(appHost)) {
    missing.push('POSTHOG_APP_HOST (use https://us.posthog.com or https://eu.posthog.com)');
  }

  return { projectId, personalApiKey, appHost, missing };
}

function queryPayload(query) {
  return { query: { kind: 'HogQLQuery', query } };
}

async function runQuery(settings, query) {
  const url = `${settings.appHost}/api/projects/${settings.projectId}/query/`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${settings.personalApiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(queryPayload(query)),
    signal: AbortSignal.timeout(45000)
  });

  if (!response.ok) {
    const detail = await response.text();
    console.error(`PostHog query failed (${response.status}): ${detail.slice(0, 500)}`);
    throw new Error(`PostHog query failed with HTTP ${response.status}. Check the project ID and Query Read API key.`);
  }

  const result = await response.json();
  if (!Array.isArray(result.columns) || !Array.isArray(result.results)) {
    throw new Error('PostHog returned an unexpected query response.');
  }

  return result.results.map((row) => Object.fromEntries(
    result.columns.map((column, index) => [column, row[index]])
  ));
}

async function readAnalytics(settings, days) {
  const rangeFilter = `timestamp >= now() - INTERVAL ${days} DAY`;
  const siteFilter = `properties.site IN ('buscar', 'tahmeed')`;
  const eventFilter = `event IN ('page_view', 'site_click', 'whatsapp_redirect')`;
  const commonFilter = `${rangeFilter} AND ${siteFilter} AND ${eventFilter}`;

  const [daily, visitors, recent, browsers, popularClicks] = await Promise.all([
    runQuery(settings, `
      SELECT
        toDate(timestamp) AS day,
        properties.site AS site,
        event,
        count() AS event_count,
        sumIf(toFloatOrZero(properties.fare_kes), event = 'whatsapp_redirect') AS booking_value_kes
      FROM events
      WHERE ${commonFilter}
      GROUP BY day, site, event
      ORDER BY day ASC
      LIMIT 1000
    `),
    runQuery(settings, `
      SELECT
        properties.site AS site,
        uniqIf(distinct_id, event = 'page_view') AS unique_visitors
      FROM events
      WHERE ${commonFilter}
      GROUP BY site
      LIMIT 10
    `),
    runQuery(settings, `
      SELECT
        timestamp,
        properties.site AS site,
        event,
        properties.page_path AS page_path,
        properties.click_label AS click_label,
        properties.source AS source,
        properties.route AS route,
        properties.fare_kes AS fare_kes
      FROM events
      WHERE ${commonFilter}
      ORDER BY timestamp DESC
      LIMIT 50
    `),
    runQuery(settings, `
      SELECT
        properties.site AS site,
        if(empty(properties.$browser), 'Unknown browser', properties.$browser) AS browser,
        countIf(event = 'page_view') AS page_views,
        uniqIf(distinct_id, event = 'page_view') AS visitors
      FROM events
      WHERE ${commonFilter}
      GROUP BY site, browser
      ORDER BY page_views DESC
      LIMIT 30
    `),
    runQuery(settings, `
      SELECT
        properties.site AS site,
        if(empty(properties.click_label), if(empty(properties.source), 'Unlabeled click', properties.source), properties.click_label) AS click_label,
        properties.page_path AS page_path,
        count() AS clicks
      FROM events
      WHERE ${commonFilter} AND event = 'site_click'
      GROUP BY site, click_label, page_path
      ORDER BY clicks DESC
      LIMIT 30
    `)
  ]);

  const summaryBySite = new Map();
  for (const row of daily) {
    const site = String(row.site);
    if (!['buscar', 'tahmeed'].includes(site)) continue;
    const summary = summaryBySite.get(site) || {
      site,
      page_views: 0,
      clicks: 0,
      whatsapp_clicks: 0,
      booking_value_kes: 0
    };
    const eventCount = Number(row.event_count) || 0;
    if (row.event === 'page_view') summary.page_views += eventCount;
    if (row.event === 'site_click') summary.clicks += eventCount;
    if (row.event === 'whatsapp_redirect') {
      summary.whatsapp_clicks += eventCount;
      summary.booking_value_kes += Number(row.booking_value_kes) || 0;
    }
    summaryBySite.set(site, summary);
  }

  for (const row of visitors) {
    const site = String(row.site);
    if (!['buscar', 'tahmeed'].includes(site)) continue;
    const summary = summaryBySite.get(site) || {
      site,
      page_views: 0,
      clicks: 0,
      whatsapp_clicks: 0,
      booking_value_kes: 0
    };
    summary.unique_visitors = Number(row.unique_visitors) || 0;
    summaryBySite.set(site, summary);
  }

  return { summary: [...summaryBySite.values()], daily, recent, browsers, popular_clicks: popularClicks };
}

function sendJson(response, status, data) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  response.end(JSON.stringify(data));
}

function serveStatic(requestPath, response) {
  let pathname;
  try {
    pathname = decodeURIComponent(requestPath);
  } catch (error) {
    response.writeHead(400);
    response.end('Bad request');
    return;
  }

  const requested = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  if (!publicFiles.has(requested)) {
    response.writeHead(404);
    response.end('Not found');
    return;
  }
  const file = path.resolve(root, requested);
  const relative = path.relative(root, file);

  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    response.writeHead(403);
    response.end('Forbidden');
    return;
  }

  let stat;
  try {
    stat = fs.statSync(file);
  } catch (error) {
    response.writeHead(404);
    response.end('Not found');
    return;
  }

  if (!stat.isFile()) {
    response.writeHead(404);
    response.end('Not found');
    return;
  }

  response.writeHead(200, {
    'Content-Type': mimeTypes[path.extname(file)] || 'application/octet-stream',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'self'; connect-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; base-uri 'none'; frame-ancestors 'none'"
  });
  fs.createReadStream(file).pipe(response);
}

async function handleApiRequest(request, response) {
  const url = new URL(request.url, 'http://127.0.0.1');
  if (request.method !== 'GET') {
    sendJson(response, 405, { error: 'Method not allowed.' });
    return;
  }

  if (url.pathname === '/api/status') {
    const settings = getPostHogSettings();
    sendJson(response, 200, { connected: settings.missing.length === 0, missing: settings.missing });
    return;
  }

  if (url.pathname === '/api/analytics') {
    const days = Number(url.searchParams.get('days') || '30');
    if (![7, 30, 90].includes(days)) {
      sendJson(response, 400, { error: 'Choose a reporting range of 7, 30, or 90 days.' });
      return;
    }

    const settings = getPostHogSettings();
    if (settings.missing.length) {
      sendJson(response, 503, {
        error: 'Connect the dashboard to PostHog by setting its server environment variables.',
        missing: settings.missing
      });
      return;
    }

    try {
      sendJson(response, 200, await readAnalytics(settings, days));
    } catch (error) {
      console.error(error);
      sendJson(response, 502, { error: error.message || 'Could not load analytics from PostHog.' });
    }
    return;
  }

  if (url.pathname.startsWith('/api/')) {
    sendJson(response, 404, { error: 'API endpoint not found.' });
  }
}

if (require.main === module) {
  loadEnvFile();
  const port = Number(process.env.PORT || 4170);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be a valid TCP port between 1 and 65535.');
  }

  const server = http.createServer(async (request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1');
    if (url.pathname.startsWith('/api/')) {
      await handleApiRequest(request, response);
      return;
    }
    if (request.method !== 'GET') {
      sendJson(response, 405, { error: 'Method not allowed.' });
      return;
    }
    serveStatic(url.pathname, response);
  });

  server.listen(port, '127.0.0.1', () => {
    console.log(`Tahmeed + BUSCAR analytics dashboard: http://127.0.0.1:${port}`);
  });

  server.on('error', (error) => {
    console.error('Dashboard server failed:', error);
    process.exitCode = 1;
  });
}

module.exports = { handleApiRequest };
