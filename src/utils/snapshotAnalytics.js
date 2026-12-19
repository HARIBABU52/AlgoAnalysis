import {
  WEIGHT_MAP,
  computeLiveCohortSummary,
  computeLiveSectorSummary,
  getStockSector,
} from "./niftyWeights.js";
import { formatIstTime, getIstDayBounds } from "./optionsAnalytics.js";

function toMinuteBucketIso(date = new Date()) {
  const ms = date.getTime();
  return new Date(Math.floor(ms / 60_000) * 60_000).toISOString();
}

function compactStocksList(allList) {
  if (!Array.isArray(allList)) return [];
  return allList
    .filter((item) => item?.symbol)
    .map((item) => ({
      symbol: item.symbol,
      contribution: Number((Number(item.contribution) || 0).toFixed(4)),
      changepct: Number((Number(item.changepct) || 0).toFixed(4)),
      ltp: Number(item.ltp) || 0,
    }));
}

function compactSectorsList(allList) {
  return computeLiveSectorSummary(allList).map((s) => ({
    sector: s.sector,
    stockCount: s.stockCount,
    avgPct: Number(s.avgPct.toFixed(4)),
    netPts: Number(s.netPts.toFixed(4)),
    posCount: s.posCount,
    negCount: s.negCount,
    topSymbol: s.topSymbol,
  }));
}

/**
 * Builds a compact, query-ready row for public.intraday_snapshots combining
 * NIFTY 50 index totals, cohorts (Top 5/10/11-50), 10 sectors, 50 stocks, and GIFT NIFTY.
 */
export function buildSnapshotRecord(niftyPayload, giftNifty = null, now = new Date()) {
  const d = niftyPayload?.data || {};
  const rawList = Array.isArray(d.indexContributionList) ? d.indexContributionList : [];
  const stocks = compactStocksList(rawList);

  let pos = 0;
  let neg = 0;
  let posCount = 0;
  let negCount = 0;
  for (const item of stocks) {
    if (item.contribution > 0) {
      pos += item.contribution;
      posCount += 1;
    } else if (item.contribution < 0) {
      neg += item.contribution;
      negCount += 1;
    }
  }
  const net = pos + neg;

  const cohorts = computeLiveCohortSummary(stocks);
  const cohortByKey = new Map(cohorts.map((c) => [c.key, c.net]));
  const sectors = compactSectorsList(stocks);
  const { istDate } = getIstDayBounds(now);

  const giftPrice = giftNifty?.lastprice !== undefined ? Number(giftNifty.lastprice) : null;
  const giftChange = giftNifty?.daychange !== undefined ? Number(giftNifty.daychange) : null;
  const giftPct = giftNifty?.perchange !== undefined ? Number(giftNifty.perchange) : null;

  return {
    fetched_at: now.toISOString(),
    ist_date: istDate,
    minute_bucket: toMinuteBucketIso(now),
    nifty_net: Number(net.toFixed(4)),
    nifty_pos: Number(pos.toFixed(4)),
    nifty_neg: Number(neg.toFixed(4)),
    pos_count: posCount,
    neg_count: negCount,
    top5_net: Number((cohortByKey.get("top5") ?? 0).toFixed(4)),
    top10_net: Number((cohortByKey.get("top10") ?? 0).toFixed(4)),
    rest_net: Number((cohortByKey.get("rest") ?? 0).toFixed(4)),
    gift_price: Number.isFinite(giftPrice) ? Number(giftPrice.toFixed(2)) : null,
    gift_change: Number.isFinite(giftChange) ? Number(giftChange.toFixed(2)) : null,
    gift_pct: Number.isFinite(giftPct) ? Number(giftPct.toFixed(4)) : null,
    gift_timestamp: giftNifty?.timestmp || null,
    sectors,
    stocks,
  };
}

function findClosestRowMinutesAgo(rows, latestMs, minutesAgo) {
  if (!Array.isArray(rows) || rows.length < 2) return null;
  const targetMs = latestMs - minutesAgo * 60_000;
  let best = rows[0];
  let bestDiff = Math.abs(new Date(rows[0].fetched_at).getTime() - targetMs);
  for (let i = 1; i < rows.length - 1; i += 1) {
    const diff = Math.abs(new Date(rows[i].fetched_at).getTime() - targetMs);
    if (diff <= bestDiff) {
      bestDiff = diff;
      best = rows[i];
    }
  }
  return best;
}

/**
 * Computes exact NIFTY, GIFT NIFTY, Cohort, Sector, and Stock changes between two snapshot rows.
 */
export function computeWindowChange(latestRow, priorRow, label) {
  if (!latestRow || !priorRow) {
    return { available: false, label };
  }

  const latestMs = new Date(latestRow.fetched_at).getTime();
  const priorMs = new Date(priorRow.fetched_at).getTime();
  const actualMinutes = Math.max(0, Math.round((latestMs - priorMs) / 60_000));

  const nifty = {
    netNow: Number(latestRow.nifty_net) || 0,
    netPrior: Number(priorRow.nifty_net) || 0,
    netDelta: Number(((Number(latestRow.nifty_net) || 0) - (Number(priorRow.nifty_net) || 0)).toFixed(4)),
    posDelta: Number(((Number(latestRow.nifty_pos) || 0) - (Number(priorRow.nifty_pos) || 0)).toFixed(4)),
    negDelta: Number(((Number(latestRow.nifty_neg) || 0) - (Number(priorRow.nifty_neg) || 0)).toFixed(4)),
    posCountDelta: (Number(latestRow.pos_count) || 0) - (Number(priorRow.pos_count) || 0),
    negCountDelta: (Number(latestRow.neg_count) || 0) - (Number(priorRow.neg_count) || 0),
  };

  const hasGift = latestRow.gift_price !== null && priorRow.gift_price !== null;
  const gift = {
    available: hasGift,
    priceNow: hasGift ? Number(latestRow.gift_price) : null,
    pricePrior: hasGift ? Number(priorRow.gift_price) : null,
    priceDelta: hasGift ? Number((Number(latestRow.gift_price) - Number(priorRow.gift_price)).toFixed(2)) : null,
  };

  const cohorts = {
    top5Delta: Number(((Number(latestRow.top5_net) || 0) - (Number(priorRow.top5_net) || 0)).toFixed(4)),
    top10Delta: Number(((Number(latestRow.top10_net) || 0) - (Number(priorRow.top10_net) || 0)).toFixed(4)),
    restDelta: Number(((Number(latestRow.rest_net) || 0) - (Number(priorRow.rest_net) || 0)).toFixed(4)),
  };

  const priorSectorMap = new Map(
    (Array.isArray(priorRow.sectors) ? priorRow.sectors : []).map((s) => [s.sector, s])
  );
  const sectors = (Array.isArray(latestRow.sectors) ? latestRow.sectors : [])
    .map((cur) => {
      const old = priorSectorMap.get(cur.sector);
      return {
        sector: cur.sector,
        netPts: Number(cur.netPts) || 0,
        avgPct: Number(cur.avgPct) || 0,
        deltaPts: old ? Number(((Number(cur.netPts) || 0) - (Number(old.netPts) || 0)).toFixed(4)) : null,
        deltaAvgPct: old ? Number(((Number(cur.avgPct) || 0) - (Number(old.avgPct) || 0)).toFixed(4)) : null,
        posCount: Number(cur.posCount) || 0,
        negCount: Number(cur.negCount) || 0,
      };
    })
    .sort((a, b) => Math.abs(b.deltaPts ?? 0) - Math.abs(a.deltaPts ?? 0));

  const priorStockMap = new Map(
    (Array.isArray(priorRow.stocks) ? priorRow.stocks : []).map((s) => [s.symbol, s])
  );
  const stocks = (Array.isArray(latestRow.stocks) ? latestRow.stocks : [])
    .map((cur) => {
      const old = priorStockMap.get(cur.symbol);
      const contribution = Number(cur.contribution) || 0;
      const priorContribution = old ? Number(old.contribution) || 0 : null;
      const deltaPts =
        priorContribution !== null
          ? Number((contribution - priorContribution).toFixed(4))
          : null;
      const changepct = Number(cur.changepct) || 0;
      const priorChangepct = old ? Number(old.changepct) || 0 : null;
      const deltaPct =
        priorChangepct !== null
          ? Number((changepct - priorChangepct).toFixed(4))
          : null;
      const ltp = Number(cur.ltp) || 0;
      const priorLtp = old ? Number(old.ltp) || 0 : null;
      const deltaLtp =
        priorLtp !== null ? Number((ltp - priorLtp).toFixed(2)) : null;

      return {
        symbol: cur.symbol,
        sector: getStockSector(cur.symbol),
        weight: WEIGHT_MAP.get(cur.symbol) ?? null,
        ltp,
        priorLtp,
        deltaLtp,
        changepct,
        priorChangepct,
        deltaPct,
        contribution,
        priorContribution,
        deltaPts,
      };
    })
    .sort(
      (a, b) =>
        Math.abs(b.deltaPts ?? 0) - Math.abs(a.deltaPts ?? 0) ||
        Math.abs(b.contribution) - Math.abs(a.contribution)
    );

  const topStockMovers = stocks
    .filter((s) => s.deltaPts !== null && Math.abs(s.deltaPts) >= 0.01)
    .slice(0, 10);

  return {
    available: true,
    label,
    actualMinutes,
    priorTimeLabel: formatIstTime(priorRow.fetched_at),
    priorFetchedAt: priorRow.fetched_at,
    nifty,
    gift,
    cohorts,
    sectors,
    stocks,
    topStockMovers,
  };
}

/**
 * Builds a unified per-stock array combining current state with all available window deltas.
 */
export function buildStockDetailsSummary(latestRow, windows) {
  if (!latestRow || !Array.isArray(latestRow.stocks)) return [];
  const winMaps = new Map();
  if (windows && typeof windows === "object") {
    for (const [k, w] of Object.entries(windows)) {
      if (w?.available && Array.isArray(w.stocks)) {
        winMaps.set(k, new Map(w.stocks.map((s) => [s.symbol, s])));
      }
    }
  }

  return latestRow.stocks
    .map((cur) => {
      const entry = {
        symbol: cur.symbol,
        sector: getStockSector(cur.symbol),
        weight: WEIGHT_MAP.get(cur.symbol) ?? null,
        ltp: Number(cur.ltp) || 0,
        changepct: Number(cur.changepct) || 0,
        contribution: Number(cur.contribution) || 0,
      };
      for (const [k, map] of winMaps.entries()) {
        const wStock = map.get(cur.symbol);
        entry[k] = wStock
          ? {
              deltaPts: wStock.deltaPts,
              deltaPct: wStock.deltaPct,
              deltaLtp: wStock.deltaLtp,
              priorContribution: wStock.priorContribution,
            }
          : null;
      }
      return entry;
    })
    .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));
}

/**
 * Computes 1m, 5m, 15m, 30m, 1h, and Open change metrics from ordered ascending snapshot rows.
 */
export function computePulseWindows(rows, { includeLong = true } = {}) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return null;
  }
  const latest = rows[rows.length - 1];
  const latestMs = new Date(latest.fetched_at).getTime();

  const ref1m = findClosestRowMinutesAgo(rows, latestMs, 1);
  const ref5m = findClosestRowMinutesAgo(rows, latestMs, 5);
  const ref15m = findClosestRowMinutesAgo(rows, latestMs, 15);

  const windows = {
    m1: computeWindowChange(latest, ref1m, "1m"),
    m5: computeWindowChange(latest, ref5m, "5m"),
    m15: computeWindowChange(latest, ref15m, "15m"),
  };

  if (includeLong) {
    const ref30m = findClosestRowMinutesAgo(rows, latestMs, 30);
    const ref1h = findClosestRowMinutesAgo(rows, latestMs, 60);
    const refOpen = rows.length >= 2 ? rows[0] : null;
    windows.m30 = computeWindowChange(latest, ref30m, "30m");
    windows.h1 = computeWindowChange(latest, ref1h, "1h");
    windows.open = computeWindowChange(latest, refOpen, "Open");
  }

  return windows;
}
