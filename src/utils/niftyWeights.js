export const NIFTY50_WEIGHTS = [
  { symbol: "HDFCBANK", weight: 11.09, sector: "Banks & Fin", optionSlug: "hdfcbank" },
  { symbol: "ICICIBANK", weight: 9.99, sector: "Banks & Fin", optionSlug: "icicibank" },
  { symbol: "RELIANCE", weight: 7.65, sector: "Energy & Power", optionSlug: "reliance" },
  { symbol: "BHARTIARTL", weight: 5.40, sector: "Telecom", optionSlug: "bhartiartl" },
  { symbol: "LT", weight: 4.07, sector: "Cement & Co", optionSlug: "lt" },
  { symbol: "SBIN", weight: 3.98, sector: "Banks & Fin", optionSlug: "sbin" },
  { symbol: "INFY", weight: 3.46, sector: "IT", optionSlug: "infy" },
  { symbol: "AXISBANK", weight: 3.31, sector: "Banks & Fin", optionSlug: "axisbank" },
  { symbol: "KOTAKBANK", weight: 3.12, sector: "Banks & Fin", optionSlug: "kotakbank" },
  { symbol: "M&M", weight: 2.59, sector: "Auto", optionSlug: "mm" },
  { symbol: "BAJFINANCE", weight: 2.48, sector: "Banks & Fin", optionSlug: "bajfinance" },
  { symbol: "ITC", weight: 2.48, sector: "FMCG", optionSlug: "itc" },
  { symbol: "ETERNAL", weight: 2.29, sector: "Services", optionSlug: "eternal" },
  { symbol: "TCS", weight: 2.20, sector: "IT", optionSlug: "tcs" },
  { symbol: "SUNPHARMA", weight: 1.73, sector: "Healthcare", optionSlug: "sunpharma" },
  { symbol: "TITAN", weight: 1.61, sector: "Services", optionSlug: "titan" },
  { symbol: "HINDUNILVR", weight: 1.58, sector: "FMCG", optionSlug: "hindunilvr" },
  { symbol: "MARUTI", weight: 1.49, sector: "Auto", optionSlug: "maruti" },
  { symbol: "BSE", weight: 1.37, sector: "Banks & Fin", optionSlug: "bse" },
  { symbol: "NTPC", weight: 1.32, sector: "Energy & Power", optionSlug: "ntpc" },
  { symbol: "ULTRACEMCO", weight: 1.25, sector: "Cement & Co", optionSlug: "ultracemco" },
  { symbol: "HCLTECH", weight: 1.25, sector: "IT", optionSlug: "hcltech" },
  { symbol: "BEL", weight: 1.22, sector: "Auto", optionSlug: "bel" },
  { symbol: "ADANIPORTS", weight: 1.20, sector: "Services", optionSlug: "adaniports" },
  { symbol: "TATASTEEL", weight: 1.14, sector: "Metals", optionSlug: "tatasteel" },
  { symbol: "HINDALCO", weight: 1.11, sector: "Metals", optionSlug: "hindalco" },
  { symbol: "SHRIRAMFIN", weight: 1.09, sector: "Banks & Fin", optionSlug: "shriramfin" },
  { symbol: "JSWSTEEL", weight: 1.06, sector: "Metals", optionSlug: "jswsteel" },
  { symbol: "INDIGO", weight: 1.06, sector: "Services", optionSlug: "indigo" },
  { symbol: "POWERGRID", weight: 1.05, sector: "Energy & Power", optionSlug: "powergrid" },
  { symbol: "GRASIM", weight: 1.01, sector: "Cement & Co", optionSlug: "grasim" },
  { symbol: "TECHM", weight: 1.00, sector: "IT", optionSlug: "techm" },
  { symbol: "BAJAJ-AUTO", weight: 0.95, sector: "Auto", optionSlug: "bajaj-auto" },
  { symbol: "ASIANPAINT", weight: 0.95, sector: "Cement & Co", optionSlug: "asianpaint" },
  { symbol: "EICHERMOT", weight: 0.92, sector: "Auto", optionSlug: "eichermot" },
  { symbol: "TRENT", weight: 0.91, sector: "Services", optionSlug: "trent" },
  { symbol: "BAJAJFINSV", weight: 0.91, sector: "Banks & Fin", optionSlug: "bajajfinsv" },
  { symbol: "NESTLEIND", weight: 0.79, sector: "FMCG", optionSlug: "nestleind" },
  { symbol: "COALINDIA", weight: 0.77, sector: "Energy & Power", optionSlug: "coalindia" },
  { symbol: "APOLLOHOSP", weight: 0.77, sector: "Healthcare", optionSlug: "apollohosp" },
  { symbol: "ADANIENT", weight: 0.74, sector: "Metals", optionSlug: "adanient" },
  { symbol: "ONGC", weight: 0.72, sector: "Energy & Power", optionSlug: "ongc" },
  { symbol: "SBILIFE", weight: 0.70, sector: "Banks & Fin", optionSlug: "sbilife" },
  { symbol: "DRREDDY", weight: 0.69, sector: "Healthcare", optionSlug: "drreddy" },
  { symbol: "CIPLA", weight: 0.68, sector: "Healthcare", optionSlug: "cipla" },
  { symbol: "MAXHEALTH", weight: 0.65, sector: "Healthcare", optionSlug: "maxhealth" },
  { symbol: "JIOFIN", weight: 0.61, sector: "Banks & Fin", optionSlug: "jiofin" },
  { symbol: "TATACONSUM", weight: 0.60, sector: "FMCG", optionSlug: "tataconsum" },
  { symbol: "HDFCLIFE", weight: 0.53, sector: "Banks & Fin", optionSlug: "hdfclife" },
  { symbol: "TMPV", weight: 0.45, sector: "Auto", optionSlug: "tmpv" },
];

const FALLBACK_SECTORS = {
  INDUSINDBK: "Banks & Fin",
  WIPRO: "IT",
  LTIM: "IT",
  TATAMOTORS: "Auto",
  HEROMOTOCO: "Auto",
  BPCL: "Energy & Power",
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

/**
 * Computes 1-glance CE/PE index alignment verdict and live fast-mover triggers
 * from live NIFTY contributions, previous state ticks, and optional DB 1m/5m windows.
 */
export function computeFastTradeRadar({ allList, prevList = null, pulseWindows = null }) {
  if (!Array.isArray(allList) || allList.length === 0) return null;

  let niftyNet = 0;
  let posCount = 0;
  let negCount = 0;
  const curMap = new Map();
  for (const item of allList) {
    if (!item?.symbol) continue;
    const c = Number(item.contribution) || 0;
    niftyNet += c;
    if (c > 0) posCount += 1;
    else if (c < 0) negCount += 1;
    curMap.set(item.symbol, {
      symbol: item.symbol,
      sector: getStockSector(item.symbol),
      weight: WEIGHT_MAP.get(item.symbol) ?? 0,
      contribution: c,
      changepct: Number(item.changepct) || 0,
      ltp: Number(item.ltp) || 0,
    });
  }

  const cohorts = computeLiveCohortSummary(allList);
  const top5Net = cohorts.find((c) => c.key === "top5")?.net ?? 0;
  const top10Net = cohorts.find((c) => c.key === "top10")?.net ?? 0;

  const sectors = computeLiveSectorSummary(allList, prevList);
  const secMap = new Map(sectors.map((s) => [s.sector, s]));
  const banksNet = secMap.get("Banks & Fin")?.netPts ?? 0;
  const itNet = secMap.get("IT")?.netPts ?? 0;
  const banksItNet = banksNet + itNet;

  // Determine 1-glance CE / PE Alignment vs Trap verdict
  const m1Win = pulseWindows?.m1?.available ? pulseWindows.m1 : null;
  const m5Win = pulseWindows?.m5?.available ? pulseWindows.m5 : null;
  const momBull = m1Win && m5Win ? m1Win.nifty.netDelta > 0 && m5Win.nifty.netDelta > 0 : null;
  const momBear = m1Win && m5Win ? m1Win.nifty.netDelta < 0 && m5Win.nifty.netDelta < 0 : null;

  let verdict = "Mixed / Rangebound";
  let tone = "neutral";
  let reason = `Top 5 (${top5Net >= 0 ? "+" : ""}${top5Net.toFixed(1)}p) & Banks+IT (${banksItNet >= 0 ? "+" : ""}${banksItNet.toFixed(1)}p) split (${posCount}+/${negCount}-).`;

  const indexUp = niftyNet >= 5;
  const indexDown = niftyNet <= -5;
  const heavyBull = top5Net >= 2 && banksNet >= 1;
  const heavyBear = top5Net <= -2 && banksNet <= -1;

  if ((indexUp && top5Net <= -2 && banksNet <= -1) || (indexDown && top5Net >= 2 && banksNet >= 1)) {
    verdict = "Trap / Divergence ⚠";
    tone = "warn";
    reason = indexUp
      ? `NIFTY up (${niftyNet.toFixed(1)}p) while Top 5 (${top5Net.toFixed(1)}p) & Banks (${banksNet.toFixed(1)}p) drag — avoid chasing CE.`
      : `NIFTY down (${niftyNet.toFixed(1)}p) while Top 5 (+${top5Net.toFixed(1)}p) & Banks (+${banksNet.toFixed(1)}p) hold — avoid chasing PE.`;
  } else if (heavyBull && banksItNet >= 2 && posCount >= 28 && (momBull !== false)) {
    verdict = "CE Aligned (Strong)";
    tone = "bull";
    reason = `Top 5 (+${top5Net.toFixed(1)}p), Banks+IT (+${banksItNet.toFixed(1)}p) & Breadth (${posCount}+) aligned UP.`;
  } else if (heavyBear && banksItNet <= -2 && negCount >= 28 && (momBear !== false)) {
    verdict = "PE Aligned (Strong)";
    tone = "bear";
    reason = `Top 5 (${top5Net.toFixed(1)}p), Banks+IT (${banksItNet.toFixed(1)}p) & Breadth (${negCount}-) aligned DOWN.`;
  } else if (top5Net >= 1 && top10Net >= 1 && posCount >= 26) {
    verdict = "CE Favored";
    tone = "bull";
    reason = `Top 5 (+${top5Net.toFixed(1)}p) & Top 10 (+${top10Net.toFixed(1)}p) tilting bullish (${posCount}+/${negCount}-).`;
  } else if (top5Net <= -1 && top10Net <= -1 && negCount >= 26) {
    verdict = "PE Favored";
    tone = "bear";
    reason = `Top 5 (${top5Net.toFixed(1)}p) & Top 10 (${top10Net.toFixed(1)}p) tilting bearish (${posCount}+/${negCount}-).`;
  }

  // Detect Fast Movers: prefer DB 1m movers if available, otherwise compare vs prevList ticks
  let moversSource = "live";
  let fastMovers = [];
  let fastSector = null;
  let top5Jump = null;

  if (m1Win && Array.isArray(m1Win.stocks) && m1Win.stocks.length > 0) {
    moversSource = "1m";
    fastMovers = m1Win.stocks
      .filter((s) => s.deltaPts !== null && Math.abs(s.deltaPts) >= 0.2)
      .slice(0, 3)
      .map((s) => ({
        symbol: s.symbol,
        sector: s.sector,
        deltaPts: s.deltaPts,
        contribution: s.contribution,
      }));
    if (Array.isArray(m1Win.sectors) && m1Win.sectors.length > 0) {
      const topS = m1Win.sectors[0];
      if (topS?.deltaPts !== null && Math.abs(topS.deltaPts) >= 0.35) {
        fastSector = { sector: topS.sector, deltaPts: topS.deltaPts };
      }
    }
    top5Jump = m1Win.cohorts?.top5Delta ?? null;
  } else if (Array.isArray(prevList) && prevList.length > 0) {
    const prevMap = new Map(prevList.map((x) => [x.symbol, Number(x.contribution) || 0]));
    const diffs = [];
    for (const [sym, cur] of curMap.entries()) {
      if (!prevMap.has(sym)) continue;
      const d = cur.contribution - prevMap.get(sym);
      if (Math.abs(d) >= 0.05) {
        diffs.push({
          symbol: sym,
          sector: cur.sector,
          deltaPts: d,
          contribution: cur.contribution,
        });
      }
    }
    diffs.sort((a, b) => Math.abs(b.deltaPts) - Math.abs(a.deltaPts));
    fastMovers = diffs.slice(0, 3);

    const byDeltaSec = [...sectors]
      .filter((s) => s.deltaPts !== null && Math.abs(s.deltaPts) >= 0.1)
      .sort((a, b) => Math.abs(b.deltaPts) - Math.abs(a.deltaPts));
    if (byDeltaSec[0]) {
      fastSector = { sector: byDeltaSec[0].sector, deltaPts: byDeltaSec[0].deltaPts };
    }
  }

  const isStrongImpulse =
    (top5Jump !== null && Math.abs(top5Jump) >= 2.5) ||
    fastMovers.some((m) => Math.abs(m.deltaPts) >= 0.8);

  return {
    alignment: {
      verdict,
      tone,
      reason,
      top5Net,
      banksNet,
      itNet,
      banksItNet,
      posCount,
      negCount,
    },
    moversSource,
    fastMovers,
    fastSector,
    top5Jump,
    isStrongImpulse,
  };
}
