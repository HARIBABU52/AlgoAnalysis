export const NIFTY50_WEIGHTS = [
  { symbol: "HDFCBANK", weight: 11.09, sector: "Private Banks", optionSlug: "hdfcbank" },
  { symbol: "ICICIBANK", weight: 9.99, sector: "Private Banks", optionSlug: "icicibank" },
  { symbol: "RELIANCE", weight: 7.65, sector: "Oil & Gas", optionSlug: "reliance" },
  { symbol: "BHARTIARTL", weight: 5.40, sector: "Telecom", optionSlug: "bhartiartl" },
  { symbol: "LT", weight: 4.06, sector: "Capital Goods", optionSlug: "lt" },
  { symbol: "SBIN", weight: 3.98, sector: "PSU Banks", optionSlug: "sbin" },
  { symbol: "INFY", weight: 3.46, sector: "IT", optionSlug: "infy" },
  { symbol: "AXISBANK", weight: 3.31, sector: "Private Banks", optionSlug: "axisbank" },
  { symbol: "KOTAKBANK", weight: 3.11, sector: "Private Banks", optionSlug: "kotakbank" },
  { symbol: "M&M", weight: 2.59, sector: "Auto", optionSlug: "mm" },
  { symbol: "BAJFINANCE", weight: 2.52, sector: "NBFC", optionSlug: "bajfinance" },
  { symbol: "ITC", weight: 2.48, sector: "FMCG", optionSlug: "itc" },
  { symbol: "ETERNAL", weight: 2.29, sector: "Consumer Services", optionSlug: "eternal" },
  { symbol: "TCS", weight: 2.19, sector: "IT", optionSlug: "tcs" },
  { symbol: "SUNPHARMA", weight: 1.72, sector: "Pharma", optionSlug: "sunpharma" },
  { symbol: "TITAN", weight: 1.61, sector: "Consumer Durables", optionSlug: "titan" },
  { symbol: "HINDUNILVR", weight: 1.57, sector: "FMCG", optionSlug: "hindunilvr" },
  { symbol: "MARUTI", weight: 1.49, sector: "Auto", optionSlug: "maruti" },
  { symbol: "BSE", weight: 1.37, sector: "Capital Markets", optionSlug: "bse" },
  { symbol: "NTPC", weight: 1.32, sector: "Power", optionSlug: "ntpc" },
  { symbol: "ULTRACEMCO", weight: 1.25, sector: "Cement", optionSlug: "ultracemco" },
  { symbol: "HCLTECH", weight: 1.25, sector: "IT", optionSlug: "hcltech" },
  { symbol: "BEL", weight: 1.22, sector: "Capital Goods", optionSlug: "bel" },
  { symbol: "ADANIPORTS", weight: 1.20, sector: "Infrastructure", optionSlug: "adaniports" },
  { symbol: "TATASTEEL", weight: 1.14, sector: "Metal", optionSlug: "tatasteel" },
  { symbol: "HINDALCO", weight: 1.11, sector: "Metal", optionSlug: "hindalco" },
  { symbol: "SHRIRAMFIN", weight: 1.09, sector: "NBFC", optionSlug: "shriramfin" },
  { symbol: "JSWSTEEL", weight: 1.06, sector: "Metal", optionSlug: "jswsteel" },
  { symbol: "INDIGO", weight: 1.06, sector: "Aviation", optionSlug: "indigo" },
  { symbol: "POWERGRID", weight: 1.05, sector: "Power", optionSlug: "powergrid" },
  { symbol: "GRASIM", weight: 1.01, sector: "Cement", optionSlug: "grasim" },
  { symbol: "TECHM", weight: 1.00, sector: "IT", optionSlug: "techm" },
  { symbol: "BAJAJ-AUTO", weight: 0.95, sector: "Auto", optionSlug: "bajaj-auto" },
  { symbol: "ASIANPAINT", weight: 0.95, sector: "Consumer Durables", optionSlug: "asianpaint" },
  { symbol: "EICHERMOT", weight: 0.92, sector: "Auto", optionSlug: "eichermot" },
  { symbol: "TRENT", weight: 0.91, sector: "Consumer Services", optionSlug: "trent" },
  { symbol: "BAJAJFINSV", weight: 0.91, sector: "NBFC", optionSlug: "bajajfinsv" },
  { symbol: "NESTLEIND", weight: 0.78, sector: "FMCG", optionSlug: "nestleind" },
  { symbol: "COALINDIA", weight: 0.77, sector: "Metal", optionSlug: "coalindia" },
  { symbol: "APOLLOHOSP", weight: 0.77, sector: "Healthcare", optionSlug: "apollohosp" },
  { symbol: "ADANIENT", weight: 0.74, sector: "Metal", optionSlug: "adanient" },
  { symbol: "ONGC", weight: 0.72, sector: "Oil & Gas", optionSlug: "ongc" },
  { symbol: "SBILIFE", weight: 0.70, sector: "Insurance", optionSlug: "sbilife" },
  { symbol: "DRREDDY", weight: 0.69, sector: "Pharma", optionSlug: "drreddy" },
  { symbol: "CIPLA", weight: 0.68, sector: "Pharma", optionSlug: "cipla" },
  { symbol: "MAXHEALTH", weight: 0.65, sector: "Healthcare", optionSlug: "maxhealth" },
  { symbol: "JIOFIN", weight: 0.63, sector: "NBFC", optionSlug: "jiofin" },
  { symbol: "TATACONSUM", weight: 0.60, sector: "FMCG", optionSlug: "tataconsum" },
  { symbol: "HDFCLIFE", weight: 0.53, sector: "Insurance", optionSlug: "hdfclife" },
  { symbol: "TMPV", weight: 0.45, sector: "Auto", optionSlug: "tmpv" },
];

const FALLBACK_SECTORS = {
  INDUSINDBK: "Private Banks",
  WIPRO: "IT",
  LTIM: "IT",
  TATAMOTORS: "Auto",
  HEROMOTOCO: "Auto",
  BPCL: "Oil & Gas",
};

export const WEIGHT_MAP = new Map(NIFTY50_WEIGHTS.map((w) => [w.symbol, w.weight]));
export const SECTOR_MAP = new Map(NIFTY50_WEIGHTS.map((w) => [w.symbol, w.sector]));
const OPTION_SLUG_MAP = new Map(NIFTY50_WEIGHTS.map((w) => [w.symbol, w.optionSlug]));

export function getStockSector(symbol) {
  const key = (symbol || "").toUpperCase();
  return SECTOR_MAP.get(key) || FALLBACK_SECTORS[key] || "Other";
}

export function getOptionChainUrl(symbol) {
  const key = (symbol || "").toUpperCase();
  const slug =
    OPTION_SLUG_MAP.get(key) ||
    key.replace(/&/g, "").toLowerCase();
  return `https://www.quantsapp.com/option-chain/${slug}`;
}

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

function buildSectorBucketMap(list) {
  const buckets = new Map();
  if (!Array.isArray(list)) return buckets;
  for (const item of list) {
    if (!item?.symbol) continue;
    const sym = item.symbol;
    const sector = getStockSector(sym);
    const contrib = Number(item.contribution) || 0;
    const pct = Number(item.changepct) || 0;
    const weight = WEIGHT_MAP.get(sym) || 0;

    if (!buckets.has(sector)) {
      buckets.set(sector, {
        sector,
        stockCount: 0,
        weightPct: 0,
        pctSum: 0,
        netPts: 0,
        posCount: 0,
        negCount: 0,
        topSymbol: sym,
        topAbs: Math.abs(contrib),
      });
    }
    const b = buckets.get(sector);
    b.stockCount += 1;
    b.weightPct += weight;
    b.pctSum += pct;
    b.netPts += contrib;
    if (contrib > 0) b.posCount += 1;
    else if (contrib < 0) b.negCount += 1;
    if (Math.abs(contrib) > b.topAbs) {
      b.topAbs = Math.abs(contrib);
      b.topSymbol = sym;
    }
  }
  for (const b of buckets.values()) {
    b.avgPct = b.stockCount > 0 ? b.pctSum / b.stockCount : 0;
  }
  return buckets;
}

/**
 * Computes fast live 20 NSE industry sector metrics (simple average % change, net NIFTY pts,
 * breadth, and delta vs previous stored live snapshot).
 */
export function computeLiveSectorSummary(allList, prevList = null) {
  const curBuckets = buildSectorBucketMap(allList);
  const prevBuckets = Array.isArray(prevList) && prevList.length > 0 ? buildSectorBucketMap(prevList) : null;

  const sectors = [...curBuckets.values()].map((b) => {
    const prev = prevBuckets?.get(b.sector) || null;
    return {
      sector: b.sector,
      stockCount: b.stockCount,
      weightPct: b.weightPct,
      avgPct: b.avgPct,
      netPts: b.netPts,
      posCount: b.posCount,
      negCount: b.negCount,
      topSymbol: b.topSymbol,
      deltaPts: prev ? b.netPts - prev.netPts : null,
      deltaAvgPct: prev ? b.avgPct - prev.avgPct : null,
    };
  });

  sectors.sort((a, b) => Math.abs(b.netPts) - Math.abs(a.netPts));
  return sectors;
}
