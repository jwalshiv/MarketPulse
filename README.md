# Market Pulse

A live dashboard for DJIA, S&P 500, and Nasdaq — daily change, an animated
20-day sparkline, and the latest market/Fed headlines. Deploys to Netlify
as a static site + two serverless Functions, no separate backend to run.

## How it works

- `netlify/functions/quotes.js` — pulls current price + previous close for
  each index from Stooq's free feed (no API key, delayed roughly 15
  minutes). Exposed at `/api/quotes` via a redirect in `netlify.toml`.
- `netlify/functions/news.js` — pulls market/Fed headlines from Google News
  RSS (no API key). Exposed at `/api/news`.
- `public/index.html` — the frontend. Polls `/api/quotes` every 60s and
  `/api/news` every 5 min, and animates the charts in on scroll.

Both functions serve their last good cached response if a fetch fails, so a
hiccup upstream won't blank the page. Note: unlike an always-on server,
Netlify Functions can cold-start, so the in-memory cache is a nice-to-have,
not a guarantee — occasional slightly-slower first loads are normal.

## Deploy to Netlify

Because this project uses serverless Functions, drag-and-drop (Netlify
Drop) won't pick them up — you need a Git-connected deploy so Netlify's
build system can bundle them. Steps:

1. Push this whole folder to a GitHub repo.
2. Go to **app.netlify.com** → **Add new site** → **Import an existing
   project** → connect GitHub → pick the repo.
3. Build settings (Netlify should auto-detect these from `netlify.toml`,
   but confirm):
   - Build command: *(leave blank — nothing to build)*
   - Publish directory: `public`
   - Functions directory: `netlify/functions`
4. Deploy. Netlify installs `fast-xml-parser` from `package.json`
   automatically and bundles both functions.
5. Visit the Netlify URL, confirm the cards and headlines load.
6. On your iPhone: open the URL in **Safari** → Share → **Add to Home
   Screen**.

## Local testing (optional, needs Netlify CLI)

```bash
npm install -g netlify-cli
npm install
netlify dev
```

This runs the functions and the static site together on localhost, the
same way they'll behave in production.

## Swapping in a real-time data source later

Replace the `fetchLast` / `fetchDailyHistory` calls inside
`netlify/functions/quotes.js` with a paid provider (Twelve Data, Finnhub,
Polygon, etc.) — keep the same return shape and the frontend needs no
changes.

## Notes

- This is a personal information dashboard, not a trading tool.
- Google News RSS and Stooq are unofficial/free feeds and can change
  behavior without notice. Check the function logs in the Netlify
  dashboard (Site → Functions → view logs) if data stops loading.
