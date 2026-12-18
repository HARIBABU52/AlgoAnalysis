export const NIFTY50_WEIGHTS = [
  { symbol: "HDFCBANK", weight: 11.09 },
  { symbol: "ICICIBANK", weight: 9.99 },
  { symbol: "RELIANCE", weight: 7.65 },
  { symbol: "BHARTIARTL", weight: 5.40 },
  { symbol: "LT", weight: 4.06 },
  { symbol: "SBIN", weight: 3.98 },
  { symbol: "INFY", weight: 3.46 },
  { symbol: "AXISBANK", weight: 3.31 },
  { symbol: "KOTAKBANK", weight: 3.11 },
  { symbol: "M&M", weight: 2.59 },
  { symbol: "BAJFINANCE", weight: 2.52 },
  { symbol: "ITC", weight: 2.48 },
  { symbol: "ETERNAL", weight: 2.29 },
  { symbol: "TCS", weight: 2.19 },
  { symbol: "SUNPHARMA", weight: 1.72 },
  { symbol: "TITAN", weight: 1.61 },
  { symbol: "HINDUNILVR", weight: 1.57 },
  { symbol: "MARUTI", weight: 1.49 },
  { symbol: "BSE", weight: 1.37 },
  { symbol: "NTPC", weight: 1.32 },
  { symbol: "ULTRACEMCO", weight: 1.25 },
  { symbol: "HCLTECH", weight: 1.25 },
  { symbol: "BEL", weight: 1.22 },
  { symbol: "ADANIPORTS", weight: 1.20 },
  { symbol: "TATASTEEL", weight: 1.14 },
  { symbol: "HINDALCO", weight: 1.11 },
  { symbol: "SHRIRAMFIN", weight: 1.09 },
  { symbol: "JSWSTEEL", weight: 1.06 },
  { symbol: "INDIGO", weight: 1.06 },
  { symbol: "POWERGRID", weight: 1.05 },
  { symbol: "GRASIM", weight: 1.01 },
  { symbol: "TECHM", weight: 1.00 },
  { symbol: "BAJAJ-AUTO", weight: 0.95 },
  { symbol: "ASIANPAINT", weight: 0.95 },
  { symbol: "EICHERMOT", weight: 0.92 },
  { symbol: "TRENT", weight: 0.91 },
  { symbol: "BAJAJFINSV", weight: 0.91 },
  { symbol: "NESTLEIND", weight: 0.78 },
  { symbol: "COALINDIA", weight: 0.77 },
  { symbol: "APOLLOHOSP", weight: 0.77 },
  { symbol: "ADANIENT", weight: 0.74 },
  { symbol: "ONGC", weight: 0.72 },
  { symbol: "SBILIFE", weight: 0.70 },
  { symbol: "DRREDDY", weight: 0.69 },
  { symbol: "CIPLA", weight: 0.68 },
  { symbol: "MAXHEALTH", weight: 0.65 },
  { symbol: "JIOFIN", weight: 0.63 },
  { symbol: "TATACONSUM", weight: 0.60 },
  { symbol: "HDFCLIFE", weight: 0.53 },
  { symbol: "TMPV", weight: 0.45 },
];

export const WEIGHT_MAP = new Map(NIFTY50_WEIGHTS.map((w) => [w.symbol, w.weight]));

/**
 * Computes current Positive, Negative, and Net contribution totals for Top 5, Top 10,
 * and Remaining 11-50 NIFTY 50 stocks from the live indexContributionList.
 */
export function computeLiveCohortSummary(allList) {
  const map = new Map();
  if (Array.isArray(allList)) {
    for (const item of allList) {
      if (item?.symbol) map.set(item.symbol, Number(item.contribution) || 0);
    }
  }

  const summarize = (defs, key, label) => {
    let pos = 0;
    let neg = 0;
    let posCount = 0;
    let negCount = 0;
    let weightPct = 0;
    for (const d of defs) {
      weightPct += d.weight;
      const c = map.get(d.symbol) ?? 0;
      if (c > 0) {
        pos += c;
        posCount += 1;
      } else if (c < 0) {
        neg += c;
        negCount += 1;
      }
    }
    return {
      key,
      label,
      weightPct,
      pos,
      neg,
      net: pos + neg,
      posCount,
      negCount,
      total: defs.length,
    };
  };

  return [
    summarize(NIFTY50_WEIGHTS.slice(0, 5), "top5", "Top 5"),
    summarize(NIFTY50_WEIGHTS.slice(0, 10), "top10", "Top 10"),
    summarize(NIFTY50_WEIGHTS.slice(10), "rest", "Remaining 11–50"),
  ];
}
