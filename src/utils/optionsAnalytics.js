import { getStockSector, NIFTY50_WEIGHTS, WEIGHT_MAP } from "./niftyWeights.js";
export { NIFTY50_WEIGHTS };

/**
 * Returns the start and end ISO timestamps for the current calendar day in IST (Asia/Kolkata).
 */
export function getIstDayBounds(date = new Date()) {
  const istDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);

  return {
    istDate,
    startIso: new Date(`${istDate}T00:00:00+05:30`).toISOString(),
    endIso: new Date(`${istDate}T23:59:59.999+05:30`).toISOString(),
  };
}

export function formatIstTime(isoString) {
  if (!isoString) return "";
  return new Date(isoString).toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function stdDev(values) {
  if (values.length < 2) return 0;
  const mean = values.reduce((s, v) => s + v, 0) / values.length;
  const variance =
    values.reduce((s, v) => s + (v - mean) * (v - mean), 0) / (values.length - 1);
  return Math.sqrt(Math.max(0, variance));
}

function extractStockMap(row) {
  const map = new Map();
  const addList = (list) => {
    if (!Array.isArray(list)) return;
    for (const item of list) {
      if (!item?.symbol) continue;
      map.set(item.symbol, {
        symbol: item.symbol,
        contribution: Number(item.contribution) || 0,
        changepct: Number(item.changepct) || 0,
        ltp: Number(item.ltp) || 0,
      });
    }
  };
  addList(row?.positive_stocks);
  addList(row?.negative_stocks);
  return map;
}

function buildCohortCatch(cohortDefs, rowsWithStocks, tileMap, latestNet, rankOffset = 0) {
  const symbolSet = new Set(cohortDefs.map((d) => d.symbol));
  const totalWeightPct = cohortDefs.reduce((s, d) => s + d.weight, 0);

  const stocks = cohortDefs.map((def, idx) => {
    const live = tileMap.get(def.symbol);
    const contrib = live ? live.contribution : 0;
    const d1 = live ? live.delta1m : null;
    const d5 = live ? live.delta5m : null;
    let pulse = "Steady";
    if ((d1 ?? 0) >= 0.4 || (d5 ?? 0) >= 1.2) pulse = "Fast Push ↑";
    else if ((d1 ?? 0) <= -0.4 || (d5 ?? 0) <= -1.2) pulse = "Fast Drag ↓";
    else if ((d1 ?? 0) > 0.05) pulse = "Ticking ↑";
    else if ((d1 ?? 0) < -0.05) pulse = "Ticking ↓";

    return {
      rank: rankOffset + idx + 1,
      symbol: def.symbol,
      weight: def.weight,
      sector: getSectorName(def.symbol),
      ltp: live?.ltp ?? 0,
      changepct: live?.changepct ?? 0,
      contribution: contrib,
      delta1m: d1,
      delta5m: d5,
      delta15m: live?.delta15m ?? null,
      delta1h: live?.delta1h ?? null,
      deltaOpen: live?.deltaOpen ?? null,
      pulse,
    };
  });

  const posPoints = stocks.reduce((s, x) => s + (x.contribution > 0 ? x.contribution : 0), 0);
  const negPoints = stocks.reduce((s, x) => s + (x.contribution < 0 ? x.contribution : 0), 0);
  const netPoints = posPoints + negPoints;
  const posCount = stocks.filter((x) => x.contribution > 0).length;
  const negCount = stocks.filter((x) => x.contribution < 0).length;
  const shareOfNiftyPct =
    Math.abs(latestNet) > 0.2 ? (netPoints / latestNet) * 100 : 0;

  const series = rowsWithStocks.map((row) => {
    const map = extractStockMap(row);
    let pos = 0;
    let neg = 0;
    let pCount = 0;
    let nCount = 0;
    for (const sym of symbolSet) {
      const item = map.get(sym);
      if (!item) continue;
      if (item.contribution > 0) {
        pos += item.contribution;
        pCount += 1;
      } else if (item.contribution < 0) {
        neg += item.contribution;
        nCount += 1;
      }
    }
    return {
      timeLabel: formatIstTime(row.fetched_at),
      fetchedAt: row.fetched_at,
      pos,
      neg,
      net: pos + neg,
      posCount: pCount,
      negCount: nCount,
    };
  });

  const sumField = (key) => {
    const valid = stocks.filter((x) => x[key] !== null && x[key] !== undefined);
    return valid.length > 0 ? valid.reduce((s, x) => s + x[key], 0) : null;
  };
  const prevSeriesPt = series.length >= 2 ? series[series.length - 2] : null;
  const prevNetDelta = prevSeriesPt ? netPoints - prevSeriesPt.net : null;
  const prevPosDelta = prevSeriesPt ? posPoints - prevSeriesPt.pos : null;
  const prevNegDelta = prevSeriesPt ? negPoints - prevSeriesPt.neg : null;
  const delta1m = sumField("delta1m") ?? 0;
  const delta5m = sumField("delta5m") ?? 0;
  const delta15m = sumField("delta15m");
  const delta1h = sumField("delta1h");

  let moveDirection = "moving FLAT ↔";
  let moveTone = "neutral";
  if (delta5m >= 0.4 || (Math.abs(delta5m) < 0.4 && delta1m >= 0.25)) {
    moveDirection = "pushing UP ↑";
    moveTone = "bull";
  } else if (delta5m <= -0.4 || (Math.abs(delta5m) < 0.4 && delta1m <= -0.25)) {
    moveDirection = "dragging DOWN ↓";
    moveTone = "bear";
  } else if (netPoints >= 1) {
    moveDirection = "holding POSITIVE ↑";
    moveTone = "bull";
  } else if (netPoints <= -1) {
    moveDirection = "holding NEGATIVE ↓";
    moveTone = "bear";
  }

  let verdict = "Mixed / Split";
  let tone = "neutral";
  if (posCount === stocks.length) {
    verdict = `All ${posCount}/${stocks.length} Heavyweights Bullish`;
    tone = "bull";
  } else if (negCount === stocks.length) {
    verdict = `All ${negCount}/${stocks.length} Heavyweights Bearish`;
    tone = "bear";
  } else if (posCount >= Math.ceil(stocks.length * 0.7) && netPoints > 0) {
    verdict = `Strong Bullish Cohort (${posCount}/${stocks.length}+)`;
    tone = "bull";
  } else if (negCount >= Math.ceil(stocks.length * 0.7) && netPoints < 0) {
    verdict = `Strong Bearish Cohort (${negCount}/${stocks.length}-)`;
    tone = "bear";
  }

  return {
    totalWeightPct,
    posPoints,
    negPoints,
    netPoints,
    posCount,
    negCount,
    shareOfNiftyPct,
    prevNetDelta,
    prevPosDelta,
    prevNegDelta,
    delta1m,
    delta5m,
    delta15m,
    delta1h,
    moveDirection,
    moveTone,
    verdict,
    tone,
    stocks,
    series,
  };
}

function getSectorName(symbol) {
  return getStockSector(symbol);
}

function detectSignFlipsDetailed(rowsSlice, streakMap) {
  const negToPos = [];
  const posToNeg = [];
  if (!Array.isArray(rowsSlice) || rowsSlice.length < 2) {
    return { negToPos, posToNeg, posShiftPts: 0, negShiftPts: 0, netShiftPts: 0 };
  }

  const maps = rowsSlice.map((r) => ({
    fetchedAt: r.fetched_at,
    timeLabel: formatIstTime(r.fetched_at),
    map: extractStockMap(r),
  }));
  const base = maps[0];
  const latest = maps[maps.length - 1];
  const latestMs = new Date(latest.fetchedAt).getTime();

  for (const [symbol, cur] of latest.map.entries()) {
    const old = base.map.get(symbol);
    if (!old) continue;

    const isNegToPos = old.contribution < -0.02 && cur.contribution > 0.02;
    const isPosToNeg = old.contribution > 0.02 && cur.contribution < -0.02;
    if (!isNegToPos && !isPosToNeg) continue;

    let flipCount = 0;
    let lastFlipIdx = maps.length - 1;
    let valAtFlip = cur.contribution;
    let prevNonZeroSign = Math.sign(old.contribution);

    for (let i = 1; i < maps.length; i += 1) {
      const item = maps[i].map.get(symbol);
      if (!item) continue;
      const v = item.contribution;
      if (Math.abs(v) <= 0.02) continue;
      const s = Math.sign(v);
      if (prevNonZeroSign !== 0 && s !== prevNonZeroSign) {
        flipCount += 1;
        lastFlipIdx = i;
        valAtFlip = v;
      }
      prevNonZeroSign = s;
    }

    const flippedRow = maps[lastFlipIdx];
    const barsHeld = maps.length - 1 - lastFlipIdx;
    const heldMinutes = Math.max(
      0,
      Math.round((latestMs - new Date(flippedRow.fetchedAt).getTime()) / 60_000)
    );
    const shift = cur.contribution - old.contribution;
    const postFlipFollow = cur.contribution - valAtFlip;
    const streakInfo = streakMap?.get(symbol);
    const freshness =
      flipCount >= 2
        ? "WHIPSAW"
        : heldMinutes <= 2 || barsHeld === 0
        ? "JUST FLIPPED"
        : barsHeld >= 2
        ? "CLEAN HOLD"
        : "CONFIRMED";

    const entry = {
      symbol,
      sector: getSectorName(symbol),
      from: old.contribution,
      to: cur.contribution,
      shift,
      postFlipFollow,
      ltp: cur.ltp,
      changepct: cur.changepct,
      flippedAt: flippedRow.timeLabel,
      barsHeld,
      heldMinutes,
      flipCount: Math.max(1, flipCount),
      freshness,
      streak: streakInfo?.streak || 0,
    };

    if (isNegToPos) negToPos.push(entry);
    else posToNeg.push(entry);
  }

  negToPos.sort((a, b) => b.shift - a.shift);
  posToNeg.sort((a, b) => a.shift - b.shift);

  const posShiftPts = negToPos.reduce((s, f) => s + f.shift, 0);
  const negShiftPts = posToNeg.reduce((s, f) => s + f.shift, 0);
  return {
    negToPos,
    posToNeg,
    posShiftPts,
    negShiftPts,
    netShiftPts: posShiftPts + negShiftPts,
  };
}

function computeTimeframeCatcher(points) {
  const defs = [
    { key: "1m", label: "1 Min", minutes: 1 },
    { key: "5m", label: "5 Min", minutes: 5 },
    { key: "15m", label: "15 Min", minutes: 15 },
    { key: "30m", label: "30 Min", minutes: 30 },
    { key: "1h", label: "1 Hr", minutes: 60 },
    { key: "open", label: "Open (O)", minutes: null },
  ];

  if (!Array.isArray(points) || points.length < 2) {
    return {
      windows: defs.map((d) => ({
        ...d,
        available: false,
        netDelta: 0,
        posDelta: 0,
        negDelta: 0,
        posCountDelta: 0,
        negCountDelta: 0,
        prevPosCount: 0,
        prevNegCount: 0,
        nowPosCount: 0,
        nowNegCount: 0,
        actualMin: 0,
        isPartial: true,
        sinceTime: "",
        driver: "Waiting",
      })),
      bullCount: 0,
      bearCount: 0,
      verdict: "Collecting 2+ snapshots",
      tone: "neutral",
    };
  }

  const latest = points[points.length - 1];
  const latestMs = new Date(latest.fetchedAt).getTime();

  const windows = defs.map((d) => {
    let closest = points[0];
    if (d.minutes !== null) {
      const targetMs = latestMs - d.minutes * 60_000;
      let bestDiff = Math.abs(new Date(points[0].fetchedAt).getTime() - targetMs);
      for (let i = 1; i < points.length - 1; i += 1) {
        const t = new Date(points[i].fetchedAt).getTime();
        const diff = Math.abs(t - targetMs);
        if (diff <= bestDiff) {
          bestDiff = diff;
          closest = points[i];
        }
      }
    }

    const actualMin = Math.max(
      0,
      Math.round((latestMs - new Date(closest.fetchedAt).getTime()) / 60_000)
    );
    const netDelta = latest.net - closest.net;
    const posDelta = latest.pos - closest.pos;
    const negDelta = latest.neg - closest.neg;
    const posCountDelta = latest.posCount - closest.posCount;
    const negCountDelta = latest.negCount - closest.negCount;

    let driver = "Balanced";
    if (posDelta > 0.25 && negDelta > 0.25) driver = "Bulls ↑ & Bears Covering";
    else if (posDelta < -0.25 && negDelta < -0.25) driver = "Bulls Fading & Bears ↑";
    else if (posDelta >= 0.25 && posDelta >= Math.abs(negDelta)) driver = "Bull Expansion";
    else if (negDelta <= -0.25 && Math.abs(negDelta) >= Math.abs(posDelta)) driver = "Bear Drag ↑";
    else if (negDelta >= 0.25) driver = "Short Covering";
    else if (posDelta <= -0.25) driver = "Long Unwinding";

    return {
      ...d,
      available: true,
      netDelta,
      posDelta,
      negDelta,
      posCountDelta,
      negCountDelta,
      prevPosCount: closest.posCount,
      prevNegCount: closest.negCount,
      nowPosCount: latest.posCount,
      nowNegCount: latest.negCount,
      actualMin,
      isPartial:
        d.minutes !== null && actualMin < Math.max(1, Math.floor(d.minutes * 0.7)),
      sinceTime: closest.timeLabel,
      driver,
    };
  });

  const bullCount = windows.filter((w) => w.netDelta > 0.1).length;
  const bearCount = windows.filter((w) => w.netDelta < -0.1).length;
  const shortTermUp = windows[0].netDelta > 0.1 && windows[1].netDelta > 0.1;
  const shortTermDown = windows[0].netDelta < -0.1 && windows[1].netDelta < -0.1;
  const higherTermUp = windows[3].netDelta > 0.1 || windows[4].netDelta > 0.1;
  const higherTermDown = windows[3].netDelta < -0.1 || windows[4].netDelta < -0.1;

  let verdict = `${bullCount}/6 Bull · ${bearCount}/6 Bear`;
  let tone = "neutral";
  if (bullCount >= 5) {
    verdict = `${bullCount}/6 Multi-Timeframe Bullish Alignment`;
    tone = "bull";
  } else if (bearCount >= 5) {
    verdict = `${bearCount}/6 Multi-Timeframe Bearish Alignment`;
    tone = "bear";
  } else if (shortTermUp && higherTermDown) {
    verdict = "Short-Term Bounce (1m–5m ↑ inside 30m–1h ↓)";
    tone = "warn";
  } else if (shortTermDown && higherTermUp) {
    verdict = "Short-Term Pullback (1m–5m ↓ inside 30m–1h ↑)";
    tone = "warn";
  }

  return {
    windows,
    bullCount,
    bearCount,
    verdict,
    tone,
  };
}

function getIstMinutesOfDay(isoString) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .formatToParts(new Date(isoString))
    .reduce((acc, p) => {
      if (p.type === "hour" || p.type === "minute") acc[p.type] = Number(p.value);
      return acc;
    }, {});
  return (parts.hour || 0) * 60 + (parts.minute || 0);
}

function findRowMinutesAgo(rows, latestMs, targetMinutes) {
  if (rows.length < 2) return rows[0];
  const targetMs = latestMs - targetMinutes * 60_000;
  let closest = rows[0];
  let bestDiff = Math.abs(new Date(rows[0].fetched_at).getTime() - targetMs);
  for (let i = 1; i < rows.length - 1; i += 1) {
    const t = new Date(rows[i].fetched_at).getTime();
    const diff = Math.abs(t - targetMs);
    if (diff <= bestDiff) {
      bestDiff = diff;
      closest = rows[i];
    }
  }
  return closest;
}

/**
 * Computes intraday volatility, directional efficiency, Z-score, momentum impulses,
 * heavyweight delta movers, and options-trader moment catches from today's market_data rows.
 */
export function computeIntradayAnalytics(rawRows) {
  const rows = Array.isArray(rawRows)
    ? [...rawRows].sort(
        (a, b) => new Date(a.fetched_at).getTime() - new Date(b.fetched_at).getTime()
      )
    : [];

  if (rows.length === 0) {
    return { count: 0, points: [], signals: [], stockMovers: [] };
  }

  const points = rows.map((row) => ({
    id: row.id,
    fetchedAt: row.fetched_at,
    timeLabel: formatIstTime(row.fetched_at),
    net: Number(row.net_value) || 0,
    pos: Number(row.positive_value) || 0,
    neg: Number(row.negative_value) || 0,
    posCount: Number(row.positive_stocks_count) || 0,
    negCount: Number(row.negative_stocks_count) || 0,
  }));

  const latest = points[points.length - 1];
  const open = points[0];
  const netValues = points.map((p) => p.net);
  const dayHigh = Math.max(...netValues);
  const dayLow = Math.min(...netValues);
  const dayRange = dayHigh - dayLow;
  const meanNet = netValues.reduce((s, v) => s + v, 0) / netValues.length;
  const levelStd = stdDev(netValues);
  const zScore = levelStd > 0.05 ? (latest.net - meanNet) / levelStd : 0;
  const rangePosPct = dayRange > 0.05 ? ((latest.net - dayLow) / dayRange) * 100 : 50;

  // Step-by-step tick changes for realized volatility & Kaufman Efficiency Ratio
  const deltas = [];
  for (let i = 1; i < points.length; i += 1) {
    deltas.push(points[i].net - points[i - 1].net);
  }
  const absDeltaSum = deltas.reduce((s, d) => s + Math.abs(d), 0);
  const netDisplacement = Math.abs(latest.net - open.net);
  const efficiencyRatio = absDeltaSum > 0.05 ? netDisplacement / absDeltaSum : 0;

  const tickVol = stdDev(deltas);
  const recentDeltas = deltas.slice(-5);
  const recentVol = stdDev(recentDeltas);
  const volExpansionRatio = tickVol > 0.05 ? recentVol / tickVol : 1;
  // Session-scaled expected full-day move (~375 one-min bars in NSE session)
  const sessionVolProj = tickVol * Math.sqrt(375);

  // Rolling impulse deltas
  const latestMs = new Date(latest.fetchedAt).getTime();
  const prev1 = points.length >= 2 ? points[points.length - 2] : open;
  const ref5Row = findRowMinutesAgo(rows, latestMs, 5);
  const ref15Row = findRowMinutesAgo(rows, latestMs, 15);
  const ref5 = {
    net: Number(ref5Row.net_value) || 0,
    posCount: Number(ref5Row.positive_stocks_count) || 0,
  };
  const ref15 = {
    net: Number(ref15Row.net_value) || 0,
    posCount: Number(ref15Row.positive_stocks_count) || 0,
  };

  const delta1m = latest.net - prev1.net;
  const delta5m = latest.net - ref5.net;
  const delta15m = latest.net - ref15.net;
  const breadthDelta5m = latest.posCount - ref5.posCount;

  // Acceleration: compare latest 3-step delta vs prior 3-step delta
  let acceleration = 0;
  if (points.length >= 7) {
    const recent3 = points[points.length - 1].net - points[points.length - 4].net;
    const prior3 = points[points.length - 4].net - points[points.length - 7].net;
    acceleration = recent3 - prior3;
  }

  // Rolling 10-point mean & bands for chart
  const chartPoints = points.map((pt, idx) => {
    const windowSlice = points.slice(Math.max(0, idx - 9), idx + 1).map((p) => p.net);
    const ma = windowSlice.reduce((s, v) => s + v, 0) / windowSlice.length;
    const sd = stdDev(windowSlice);
    return {
      ...pt,
      ma,
      upper: ma + sd * 1.5,
      lower: ma - sd * 1.5,
    };
  });

  // Heavyweight stock delta movers, sign-flips, sustained streaks & sector clusters
  const rowsWithStocks = rows.filter(
    (r) => Array.isArray(r.positive_stocks) || Array.isArray(r.negative_stocks)
  );
  const latestRow = rowsWithStocks[rowsWithStocks.length - 1] || rows[rows.length - 1];
  const openStockRow = rowsWithStocks[0] || rows[0];
  const compareRow =
    rowsWithStocks.length >= 3
      ? findRowMinutesAgo(rowsWithStocks, latestMs, 5)
      : rowsWithStocks[0] || rows[0];

  const latestStocks = extractStockMap(latestRow);
  const prevStocks = extractStockMap(compareRow);
  const openStocks = extractStockMap(openStockRow);

  const stockMovers = [];
  if (rowsWithStocks.length >= 2) {
    for (const [symbol, cur] of latestStocks.entries()) {
      const old = prevStocks.get(symbol);
      if (!old) continue;
      const contribDelta = cur.contribution - old.contribution;
      const pctDelta = cur.changepct - old.changepct;
      if (Math.abs(contribDelta) >= 0.05) {
        stockMovers.push({
          symbol,
          contribDelta,
          pctDelta,
          ltp: cur.ltp,
          contribution: cur.contribution,
        });
      }
    }
    stockMovers.sort((a, b) => Math.abs(b.contribDelta) - Math.abs(a.contribDelta));
  }

  // Sequential recent rows (excluding standalone Day-Open jump if > 15 rows) for streaks
  const recentWindowRows = rowsWithStocks.slice(-15);
  const streakMap = new Map();
  if (recentWindowRows.length >= 2) {
    const maps = recentWindowRows.map((r) => extractStockMap(r));
    for (const [symbol, cur] of latestStocks.entries()) {
      const series = maps.map((m) => m.get(symbol)?.contribution).filter((v) => v !== undefined);
      if (series.length < 2) continue;

      let upBars = 0;
      let downBars = 0;
      const stepDeltas = [];
      for (let i = 1; i < series.length; i += 1) {
        const d = series[i] - series[i - 1];
        stepDeltas.push(d);
        if (d > 0.01) upBars += 1;
        else if (d < -0.01) downBars += 1;
      }

      let streak = 0;
      for (let i = stepDeltas.length - 1; i >= 0; i -= 1) {
        const d = stepDeltas[i];
        if (streak === 0) {
          if (d > 0.01) streak = 1;
          else if (d < -0.01) streak = -1;
          else break;
        } else if (streak > 0 && d > 0.01) {
          streak += 1;
        } else if (streak < 0 && d < -0.01) {
          streak -= 1;
        } else {
          break;
        }
      }

      const windowDelta = series[series.length - 1] - series[0];
      const mid = Math.floor(series.length / 2);
      const firstHalfDelta = series[mid] - series[0];
      const secondHalfDelta = series[series.length - 1] - series[mid];
      const stockAccel = secondHalfDelta - firstHalfDelta;

      streakMap.set(symbol, {
        symbol,
        contribution: cur.contribution,
        changepct: cur.changepct,
        ltp: cur.ltp,
        streak,
        upBars,
        downBars,
        totalSteps: stepDeltas.length,
        windowDelta,
        acceleration: stockAccel,
      });
    }
  }

  // Enhanced Sign-Flip Catcher across 5m, 15m, Day Open + Near-Zero Radar
  const compareIdx = rowsWithStocks.indexOf(compareRow);
  const recent5mSlice =
    compareIdx >= 0 ? rowsWithStocks.slice(compareIdx) : rowsWithStocks.slice(-5);
  const recentFlips = detectSignFlipsDetailed(recent5mSlice, streakMap);
  const window15mFlips = detectSignFlipsDetailed(recentWindowRows, streakMap);
  const openFlips = detectSignFlipsDetailed(rowsWithStocks, streakMap);
  const netFlipFlow = recentFlips.negToPos.length - recentFlips.posToNeg.length;

  const approachingPos = [];
  const approachingNeg = [];
  if (recentWindowRows.length >= 2) {
    for (const [symbol, cur] of latestStocks.entries()) {
      const info = streakMap.get(symbol);
      if (!info) continue;
      if (cur.contribution < -0.02 && cur.contribution >= -2.5 && (info.streak >= 1 || info.windowDelta > 0.15)) {
        approachingPos.push({
          symbol,
          sector: getSectorName(symbol),
          contribution: cur.contribution,
          distanceToZero: Math.abs(cur.contribution),
          windowDelta: info.windowDelta,
          streak: info.streak,
          ltp: cur.ltp,
          changepct: cur.changepct,
        });
      } else if (cur.contribution > 0.02 && cur.contribution <= 2.5 && (info.streak <= -1 || info.windowDelta < -0.15)) {
        approachingNeg.push({
          symbol,
          sector: getSectorName(symbol),
          contribution: cur.contribution,
          distanceToZero: Math.abs(cur.contribution),
          windowDelta: info.windowDelta,
          streak: info.streak,
          ltp: cur.ltp,
          changepct: cur.changepct,
        });
      }
    }
    approachingPos.sort((a, b) => a.distanceToZero - b.distanceToZero || b.windowDelta - a.windowDelta);
    approachingNeg.sort((a, b) => a.distanceToZero - b.distanceToZero || a.windowDelta - b.windowDelta);
  }
  const nearZeroRadar = {
    approachingPos: approachingPos.slice(0, 6),
    approachingNeg: approachingNeg.slice(0, 6),
  };

  const allSustained = [...streakMap.values()];
  const sustainedBullish = allSustained
    .filter((s) => s.windowDelta > 0.05 || s.streak >= 2)
    .sort((a, b) => b.streak - a.streak || b.windowDelta - a.windowDelta)
    .slice(0, 6);
  const sustainedBearish = allSustained
    .filter((s) => s.windowDelta < -0.05 || s.streak <= -2)
    .sort((a, b) => a.streak - b.streak || a.windowDelta - b.windowDelta)
    .slice(0, 6);

  // Options Trader Regime & Bias classification
  let regime = "Collecting Data";
  let bias = "Neutral";
  let strategyHint = "Need at least 3 snapshots for regime classification.";

  if (points.length >= 3) {
    if (volExpansionRatio >= 1.35 && efficiencyRatio >= 0.45) {
      regime = "Momentum Breakout";
      bias = delta5m >= 0 ? "Bullish Impulse (CE)" : "Bearish Impulse (PE)";
      strategyHint =
        "Volatility & directional efficiency expanding together — favorable for momentum option buyers.";
    } else if (efficiencyRatio >= 0.5) {
      regime = "Clean Trend";
      bias = latest.net >= open.net ? "Steady Uptrend (CE)" : "Steady Downtrend (PE)";
      strategyHint =
        "High directional efficiency with controlled pullbacks — trail stops rather than fading.";
    } else if (volExpansionRatio <= 0.75 && efficiencyRatio < 0.3) {
      regime = "Tight Compression / Chop";
      bias = "Rangebound (Theta)";
      strategyHint =
        "Low efficiency & contracting volatility — watch for range breakout or theta-decay setups.";
    } else if (Math.abs(zScore) >= 1.8) {
      regime = "Extended Mean Stretch";
      bias = zScore > 0 ? "Overbought Stretch" : "Oversold Stretch";
      strategyHint =
        "Price/points stretched near 2σ intraday band — avoid chasing late entries; watch for snapback.";
    } else {
      regime = "Two-Way Rotation";
      bias = latest.posCount >= 28 ? "Mild Bullish Tilt" : latest.posCount <= 22 ? "Mild Bearish Tilt" : "Balanced";
      strategyHint =
        "Mixed swings inside intraday range — wait for breadth + volume confirmation before sizing up.";
    }
  }

  // Live "Moment Catches" alerts
  const signals = [];
  if (points.length >= 3) {
    const priorHigh = Math.max(...netValues.slice(0, -1));
    const priorLow = Math.min(...netValues.slice(0, -1));

    if (latest.net > priorHigh && delta1m > 0) {
      signals.push({
        id: "hod-break",
        severity: "bull",
        title: "Day High Breakout",
        detail: `Net points (${latest.net.toFixed(2)}) broke above prior high (${priorHigh.toFixed(2)}) with ${latest.posCount}/50 gainers.`,
      });
    } else if (latest.net < priorLow && delta1m < 0) {
      signals.push({
        id: "lod-break",
        severity: "bear",
        title: "Day Low Breakdown",
        detail: `Net points (${latest.net.toFixed(2)}) broke below prior low (${priorLow.toFixed(2)}) with ${latest.negCount}/50 losers.`,
      });
    }

    if (tickVol > 0.05 && Math.abs(delta1m) >= tickVol * 1.8) {
      signals.push({
        id: "spike-1m",
        severity: delta1m > 0 ? "bull" : "bear",
        title: "1-Min Volatility Spike",
        detail: `${delta1m > 0 ? "+" : ""}${delta1m.toFixed(2)} pts in 1m (${(Math.abs(delta1m) / tickVol).toFixed(1)}× normal 1m σ).`,
      });
    }

    if (volExpansionRatio >= 1.35) {
      signals.push({
        id: "vol-expand",
        severity: "warn",
        title: "Volatility Expansion Active",
        detail: `Recent 5m vol is ${volExpansionRatio.toFixed(2)}× session average — gamma/option-buying momentum active.`,
      });
    } else if (points.length >= 8 && volExpansionRatio <= 0.65) {
      signals.push({
        id: "vol-squeeze",
        severity: "neutral",
        title: "Volatility Squeeze / Coiling",
        detail: `Recent 5m vol dropped to ${volExpansionRatio.toFixed(2)}× session avg — tight coil before potential breakout.`,
      });
    }

    if (Math.abs(breadthDelta5m) >= 4) {
      signals.push({
        id: "breadth-thrust",
        severity: breadthDelta5m > 0 ? "bull" : "bear",
        title: breadthDelta5m > 0 ? "Bullish Breadth Thrust" : "Bearish Breadth Thrust",
        detail: `${Math.abs(breadthDelta5m)} stocks flipped ${breadthDelta5m > 0 ? "positive" : "negative"} in ~5m (now ${latest.posCount} vs ${latest.negCount}).`,
      });
    }

    if ((delta5m > 6 && breadthDelta5m <= -3) || (delta5m < -6 && breadthDelta5m >= 3)) {
      signals.push({
        id: "divergence",
        severity: "warn",
        title: "Index vs Breadth Divergence",
        detail: `Net moved ${delta5m > 0 ? "+" : ""}${delta5m.toFixed(2)} pts while breadth shifted ${breadthDelta5m > 0 ? "+" : ""}${breadthDelta5m} stocks — narrow heavyweight move.`,
      });
    }

    if (Math.abs(zScore) >= 1.8) {
      signals.push({
        id: "z-stretch",
        severity: "warn",
        title: `${zScore > 0 ? "Upper" : "Lower"} 2σ Mean Stretch`,
        detail: `Z-score at ${zScore > 0 ? "+" : ""}${zScore.toFixed(2)}σ vs today's mean (${meanNet.toFixed(2)} pts) — watch for profit-booking.`,
      });
    }
  }

  // Entry / Exit / Key Volatility Levels for options traders
  const latestChart = chartPoints[chartPoints.length - 1];
  const bandBuffer = Math.max(2, tickVol * 1.5, levelStd * 0.5);
  const levels = {
    lod: dayLow,
    lowerBand: latestChart ? latestChart.lower : meanNet - bandBuffer,
    mean: latestChart ? latestChart.ma : meanNet,
    current: latest.net,
    upperBand: latestChart ? latestChart.upper : meanNet + bandBuffer,
    hod: dayHigh,
  };

  let tradePlan = {
    score: 0,
    grade: "Waiting for Samples",
    action: "Collect 3+ 1m snapshots",
    tone: "neutral",
    entryZone: "—",
    stopLevel: "—",
    targetZone: "—",
    reason: "At least 3 intraday snapshots are required to map volatility bands and entry/exit zones.",
  };

  if (points.length >= 3) {
    const isBullTilt = delta5m > 0 || (delta5m === 0 && latest.posCount >= 26);
    const breadthSupport = isBullTilt
      ? latest.posCount / 50
      : latest.negCount / 50;
    const rawScore =
      efficiencyRatio * 45 +
      Math.min(1, volExpansionRatio / 1.5) * 30 +
      breadthSupport * 25;
    const score = Math.round(Math.max(10, Math.min(98, rawScore)));

    if (Math.abs(zScore) >= 1.85) {
      const overbought = zScore > 0;
      tradePlan = {
        score,
        grade: "Extended Stretch — Profit-Book",
        action: overbought ? "Book CE / Watch Reversal" : "Book PE / Watch Bounce",
        tone: "warn",
        entryZone: overbought
          ? `Avoid chasing; pullback entry near ${levels.mean.toFixed(1)}`
          : `Avoid chasing; bounce entry near ${levels.mean.toFixed(1)}`,
        stopLevel: overbought
          ? `Exit longs below ${(levels.mean - bandBuffer * 0.5).toFixed(1)}`
          : `Exit shorts above ${(levels.mean + bandBuffer * 0.5).toFixed(1)}`,
        targetZone: `Mean reversion toward ${levels.mean.toFixed(1)} pts`,
        reason: `Net points stretched ${zScore > 0 ? "+" : ""}${zScore.toFixed(2)}σ from session mean; tight risk-reward favors booking profits or waiting for pullback.`,
      };
    } else if (efficiencyRatio < 0.28 && volExpansionRatio < 0.85) {
      tradePlan = {
        score,
        grade: "Low-Edge Chop / Squeeze",
        action: "Wait for Breakout (or Theta)",
        tone: "neutral",
        entryZone: `CE > ${dayHigh.toFixed(1)} | PE < ${dayLow.toFixed(1)}`,
        stopLevel: `Invalidates back inside ${levels.mean.toFixed(1)}`,
        targetZone: `±${Math.max(4, bandBuffer * 1.4).toFixed(1)} pts expansion`,
        reason: `Low directional efficiency (${efficiencyRatio.toFixed(2)}) & compressed vol (${volExpansionRatio.toFixed(2)}×) — wait for range break with breadth confirmation.`,
      };
    } else if (isBullTilt) {
      const entryLow = Math.min(latest.net, levels.mean);
      const entryHigh = Math.max(latest.net, dayHigh);
      const stopVal = Math.min(levels.lowerBand, levels.mean - bandBuffer * 0.6);
      const targetVal = Math.max(dayHigh + bandBuffer * 0.8, levels.upperBand + bandBuffer * 0.5);
      tradePlan = {
        score,
        grade: score >= 70 ? "High-Conviction Bullish" : "Moderate Bullish",
        action: "Buy CE on Pullback / Breakout",
        tone: "bull",
        entryZone: `${entryLow.toFixed(1)} to ${entryHigh.toFixed(1)} pts`,
        stopLevel: `Exit below ${stopVal.toFixed(1)} pts`,
        targetZone: `${targetVal.toFixed(1)}+ pts`,
        reason: `Positive breadth (${latest.posCount}/50) & ER ${efficiencyRatio.toFixed(2)} favor CE entries near rolling mean (${levels.mean.toFixed(1)}) or above HOD (${dayHigh.toFixed(1)}).`,
      };
    } else {
      const entryLow = Math.min(latest.net, dayLow);
      const entryHigh = Math.max(latest.net, levels.mean);
      const stopVal = Math.max(levels.upperBand, levels.mean + bandBuffer * 0.6);
      const targetVal = Math.min(dayLow - bandBuffer * 0.8, levels.lowerBand - bandBuffer * 0.5);
      tradePlan = {
        score,
        grade: score >= 70 ? "High-Conviction Bearish" : "Moderate Bearish",
        action: "Buy PE on Bounce / Breakdown",
        tone: "bear",
        entryZone: `${entryLow.toFixed(1)} to ${entryHigh.toFixed(1)} pts`,
        stopLevel: `Exit above ${stopVal.toFixed(1)} pts`,
        targetZone: `${targetVal.toFixed(1)} pts`,
        reason: `Negative breadth (${latest.negCount}/50) & ER ${efficiencyRatio.toFixed(2)} favor PE entries near rolling mean (${levels.mean.toFixed(1)}) or below LOD (${dayLow.toFixed(1)}).`,
      };
    }
  }

  // Move Sustainability ("Will It Stay?") Predictor + Top-3 Concentration
  const isBullMove = latest.net >= 0;
  const dominantStocks = [...latestStocks.values()]
    .filter((s) => (isBullMove ? s.contribution > 0 : s.contribution < 0))
    .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));
  const dominantTotal = dominantStocks.reduce((s, x) => s + Math.abs(x.contribution), 0);
  const top3Sum = dominantStocks
    .slice(0, 3)
    .reduce((s, x) => s + Math.abs(x.contribution), 0);
  const top3ConcentrationPct = dominantTotal > 0.1 ? (top3Sum / dominantTotal) * 100 : 0;

  let givebackPct = 0;
  if (dayRange > 0.1) {
    givebackPct = isBullMove
      ? ((dayHigh - latest.net) / dayRange) * 100
      : ((latest.net - dayLow) / dayRange) * 100;
  }

  const top5Dominant = dominantStocks.slice(0, 5);
  let alignedHeavyweights = 0;
  for (const st of top5Dominant) {
    const info = streakMap.get(st.symbol);
    if (info && (isBullMove ? info.streak >= 1 || info.windowDelta > 0 : info.streak <= -1 || info.windowDelta < 0)) {
      alignedHeavyweights += 1;
    }
  }

  let stayScore = 50;
  let stayVerdict = "Collecting Data";
  let stayTone = "neutral";
  const stayReasons = [];

  if (points.length >= 3) {
    const concScore = top3ConcentrationPct <= 40 ? 25 : top3ConcentrationPct <= 55 ? 16 : 6;
    const givebackScore = givebackPct <= 20 ? 25 : givebackPct <= 45 ? 15 : 5;
    const erScore = Math.round(Math.min(1, efficiencyRatio / 0.65) * 25);
    const hwScore = top5Dominant.length > 0 ? Math.round((alignedHeavyweights / top5Dominant.length) * 15) : 7;
    const flipBonus = (isBullMove && netFlipFlow > 0) || (!isBullMove && netFlipFlow < 0) ? 10 : netFlipFlow === 0 ? 5 : 0;

    stayScore = Math.max(10, Math.min(98, concScore + givebackScore + erScore + hwScore + flipBonus));

    if (stayScore >= 70) {
      stayVerdict = "High Persistence — Likely to Stay";
      stayTone = isBullMove ? "bull" : "bear";
    } else if (stayScore >= 48) {
      stayVerdict = "Moderate — Watch Heavyweights";
      stayTone = "warn";
    } else {
      stayVerdict = "Fragile / Choppy — Fade Risk";
      stayTone = "warn";
    }

    stayReasons.push(
      top3ConcentrationPct > 55
        ? `Narrow leadership: Top 3 stocks drive ${top3ConcentrationPct.toFixed(0)}% of move.`
        : `Broad leadership: Top 3 stocks hold ${top3ConcentrationPct.toFixed(0)}% share.`
    );
    stayReasons.push(
      `Retraced ${givebackPct.toFixed(0)}% from session ${isBullMove ? "high" : "low"}; ${alignedHeavyweights}/${top5Dominant.length || 0} top weights still accelerating.`
    );
  }

  // HOD/LOD timestamps & Bull/Bear pressure ratio
  let highPt = points[0];
  let lowPt = points[0];
  for (const pt of points) {
    if (pt.net > highPt.net) highPt = pt;
    if (pt.net < lowPt.net) lowPt = pt;
  }
  const dayHighTime = highPt.timeLabel;
  const dayLowTime = lowPt.timeLabel;
  const bullBearRatio = latest.pos / Math.max(1, Math.abs(latest.neg));

  // 15-Minute Opening Range Breakout (ORB) from today's first snapshot
  const openMs = new Date(open.fetchedAt).getTime();
  const orbCutoffMs = openMs + 15 * 60_000;
  const orbPoints = points.filter((p) => new Date(p.fetchedAt).getTime() <= orbCutoffMs);
  const orbNets = orbPoints.length > 0 ? orbPoints.map((p) => p.net) : [open.net];
  const orbHigh = Math.max(...orbNets);
  const orbLow = Math.min(...orbNets);
  const orbSpan = orbHigh - orbLow;
  let orbStatus = "Inside Opening Range";
  let orbTone = "neutral";
  if (points.length >= 2) {
    if (latest.net > orbHigh + 0.25) {
      orbStatus = "Bullish ORB Breakout";
      orbTone = "bull";
    } else if (latest.net < orbLow - 0.25) {
      orbStatus = "Bearish ORB Breakdown";
      orbTone = "bear";
    }
  }

  // Intraday Session Phases (IST)
  const phaseDefs = [
    { key: "open", label: "Opening (09:15–10:30)", min: 9 * 60 + 15, max: 10 * 60 + 30 },
    { key: "mid", label: "Midday (10:30–13:30)", min: 10 * 60 + 30, max: 13 * 60 + 30 },
    { key: "close", label: "Closing (13:30–15:30)", min: 13 * 60 + 30, max: 15 * 60 + 35 },
  ];
  const phaseBuckets = phaseDefs.map((d) => ({ ...d, pts: [] }));
  const extendedBucket = { key: "ext", label: "Off-Hours / Extended", pts: [] };
  for (const pt of points) {
    const m = getIstMinutesOfDay(pt.fetchedAt);
    const match = phaseBuckets.find((b) => m >= b.min && m < b.max);
    if (match) match.pts.push(pt);
    else extendedBucket.pts.push(pt);
  }
  const activeBuckets = [...phaseBuckets];
  if (extendedBucket.pts.length > 0) activeBuckets.push(extendedBucket);

  const sessionPhases = activeBuckets.map((b) => {
    if (b.pts.length === 0) {
      return { key: b.key, label: b.label, count: 0, netDelta: 0, high: 0, low: 0, vol: 0 };
    }
    const vals = b.pts.map((p) => p.net);
    const stepDiffs = [];
    for (let i = 1; i < vals.length; i += 1) stepDiffs.push(vals[i] - vals[i - 1]);
    return {
      key: b.key,
      label: b.label,
      count: b.pts.length,
      netDelta: vals[vals.length - 1] - vals[0],
      high: Math.max(...vals),
      low: Math.min(...vals),
      vol: stdDev(stepDiffs),
    };
  });

  // Cumulative Session Movers Since Day Open
  const openMovers = [];
  if (rowsWithStocks.length >= 2) {
    for (const [symbol, cur] of latestStocks.entries()) {
      const first = openStocks.get(symbol);
      if (!first) continue;
      const sessionDelta = cur.contribution - first.contribution;
      if (Math.abs(sessionDelta) >= 0.05) {
        openMovers.push({
          symbol,
          openContrib: first.contribution,
          nowContrib: cur.contribution,
          sessionDelta,
          ltp: cur.ltp,
          changepct: cur.changepct,
        });
      }
    }
    openMovers.sort((a, b) => Math.abs(b.sessionDelta) - Math.abs(a.sessionDelta));
  }

  const timeframeCatcher = computeTimeframeCatcher(points);

  // All-Stocks Multi-Timeframe Tiles (Current Pts + 1m, 5m, 15m, 1h deltas)
  const hasStockHistory = rowsWithStocks.length >= 2;
  const prevStockRow = hasStockHistory ? rowsWithStocks[rowsWithStocks.length - 2] : null;
  const stockRef1m = hasStockHistory ? findRowMinutesAgo(rowsWithStocks, latestMs, 1) : null;
  const stockRef5m = hasStockHistory ? findRowMinutesAgo(rowsWithStocks, latestMs, 5) : null;
  const stockRef15m = hasStockHistory ? findRowMinutesAgo(rowsWithStocks, latestMs, 15) : null;
  const stockRef1h = hasStockHistory ? findRowMinutesAgo(rowsWithStocks, latestMs, 60) : null;

  const mapPrev = prevStockRow ? extractStockMap(prevStockRow) : null;
  const map1m = stockRef1m ? extractStockMap(stockRef1m) : null;
  const map5m = stockRef5m ? extractStockMap(stockRef5m) : null;
  const map15m = stockRef15m ? extractStockMap(stockRef15m) : null;
  const map1h = stockRef1h ? extractStockMap(stockRef1h) : null;

  const spanMins = (ref) =>
    ref ? Math.max(0, Math.round((latestMs - new Date(ref.fetched_at).getTime()) / 60_000)) : 0;

  const tileSpans = {
    prev: spanMins(prevStockRow),
    m1: spanMins(stockRef1m),
    m5: spanMins(stockRef5m),
    m15: spanMins(stockRef15m),
    m60: spanMins(stockRef1h),
    open: spanMins(hasStockHistory ? openStockRow : null),
  };

  const allStockTiles = [...latestStocks.values()]
    .map((cur) => ({
      symbol: cur.symbol,
      weight: WEIGHT_MAP.get(cur.symbol) ?? null,
      sector: getSectorName(cur.symbol),
      ltp: cur.ltp,
      changepct: cur.changepct,
      contribution: cur.contribution,
      deltaPrev: mapPrev?.has(cur.symbol) ? cur.contribution - mapPrev.get(cur.symbol).contribution : null,
      delta1m: map1m?.has(cur.symbol) ? cur.contribution - map1m.get(cur.symbol).contribution : null,
      delta5m: map5m?.has(cur.symbol) ? cur.contribution - map5m.get(cur.symbol).contribution : null,
      delta15m: map15m?.has(cur.symbol) ? cur.contribution - map15m.get(cur.symbol).contribution : null,
      delta1h: map1h?.has(cur.symbol) ? cur.contribution - map1h.get(cur.symbol).contribution : null,
      deltaOpen:
        hasStockHistory && openStocks.has(cur.symbol)
          ? cur.contribution - openStocks.get(cur.symbol).contribution
          : null,
    }))
    .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));

  const tileMap = new Map(allStockTiles.map((t) => [t.symbol, t]));

  // NSE 20-Sector Multi-Timeframe Momentum & Rotation Tracker
  const sectorStats = new Map();
  const sumOpt = (acc, val) => (val === null || val === undefined ? acc : (acc ?? 0) + val);
  for (const tile of allStockTiles) {
    const sec = tile.sector || "Other";
    if (!sectorStats.has(sec)) {
      sectorStats.set(sec, {
        sector: sec,
        stockCount: 0,
        weightPct: 0,
        pctSum: 0,
        netPts: 0,
        posCount: 0,
        negCount: 0,
        deltaPrev: null,
        delta1m: null,
        delta5m: null,
        delta15m: null,
        delta1h: null,
        deltaOpen: null,
        topSymbol: tile.symbol,
        topAbs: Math.abs(tile.contribution),
        stocks: [],
      });
    }
    const e = sectorStats.get(sec);
    e.stockCount += 1;
    e.weightPct += tile.weight || 0;
    e.pctSum += tile.changepct;
    e.netPts += tile.contribution;
    if (tile.contribution > 0) e.posCount += 1;
    else if (tile.contribution < 0) e.negCount += 1;
    e.deltaPrev = sumOpt(e.deltaPrev, tile.deltaPrev);
    e.delta1m = sumOpt(e.delta1m, tile.delta1m);
    e.delta5m = sumOpt(e.delta5m, tile.delta5m);
    e.delta15m = sumOpt(e.delta15m, tile.delta15m);
    e.delta1h = sumOpt(e.delta1h, tile.delta1h);
    e.deltaOpen = sumOpt(e.deltaOpen, tile.deltaOpen);
    e.stocks.push(tile.symbol);
    if (Math.abs(tile.contribution) > e.topAbs) {
      e.topAbs = Math.abs(tile.contribution);
      e.topSymbol = tile.symbol;
    }
  }

  const sectorClusters = [...sectorStats.values()]
    .map((e) => {
      const avgPct = e.stockCount > 0 ? e.pctSum / e.stockCount : 0;
      const dShort = e.delta1m ?? e.deltaPrev ?? 0;
      const d5 = e.delta5m ?? 0;
      const d15 = e.delta15m ?? 0;
      let momentumLabel = "Flat ↔";
      let momentumTone = "neutral";
      if (dShort > 0.05 && d15 < -0.15) {
        momentumLabel = "Reversing ↑";
        momentumTone = "bull";
      } else if (dShort < -0.05 && d15 > 0.15) {
        momentumLabel = "Reversing ↓";
        momentumTone = "bear";
      } else if (dShort > 0.08 && d5 > 0.08) {
        momentumLabel = "Surging ↑";
        momentumTone = "bull";
      } else if (dShort < -0.08 && d5 < -0.08) {
        momentumLabel = "Dumping ↓";
        momentumTone = "bear";
      } else if (d5 > 0.05 || dShort > 0.03) {
        momentumLabel = "Pushing ↑";
        momentumTone = "bull";
      } else if (d5 < -0.05 || dShort < -0.03) {
        momentumLabel = "Sliding ↓";
        momentumTone = "bear";
      }
      return {
        ...e,
        avgPct,
        momentumLabel,
        momentumTone,
      };
    })
    .sort((a, b) => Math.abs(b.netPts) - Math.abs(a.netPts));

  const byFastShort = [...sectorClusters].sort(
    (a, b) => ((b.delta1m ?? b.deltaPrev ?? 0) - (a.delta1m ?? a.deltaPrev ?? 0))
  );
  const byAvgPct = [...sectorClusters].sort((a, b) => b.avgPct - a.avgPct);
  const fastestUp = byFastShort[0] && (byFastShort[0].delta1m ?? byFastShort[0].deltaPrev ?? 0) > 0.02
    ? byFastShort[0]
    : null;
  const lastFast = byFastShort[byFastShort.length - 1];
  const fastestDown = lastFast && (lastFast.delta1m ?? lastFast.deltaPrev ?? 0) < -0.02
    ? lastFast
    : null;
  const sectorMoments = {
    fastestUp,
    fastestDown,
    leaderAvgPct: byAvgPct[0] || null,
    laggardAvgPct: byAvgPct[byAvgPct.length - 1] || null,
    reversals: sectorClusters.filter((s) => s.momentumLabel.includes("Reversing")),
  };

  const heavyweightCatch = {
    top5: buildCohortCatch(NIFTY50_WEIGHTS.slice(0, 5), rowsWithStocks, tileMap, latest.net, 0),
    top10: buildCohortCatch(NIFTY50_WEIGHTS.slice(0, 10), rowsWithStocks, tileMap, latest.net, 0),
    rest: buildCohortCatch(NIFTY50_WEIGHTS.slice(10), rowsWithStocks, tileMap, latest.net, 10),
  };

  const stockMovers1m = [];
  if (hasStockHistory && map1m) {
    for (const [symbol, cur] of latestStocks.entries()) {
      const old = map1m.get(symbol);
      if (!old) continue;
      const contribDelta = cur.contribution - old.contribution;
      const pctDelta = cur.changepct - old.changepct;
      if (Math.abs(contribDelta) >= 0.02) {
        stockMovers1m.push({
          symbol,
          contribDelta,
          pctDelta,
          ltp: cur.ltp,
          contribution: cur.contribution,
        });
      }
    }
    stockMovers1m.sort((a, b) => Math.abs(b.contribDelta) - Math.abs(a.contribDelta));
  }

  // Clear View on Moments: Momentum Radar Gauge, Intraday Timeline & Top Spikes
  const distToHod = Math.max(0, dayHigh - latest.net);
  const distToLod = Math.max(0, latest.net - dayLow);
  let proximityAlert = "Mid-Range Flow";
  let proximityTone = "neutral";
  if (points.length >= 3 && dayRange > 3 && distToHod <= 2.5) {
    proximityAlert = "Testing HOD (Breakout Watch)";
    proximityTone = "bull";
  } else if (points.length >= 3 && dayRange > 3 && distToLod <= 2.5) {
    proximityAlert = "Testing LOD (Breakdown Watch)";
    proximityTone = "bear";
  } else if (delta1m > 0.5 && delta5m > 0.5 && delta15m < -2) {
    proximityAlert = "Early Reversal Up (1m–5m ↑ vs 15m ↓)";
    proximityTone = "bull";
  } else if (delta1m < -0.5 && delta5m < -0.5 && delta15m > 2) {
    proximityAlert = "Early Reversal Down (1m–5m ↓ vs 15m ↑)";
    proximityTone = "bear";
  }

  const norm1m = Math.max(-1, Math.min(1, delta1m / Math.max(2, tickVol * 1.5)));
  const norm5m = Math.max(-1, Math.min(1, delta5m / Math.max(4, tickVol * 3)));
  const normBreadth = Math.max(-1, Math.min(1, breadthDelta5m / 6));
  const normRange = (rangePosPct - 50) / 50;
  const momentScore =
    points.length >= 2
      ? Math.round((norm1m * 0.35 + norm5m * 0.3 + normBreadth * 0.2 + normRange * 0.15) * 100)
      : 0;

  let momentLabel = "Neutral / Coiling";
  let momentTone = "neutral";
  if (momentScore >= 55) {
    momentLabel = "Strong Bullish Surge";
    momentTone = "bull";
  } else if (momentScore >= 20) {
    momentLabel = "Bullish Momentum";
    momentTone = "bull";
  } else if (momentScore <= -55) {
    momentLabel = "Strong Bearish Flush";
    momentTone = "bear";
  } else if (momentScore <= -20) {
    momentLabel = "Bearish Momentum";
    momentTone = "bear";
  }

  const momentTimeline = [];
  const stepSpikes = [];
  if (points.length >= 2) {
    let runningHigh = points[0].net;
    let runningLow = points[0].net;

    for (let i = 1; i < points.length; i += 1) {
      const prev = points[i - 1];
      const cur = points[i];
      const stepDelta = cur.net - prev.net;
      const breadthShift = cur.posCount - prev.posCount;
      const ageMin = Math.max(
        0,
        Math.round((latestMs - new Date(cur.fetchedAt).getTime()) / 60_000)
      );

      if (Math.abs(stepDelta) >= 0.25) {
        stepSpikes.push({
          id: `spike-${cur.id ?? i}`,
          timeLabel: cur.timeLabel,
          ageMin,
          stepDelta,
          netAfter: cur.net,
          breadthShift,
          breadth: `${cur.posCount}+/${cur.negCount}-`,
        });
      }

      if (prev.net <= 0 && cur.net > 0.25) {
        momentTimeline.push({
          id: `zcross-up-${i}`,
          timeLabel: cur.timeLabel,
          ageMin,
          title: "Crossed Above 0 (+)",
          detail: `Net turned positive (${cur.net.toFixed(2)} pts) · ${cur.posCount}+ / ${cur.negCount}-`,
          severity: "bull",
          net: cur.net,
          delta: stepDelta,
        });
      } else if (prev.net >= 0 && cur.net < -0.25) {
        momentTimeline.push({
          id: `zcross-dn-${i}`,
          timeLabel: cur.timeLabel,
          ageMin,
          title: "Cracked Below 0 (−)",
          detail: `Net turned negative (${cur.net.toFixed(2)} pts) · ${cur.posCount}+ / ${cur.negCount}-`,
          severity: "bear",
          net: cur.net,
          delta: stepDelta,
        });
      }

      if (cur.net > runningHigh + 1.5) {
        runningHigh = cur.net;
        momentTimeline.push({
          id: `hod-${i}`,
          timeLabel: cur.timeLabel,
          ageMin,
          title: "New Session High (HOD)",
          detail: `Pushed to ${cur.net.toFixed(2)} pts (+${stepDelta.toFixed(2)} step)`,
          severity: "bull",
          net: cur.net,
          delta: stepDelta,
        });
      } else if (cur.net < runningLow - 1.5) {
        runningLow = cur.net;
        momentTimeline.push({
          id: `lod-${i}`,
          timeLabel: cur.timeLabel,
          ageMin,
          title: "New Session Low (LOD)",
          detail: `Dropped to ${cur.net.toFixed(2)} pts (${stepDelta.toFixed(2)} step)`,
          severity: "bear",
          net: cur.net,
          delta: stepDelta,
        });
      }

      if (tickVol > 0.05 && Math.abs(stepDelta) >= tickVol * 1.8) {
        momentTimeline.push({
          id: `volspike-${i}`,
          timeLabel: cur.timeLabel,
          ageMin,
          title: stepDelta > 0 ? "Bullish Vol Spike" : "Bearish Vol Spike",
          detail: `${stepDelta > 0 ? "+" : ""}${stepDelta.toFixed(2)} pts (${(
            Math.abs(stepDelta) / tickVol
          ).toFixed(1)}× σ) → ${cur.net.toFixed(2)} pts`,
          severity: stepDelta > 0 ? "bull" : "bear",
          net: cur.net,
          delta: stepDelta,
        });
      }

      if (Math.abs(breadthShift) >= 3) {
        momentTimeline.push({
          id: `bsurge-${i}`,
          timeLabel: cur.timeLabel,
          ageMin,
          title: breadthShift > 0 ? "Breadth Surge ↑" : "Breadth Drop ↓",
          detail: `${breadthShift > 0 ? "+" : ""}${breadthShift} stocks shifted (now ${cur.posCount}+/${cur.negCount}-)`,
          severity: "warn",
          net: cur.net,
          delta: stepDelta,
        });
      }
    }
  }

  momentTimeline.reverse();
  stepSpikes.sort((a, b) => Math.abs(b.stepDelta) - Math.abs(a.stepDelta));

  const momentView = {
    score: momentScore,
    label: momentLabel,
    tone: momentTone,
    distToHod,
    distToLod,
    proximityAlert,
    proximityTone,
    timeline: momentTimeline.slice(0, 20),
    topSpikes: stepSpikes.slice(0, 8),
  };

  const prevPoint = points.length >= 2 ? points[points.length - 2] : null;
  const prevNetDelta = prevPoint ? latest.net - prevPoint.net : null;
  const prevPosDelta = prevPoint ? latest.pos - prevPoint.pos : null;
  const prevNegDelta = prevPoint ? latest.neg - prevPoint.neg : null;
  const prevTimeLabel = prevPoint ? prevPoint.timeLabel : null;

  return {
    count: points.length,
    points: chartPoints,
    latest,
    open,
    prevPoint,
    prevNetDelta,
    prevPosDelta,
    prevNegDelta,
    prevTimeLabel,
    dayHigh,
    dayLow,
    dayHighTime,
    dayLowTime,
    dayRange,
    bullBearRatio,
    meanNet,
    levelStd,
    zScore,
    rangePosPct,
    tickVol,
    recentVol,
    volExpansionRatio,
    sessionVolProj,
    efficiencyRatio,
    delta1m,
    delta5m,
    delta15m,
    breadthDelta5m,
    acceleration,
    regime,
    bias,
    strategyHint,
    levels,
    tradePlan,
    orb: {
      high: orbHigh,
      low: orbLow,
      span: orbSpan,
      status: orbStatus,
      tone: orbTone,
      samples: orbPoints.length,
    },
    sessionPhases,
    timeframeCatcher,
    allStockTiles,
    tileSpans,
    heavyweightCatch,
    momentView,
    signals,
    stockMovers1m: stockMovers1m.slice(0, 8),
    stockMovers: stockMovers.slice(0, 8),
    openMovers: openMovers.slice(0, 8),
    recentFlips,
    window15mFlips,
    openFlips,
    nearZeroRadar,
    netFlipFlow,
    sustainedMovers: {
      bullish: sustainedBullish,
      bearish: sustainedBearish,
    },
    sectorClusters,
    sectorMoments,
    stayPredictor: {
      score: stayScore,
      verdict: stayVerdict,
      tone: stayTone,
      top3ConcentrationPct,
      givebackPct,
      alignedHeavyweights,
      topHeavyweightsCount: top5Dominant.length,
      reasons: stayReasons,
    },
  };
}
