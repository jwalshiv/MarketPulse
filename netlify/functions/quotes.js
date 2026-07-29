// Netlify Function: GET /api/quotes  ->  /.netlify/functions/quotes
// Pulls DJIA / S&P 500 / Nasdaq from Stooq's free feed (no API key).
// Note: in-memory cache below helps on warm invocations but Netlify
// Functions are stateless between cold starts, so caching here is a
// nice-to-have, not a guarantee (unlike the old always-on Express server).

const SYMBOLS = {
  djia: { symbol: '^dji', name: 'Dow Jones Industrial Average' },
  sp500: { symbol: '^spx', name: 'S&P 500' },
  nasdaq: { symbol: '^ndq', name: 'Nasdaq Composite' }
};

let quoteCache = { data: null, ts: 0 };
const QUOTE_TTL_MS = 45 * 1000;

async function fetchLast(symbol) {
  const url = `https://stooq.com/q/l/?s=${encodeURIComponent(symbol)}&f=sd2t2ohlc&h&e=csv`;
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`Stooq last-quote request failed (${res.status})`);
  const text = await res.text();
  const [headerLine, dataLine] = text.trim().split('\n');
  const headers = headerLine.split(',');
  const values = dataLine.split(',');
  const row = {};
  headers.forEach((h, i) => { row[h.trim()] = values[i]; });
  return row; // { Symbol, Date, Time, Open, High, Low, Close }
}

async function fetchDailyHistory(symbol) {
  const url = `https://stooq.com/q/d/l/?s=${encodeURIComponent(symbol)}&i=d`;
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`Stooq daily-history request failed (${res.status})`);
  const text = await res.text();
  const lines = text.trim().split('\n').filter(Boolean);
  return lines.slice(1).map(l => l.split(',')); // [Date,Open,High,Low,Close,Volume][]
}

async function getQuote(key) {
  const { symbol, name } = SYMBOLS[key];
  const [last, history] = await Promise.all([
    fetchLast(symbol),
    fetchDailyHistory(symbol)
  ]);

  const price = parseFloat(last.Close);
  const todayIdx = history.findIndex(r => r[0] === last.Date);
  const prevRow = todayIdx > 0 ? history[todayIdx - 1] : history[history.length - 1];
  const prevClose = parseFloat(prevRow[4]);
  const change = price - prevClose;
  const pct = prevClose ? (change / prevClose) * 100 : 0;

  const sparkSource = todayIdx > 0
    ? history.slice(Math.max(0, todayIdx - 19), todayIdx + 1)
    : history.slice(-20);
  const sparkline = sparkSource.map(r => parseFloat(r[4]));

  return { key, name, symbol, price, prevClose, change, pct, date: last.Date, time: last.Time, sparkline };
}

exports.handler = async function () {
  const headers = { 'Content-Type': 'application/json' };
  try {
    if (quoteCache.data && Date.now() - quoteCache.ts < QUOTE_TTL_MS) {
      return { statusCode: 200, headers, body: JSON.stringify(quoteCache.data) };
    }
    const [djia, sp500, nasdaq] = await Promise.all([
      getQuote('djia'),
      getQuote('sp500'),
      getQuote('nasdaq')
    ]);
    const data = { djia, sp500, nasdaq, fetchedAt: new Date().toISOString() };
    quoteCache = { data, ts: Date.now() };
    return { statusCode: 200, headers, body: JSON.stringify(data) };
  } catch (err) {
    console.error('quotes error:', err.message);
    if (quoteCache.data) {
      return { statusCode: 200, headers, body: JSON.stringify(quoteCache.data) };
    }
    return { statusCode: 502, headers, body: JSON.stringify({ error: 'Failed to fetch quotes', detail: err.message }) };
  }
};
