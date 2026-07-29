// Netlify Function: GET /api/news  ->  /.netlify/functions/news
// Pulls market/Fed headlines from Google News RSS (no API key).

const { XMLParser } = require('fast-xml-parser');

let newsCache = { data: null, ts: 0 };
const NEWS_TTL_MS = 5 * 60 * 1000;
const NEWS_QUERIES = [
  'stock market today',
  'Federal Reserve interest rate decision',
  'Dow Jones S&P 500 Nasdaq'
];

async function fetchNewsForQuery(query, parser) {
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-US&gl=US&ceid=US:en`;
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`News request failed (${res.status})`);
  const xml = await res.text();
  const parsed = parser.parse(xml);
  const items = parsed?.rss?.channel?.item || [];
  return Array.isArray(items) ? items : [items];
}

exports.handler = async function () {
  const headers = { 'Content-Type': 'application/json' };
  try {
    if (newsCache.data && Date.now() - newsCache.ts < NEWS_TTL_MS) {
      return { statusCode: 200, headers, body: JSON.stringify(newsCache.data) };
    }
    const parser = new XMLParser();
    const batches = await Promise.all(NEWS_QUERIES.map(q => fetchNewsForQuery(q, parser)));

    const seen = new Set();
    const items = batches.flat()
      .map(item => ({
        title: item.title,
        link: item.link,
        source: (item.source && item.source['#text']) || item.source || '',
        pubDate: item.pubDate
      }))
      .filter(item => {
        if (!item.title || seen.has(item.title)) return false;
        seen.add(item.title);
        return true;
      })
      .sort((a, b) => new Date(b.pubDate) - new Date(a.pubDate))
      .slice(0, 6);

    newsCache = { data: items, ts: Date.now() };
    return { statusCode: 200, headers, body: JSON.stringify(items) };
  } catch (err) {
    console.error('news error:', err.message);
    if (newsCache.data) {
      return { statusCode: 200, headers, body: JSON.stringify(newsCache.data) };
    }
    return { statusCode: 502, headers, body: JSON.stringify({ error: 'Failed to fetch news', detail: err.message }) };
  }
};
