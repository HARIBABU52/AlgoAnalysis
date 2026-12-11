# AlgoAnalysis

Standalone Next.js application powered exclusively by the `/api/nifty50points` endpoint to display NIFTY 50 stock points contributions and percentage changes.

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3001](http://localhost:3001) in your browser.

## API Endpoint

- `GET /api/nifty50points` — Fetches live NIFTY 50 index contributor data (`indexContributionList`, `positiveIndexContributionList`, `negativeIndexContributionList`).
- Optional env variable `NIFTY50_POINTS_API_URL` overrides the upstream URL (defaults to `https://intradayscreener.com/api/indices/indexcontributors/NIFTY%2050`).
