"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient as createSupabaseBrowserClient } from "../utils/supabase/client";
import {
  BarsView,
  DeltaBadge,
  PillsView,
  StockOptionLink,
  TableView,
  TilesView,
  formatDeltaArrow,
  formatSigned,
} from "../components/StockViews";
import {
  computeFastTradeRadar,
  computeLiveCohortSummary,
  computeLiveSectorSummary,
  getStockSector,
} from "../utils/niftyWeights";

function playPulseChime(isBull = true) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(isBull ? 740 : 440, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(isBull ? 988 : 330, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.24);
    setTimeout(() => ctx.close().catch(() => {}), 300);
  } catch {
    // Ignore browser audio blocks
  }
}

function summarizeContribData(d) {
  const list = Array.isArray(d?.indexContributionList) ? d.indexContributionList : [];
  const posList = Array.isArray(d?.positiveIndexContributionList)
    ? d.positiveIndexContributionList
    : list.filter((item) => (Number(item.contribution) || 0) > 0);
  const negList = Array.isArray(d?.negativeIndexContributionList)
    ? d.negativeIndexContributionList
    : list.filter((item) => (Number(item.contribution) || 0) < 0);
  const net = list.reduce((sum, item) => sum + (Number(item.contribution) || 0), 0);
  const posSum = posList.reduce((sum, item) => sum + (Number(item.contribution) || 0), 0);
  const negSum = negList.reduce((sum, item) => sum + (Number(item.contribution) || 0), 0);
  const totalCount = posList.length + negList.length;
  const posPct = totalCount > 0 ? (posList.length / totalCount) * 100 : 50;
  return { list, posList, negList, net, posSum, negSum, posPct };
}

function hasSnapshotChanged(prevData, nextData) {
  const prevList = Array.isArray(prevData?.indexContributionList) ? prevData.indexContributionList : [];
  const nextList = Array.isArray(nextData?.indexContributionList) ? nextData.indexContributionList : [];
  if (prevList.length !== nextList.length) return true;
  const prevMap = new Map(prevList.map((item) => [item.symbol, item]));
  for (const item of nextList) {
    const old = prevMap.get(item.symbol);
    if (!old) return true;
    if (
      Math.abs((Number(item.contribution) || 0) - (Number(old.contribution) || 0)) >= 0.005 ||
      Number(item.ltp) !== Number(old.ltp)
    ) {
      return true;
    }
  }
  return false;
}

const IntradayAnalytics = dynamic(() => import("../components/IntradayAnalytics"), {
  ssr: false,
  loading: () => <div className="status-box">Loading Intraday Analytics...</div>,
});

const REFRESH_INTERVALS = [
  { label: "2s", ms: 2000 },
  { label: "5s", ms: 5000 },
  { label: "10s", ms: 10000 },
];

const STOCK_DESIGNS = [
  { key: "bars", label: "Bars" },
  { key: "tiles", label: "Tiles" },
  { key: "pills", label: "Pills" },
  { key: "table", label: "Table" },
];

const VIEW_COMPONENTS = {
  bars: BarsView,
  tiles: TilesView,
  pills: PillsView,
  table: TableView,
};

function ContributionPanel({
  title,
  items,
  variant,
  totalPoints,
  maxAbs,
  emptyText,
  design,
  barDir = "right",
  prevMap,
  momentMap,
}) {
  const ViewComponent = VIEW_COMPONENTS[design] || TableView;

  return (
    <div className="panel">
      <div className={`panel-head ${variant}`}>
        <span>
          {title} ({items.length})
        </span>
        <span>{formatSigned(totalPoints, " pts")}</span>
      </div>

      {items.length === 0 ? (
        <div className="status-box">{emptyText}</div>
      ) : (
        <ViewComponent
          items={items}
          maxAbs={maxAbs}
          totalPoints={totalPoints}
          barDir={barDir}
          prevMap={prevMap}
          momentMap={momentMap}
        />
      )}
    </div>
  );
}

export default function HomePage() {
  const [activeTab, setActiveTab] = useState("dashboard");
  const [data, setData] = useState(null);
  const [prevData, setPrevData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("contribution");
  const [sectorFilter, setSectorFilter] = useState("ALL");
  const [showCohortSummary, setShowCohortSummary] = useState(false);
  const [showSectors, setShowSectors] = useState(false);
  const [sectorSort, setSectorSort] = useState("avgPct");
  const [viewMode, setViewMode] = useState("split");
  const [design, setDesign] = useState("bars");
  const [showMobileControls, setShowMobileControls] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [refreshIntervalMs, setRefreshIntervalMs] = useState(2000);
  const [lastUpdated, setLastUpdated] = useState("");
  const [dbAutoInsert, setDbAutoInsert] = useState(false);
  const [dbReady, setDbReady] = useState(false);
  const [dbSaving, setDbSaving] = useState(false);
  const [dbError, setDbError] = useState("");
  const [lastDbSaved, setLastDbSaved] = useState("");
  const [giftEnabled, setGiftEnabled] = useState(false);
  const [giftReady, setGiftReady] = useState(false);
  const [giftNifty, setGiftNifty] = useState(null);
  const [prevGiftNifty, setPrevGiftNifty] = useState(null);
  const [showMoment, setShowMoment] = useState(false);
  const [momentReady, setMomentReady] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [soundReady, setSoundReady] = useState(false);
  const [pulseData, setPulseData] = useState(null);
  const [pulseLoading, setPulseLoading] = useState(false);
  const [pulseError, setPulseError] = useState("");
  const [historyRows, setHistoryRows] = useState([]);
  const [historyIstDate, setHistoryIstDate] = useState("");
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [insertFlash, setInsertFlash] = useState("");
  const isFetchingRef = useRef(false);
  const isFetchingGiftRef = useRef(false);
  const isFetchingPulseRef = useRef(false);
  const isSavingDbRef = useRef(false);
  const latestPayloadRef = useRef(null);
  const latestGiftRef = useRef(null);
  const lastChimeRef = useRef({ key: "", at: 0 });
  const flashTimerRef = useRef(null);
  const lastHistoryIdRef = useRef(0);
  const historyIstDateRef = useRef("");
  const hasLoadedHistoryRef = useRef(false);

  const showInsertFlash = useCallback((message) => {
    setInsertFlash(message);
    if (flashTimerRef.current) {
      clearTimeout(flashTimerRef.current);
    }
    flashTimerRef.current = setTimeout(() => {
      setInsertFlash("");
      flashTimerRef.current = null;
    }, 2000);
  }, []);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) {
        clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  const appendRowsDeduped = useCallback((incoming, nextDate) => {
    const dayChanged = Boolean(nextDate && historyIstDateRef.current && historyIstDateRef.current !== nextDate);
    if (nextDate) {
      historyIstDateRef.current = nextDate;
      setHistoryIstDate(nextDate);
    }
    if (dayChanged) {
      lastHistoryIdRef.current = 0;
    }
    if (!Array.isArray(incoming) || incoming.length === 0) {
      if (dayChanged) setHistoryRows([]);
      return;
    }
    setHistoryRows((prev) => {
      const base = dayChanged ? [] : prev;
      const seen = new Set(base.map((r) => r.id));
      const merged = [...base];
      for (const r of incoming) {
        if (r && !seen.has(r.id)) {
          seen.add(r.id);
          merged.push(r);
        }
      }
      const last = merged[merged.length - 1];
      if (last?.id) lastHistoryIdRef.current = last.id;
      return merged;
    });
  }, []);

  const fetchMarketHistory = useCallback(
    async ({ incremental = false } = {}) => {
      setHistoryError("");
      if (!incremental) {
        setHistoryLoading(true);
      }
      try {
        const afterId = incremental ? lastHistoryIdRef.current : 0;
        const url = afterId > 0 ? `/api/market-data?afterId=${afterId}` : "/api/market-data";
        const res = await fetch(url, { cache: "no-store" });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(json.error || `History load failed (${res.status})`);
        }
        hasLoadedHistoryRef.current = true;
        const incoming = Array.isArray(json.rows) ? json.rows : [];
        if (json.incremental) {
          appendRowsDeduped(incoming, json.istDate);
        } else {
          historyIstDateRef.current = json.istDate || "";
          setHistoryIstDate(json.istDate || "");
          setHistoryRows(incoming);
          const last = incoming[incoming.length - 1];
          lastHistoryIdRef.current = last?.id || 0;
        }
      } catch (err) {
        setHistoryError(
          err instanceof Error ? err.message : "Failed to load intraday history"
        );
      } finally {
        setHistoryLoading(false);
      }
    },
    [appendRowsDeduped]
  );

  const fetchIntradayPulse = useCallback(async () => {
    if (isFetchingPulseRef.current) return;
    isFetchingPulseRef.current = true;
    setPulseLoading(true);
    setPulseError("");
    try {
      const res = await fetch("/api/intraday-pulse", { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || `Moment fetch failed (${res.status})`);
      }
      setPulseData(json);
    } catch (err) {
      setPulseError(err instanceof Error ? err.message : "Failed to load moment data");
    } finally {
      isFetchingPulseRef.current = false;
      setPulseLoading(false);
    }
  }, []);

  const recordSnapshot = useCallback(
    async ({ force = false } = {}) => {
      if (isSavingDbRef.current) return;
      isSavingDbRef.current = true;
      setDbSaving(true);
      setDbError("");
      try {
        const pulseSync = fetch("/api/intraday-pulse", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            force,
            payload: latestPayloadRef.current,
            giftNifty: latestGiftRef.current,
          }),
        }).catch(() => null);

        const res = await fetch("/api/market-data", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            force,
            payload: latestPayloadRef.current,
          }),
        });
        await pulseSync;
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(json.error || `DB insert failed (${res.status})`);
        }
        const savedAt = json.inserted?.fetched_at || json.latest?.fetched_at;
        if (savedAt) {
          setLastDbSaved(new Date(savedAt).toLocaleTimeString());
        }
        if (!json.skipped) {
          const netVal = Number(json.inserted?.net_value);
          const netText = Number.isFinite(netVal)
            ? ` • Net ${formatSigned(netVal, " pts")}`
            : "";
          showInsertFlash(`✅ Inserted into DB${netText}`);
          if (hasLoadedHistoryRef.current && json.inserted) {
            appendRowsDeduped([json.inserted], json.istDate || historyIstDateRef.current);
          }
          if (showMoment) {
            fetchIntradayPulse();
          }
        }
      } catch (err) {
        setDbError(err instanceof Error ? err.message : "DB insert failed");
      } finally {
        isSavingDbRef.current = false;
        setDbSaving(false);
      }
    },
    [appendRowsDeduped, fetchIntradayPulse, showInsertFlash, showMoment]
  );

  const fetchGiftNifty = useCallback(async () => {
    if (isFetchingGiftRef.current) return;
    isFetchingGiftRef.current = true;
    try {
      const res = await fetch("/api/giftnifty", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      if (json?.giftNifty) {
        const currentGift = latestGiftRef.current;
        if (
          currentGift &&
          Number(currentGift.lastprice) !== Number(json.giftNifty.lastprice)
        ) {
          setPrevGiftNifty(currentGift);
        }
        latestGiftRef.current = json.giftNifty;
        setGiftNifty(json.giftNifty);
      }
    } catch {
      // Keep dashboard resilient if Gift Nifty endpoint is temporarily unreachable
    } finally {
      isFetchingGiftRef.current = false;
    }
  }, []);

  const fetchPoints = useCallback(async () => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    setError("");
    try {
      const res = await fetch("/api/nifty50points", { cache: "no-store" });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || `Request failed (${res.status})`);
      }
      const json = await res.json();
      const nextData = json?.data || null;
      const currentData = latestPayloadRef.current?.data || null;
      if (currentData && nextData && hasSnapshotChanged(currentData, nextData)) {
        setPrevData(currentData);
      }
      latestPayloadRef.current = json;
      setData(nextData);
      setLastUpdated(new Date().toLocaleTimeString());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load NIFTY 50 points");
    } finally {
      isFetchingRef.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    try {
      const savedPref = window.localStorage.getItem("algoanalysis_db_recording");
      if (savedPref === "true") {
        setDbAutoInsert(true);
      }
      const savedGift = window.localStorage.getItem("algoanalysis_gift_enabled");
      if (savedGift === "true") {
        setGiftEnabled(true);
      }
      const savedMoment = window.localStorage.getItem("algoanalysis_show_moment");
      if (savedMoment === "true") {
        setShowMoment(true);
      }
      const savedSound = window.localStorage.getItem("algoanalysis_sound_alert");
      if (savedSound === "true") {
        setSoundEnabled(true);
      }
    } catch {
      // Ignore storage errors
    } finally {
      setDbReady(true);
      setGiftReady(true);
      setMomentReady(true);
      setSoundReady(true);
    }
  }, []);

  useEffect(() => {
    if (!dbReady) return;
    try {
      window.localStorage.setItem("algoanalysis_db_recording", String(dbAutoInsert));
    } catch {
      // Ignore storage errors
    }
  }, [dbAutoInsert, dbReady]);

  useEffect(() => {
    if (!giftReady) return;
    try {
      window.localStorage.setItem("algoanalysis_gift_enabled", String(giftEnabled));
    } catch {
      // Ignore storage errors
    }
  }, [giftEnabled, giftReady]);

  useEffect(() => {
    if (!momentReady) return;
    try {
      window.localStorage.setItem("algoanalysis_show_moment", String(showMoment));
    } catch {
      // Ignore storage errors
    }
  }, [showMoment, momentReady]);

  useEffect(() => {
    if (!soundReady) return;
    try {
      window.localStorage.setItem("algoanalysis_sound_alert", String(soundEnabled));
    } catch {
      // Ignore storage errors
    }
  }, [soundEnabled, soundReady]);

  useEffect(() => {
    if (!momentReady || !showMoment) return undefined;
    fetchIntradayPulse();
    const timer = setInterval(() => {
      fetchIntradayPulse();
    }, 60_000);
    return () => clearInterval(timer);
  }, [momentReady, showMoment, fetchIntradayPulse]);

  useEffect(() => {
    fetchPoints();
  }, [fetchPoints]);

  useEffect(() => {
    if (!giftReady || !giftEnabled) return;
    fetchGiftNifty();
  }, [giftReady, giftEnabled, fetchGiftNifty]);

  useEffect(() => {
    if (!autoRefresh) return undefined;
    const timer = setInterval(() => {
      fetchPoints();
      if (giftEnabled) {
        fetchGiftNifty();
      }
    }, refreshIntervalMs);
    return () => clearInterval(timer);
  }, [autoRefresh, refreshIntervalMs, giftEnabled, fetchPoints, fetchGiftNifty]);

  // 1-minute Postgres snapshot recorder runs continuously regardless of active tab
  useEffect(() => {
    if (!dbReady || !dbAutoInsert) return undefined;
    recordSnapshot({ force: false });
    const timer = setInterval(() => {
      recordSnapshot({ force: false });
    }, 60_000);
    return () => clearInterval(timer);
  }, [dbReady, dbAutoInsert, recordSnapshot]);

  // Lazy-load DB history & Realtime only when user switches to Analytics tab
  useEffect(() => {
    if (activeTab !== "analytics") return undefined;

    if (!hasLoadedHistoryRef.current) {
      fetchMarketHistory({ incremental: false });
    } else {
      fetchMarketHistory({ incremental: true });
    }

    let supabase;
    let channel;
    try {
      supabase = createSupabaseBrowserClient();
      channel = supabase
        .channel("home_analytics_market_data")
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "market_data" },
          () => {
            fetchMarketHistory({ incremental: true });
          }
        )
        .subscribe();
    } catch {
      // Ignore if Realtime is unavailable
    }

    return () => {
      if (supabase && channel) {
        supabase.removeChannel(channel);
      }
    };
  }, [activeTab, fetchMarketHistory]);

  const currentSummary = useMemo(() => summarizeContribData(data), [data]);
  const allList = currentSummary.list;
  const rawPositive = currentSummary.posList;
  const rawNegative = currentSummary.negList;
  const summary = useMemo(
    () => ({
      net: currentSummary.net,
      posSum: currentSummary.posSum,
      negSum: currentSummary.negSum,
      posPct: currentSummary.posPct,
    }),
    [currentSummary]
  );

  const prevSummary = useMemo(() => (prevData ? summarizeContribData(prevData) : null), [prevData]);

  const summaryDeltas = useMemo(() => {
    if (!prevSummary) return null;
    return {
      net: currentSummary.net - prevSummary.net,
      pos: currentSummary.posSum - prevSummary.posSum,
      neg: currentSummary.negSum - prevSummary.negSum,
    };
  }, [currentSummary, prevSummary]);

  const prevStockMap = useMemo(() => {
    if (!prevSummary) return null;
    return new Map(
      prevSummary.list.map((item) => [
        item.symbol,
        {
          contribution: Number(item.contribution) || 0,
          ltp: Number(item.ltp) || 0,
        },
      ])
    );
  }, [prevSummary]);

  const liveCohorts = useMemo(() => computeLiveCohortSummary(allList), [allList]);
  const prevCohortMap = useMemo(() => {
    if (!prevSummary) return null;
    return new Map(computeLiveCohortSummary(prevSummary.list).map((c) => [c.key, c]));
  }, [prevSummary]);

  const rawLiveSectors = useMemo(
    () => computeLiveSectorSummary(allList, prevSummary?.list || null),
    [allList, prevSummary]
  );

  const splitLiveSectors = useMemo(() => {
    const pos = rawLiveSectors
      .filter((s) => s.netPts >= 0)
      .sort((a, b) => b.netPts - a.netPts);
    const neg = rawLiveSectors
      .filter((s) => s.netPts < 0)
      .sort((a, b) => a.netPts - b.netPts);
    return {
      pos,
      neg,
      posSum: pos.reduce((s, x) => s + x.netPts, 0),
      negSum: neg.reduce((s, x) => s + x.netPts, 0),
    };
  }, [rawLiveSectors]);

  const sortedLiveSectors = useMemo(() => {
    const arr = [...rawLiveSectors];
    if (sectorSort === "fast") {
      arr.sort(
        (a, b) =>
          Math.abs(b.deltaPts ?? b.netPts) - Math.abs(a.deltaPts ?? a.netPts) ||
          Math.abs(b.avgPct) - Math.abs(a.avgPct)
      );
    } else if (sectorSort === "pts") {
      arr.sort((a, b) => Math.abs(b.netPts) - Math.abs(a.netPts));
    } else {
      arr.sort((a, b) => b.avgPct - a.avgPct);
    }
    return arr;
  }, [rawLiveSectors, sectorSort]);

  const sectorHighlights = useMemo(() => {
    if (rawLiveSectors.length === 0) return null;
    const byAvg = [...rawLiveSectors].sort((a, b) => b.avgPct - a.avgPct);
    const withDelta = rawLiveSectors.filter((s) => s.deltaPts !== null);
    const byFastUp = [...withDelta].sort((a, b) => (b.deltaPts ?? 0) - (a.deltaPts ?? 0));
    const byFastDn = [...withDelta].sort((a, b) => (a.deltaPts ?? 0) - (b.deltaPts ?? 0));
    return {
      leader: byAvg[0],
      laggard: byAvg[byAvg.length - 1],
      fastUp: byFastUp[0] && byFastUp[0].deltaPts > 0.005 ? byFastUp[0] : null,
      fastDn: byFastDn[0] && byFastDn[0].deltaPts < -0.005 ? byFastDn[0] : null,
    };
  }, [rawLiveSectors]);

  const giftDelta = useMemo(() => {
    if (!giftNifty || !prevGiftNifty) return null;
    return Number(giftNifty.lastprice) - Number(prevGiftNifty.lastprice);
  }, [giftNifty, prevGiftNifty]);

  const pulseStockMap = useMemo(() => {
    if (!showMoment || !Array.isArray(pulseData?.stockDetails)) return null;
    return new Map(pulseData.stockDetails.map((s) => [s.symbol, s]));
  }, [showMoment, pulseData]);

  const pulseSectorMap = useMemo(() => {
    if (!showMoment || !pulseData?.windows) return null;
    const map = new Map();
    for (const tfKey of ["m1", "m5", "m15"]) {
      const w = pulseData.windows[tfKey];
      if (!w?.available || !Array.isArray(w.sectors)) continue;
      for (const sec of w.sectors) {
        if (!map.has(sec.sector)) map.set(sec.sector, {});
        map.get(sec.sector)[tfKey] = sec.deltaPts;
      }
    }
    return map;
  }, [showMoment, pulseData]);

  const pulseCohortMap = useMemo(() => {
    if (!showMoment || !pulseData?.windows) return null;
    const w = pulseData.windows;
    const build = (field) => ({
      m1: w.m1?.available ? w.m1.cohorts?.[field] ?? null : null,
      m5: w.m5?.available ? w.m5.cohorts?.[field] ?? null : null,
      m15: w.m15?.available ? w.m15.cohorts?.[field] ?? null : null,
    });
    return {
      top5: build("top5Delta"),
      top10: build("top10Delta"),
      rest: build("restDelta"),
    };
  }, [showMoment, pulseData]);

  const fastRadar = useMemo(
    () =>
      computeFastTradeRadar({
        allList,
        prevList: prevSummary?.list || null,
        pulseWindows: showMoment ? pulseData?.windows : null,
      }),
    [allList, prevSummary, showMoment, pulseData]
  );

  useEffect(() => {
    if (!soundEnabled || !fastRadar?.isStrongImpulse) return;
    const topSym = fastRadar.fastMovers[0]?.symbol || "top5";
    const key = `${topSym}-${fastRadar.alignment.verdict}`;
    const now = Date.now();
    if (lastChimeRef.current.key === key && now - lastChimeRef.current.at < 60_000) {
      return;
    }
    lastChimeRef.current = { key, at: now };
    const topDelta = fastRadar.fastMovers[0]?.deltaPts ?? fastRadar.top5Jump ?? 0;
    playPulseChime(topDelta >= 0);
  }, [soundEnabled, fastRadar]);

  const maxAbs = useMemo(() => {
    if (allList.length === 0) return 1;
    return Math.max(1, ...allList.map((item) => Math.abs(Number(item.contribution) || 0)));
  }, [allList]);

  const sortAndFilter = useCallback(
    (list, descending = true) => {
      const query = search.trim().toUpperCase();
      const filtered = list.filter((item) => {
        if (query && !(item.symbol || "").toUpperCase().includes(query)) return false;
        if (sectorFilter !== "ALL" && getStockSector(item.symbol) !== sectorFilter) return false;
        return true;
      });

      filtered.sort((a, b) => {
        if (sortBy === "pct") {
          const diff = (Number(b.changepct) || 0) - (Number(a.changepct) || 0);
          return descending ? diff : -diff;
        }
        if (sortBy === "ltp") {
          return (Number(b.ltp) || 0) - (Number(a.ltp) || 0);
        }
        const diff = (Number(b.contribution) || 0) - (Number(a.contribution) || 0);
        return descending ? diff : -diff;
      });

      return filtered;
    },
    [search, sortBy, sectorFilter]
  );

  const positiveItems = useMemo(
    () => sortAndFilter(rawPositive, true),
    [rawPositive, sortAndFilter]
  );

  const negativeItems = useMemo(
    () => sortAndFilter(rawNegative, false),
    [rawNegative, sortAndFilter]
  );

  const combinedItems = useMemo(
    () => sortAndFilter(allList, true),
    [allList, sortAndFilter]
  );

  const filteredTotals = useMemo(() => {
    const posSum = positiveItems.reduce((s, x) => s + (Number(x.contribution) || 0), 0);
    const negSum = negativeItems.reduce((s, x) => s + (Number(x.contribution) || 0), 0);
    const net = combinedItems.reduce((s, x) => s + (Number(x.contribution) || 0), 0);
    let netDelta = null;
    if (prevStockMap) {
      netDelta = combinedItems.reduce((s, x) => {
        const prev = prevStockMap.get(x.symbol);
        return prev ? s + ((Number(x.contribution) || 0) - prev.contribution) : s;
      }, 0);
    }
    return { posSum, negSum, net, netDelta };
  }, [positiveItems, negativeItems, combinedItems, prevStockMap]);

  return (
    <main className="page">
      {insertFlash && (
        <div className="insert-flash-banner" role="status" aria-live="polite">
          {insertFlash}
        </div>
      )}
      <p className="disclaimer-banner">
        ★ Disclaimer: For learning &amp; educational purposes only — not financial advice. All
        market data &amp; APIs are owned by their respective providers/servers.
      </p>
      <header className="header">
        <div>
          <h1 className="title">AlgoAnalysis — NIFTY 50 Points Contribution</h1>
          <p className="subtitle">
            Powered by /api/nifty50points
            {lastUpdated ? ` • Last updated ${lastUpdated}` : ""}
            {lastDbSaved ? ` • DB saved ${lastDbSaved}` : ""}
            {dbError ? ` • DB error: ${dbError}` : ""}
          </p>
        </div>

        <div className="actions">
          <div className="view-switcher" role="tablist" aria-label="Dashboard sections">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "dashboard"}
              className={`switch-tab ${activeTab === "dashboard" ? "active" : ""}`}
              onClick={() => setActiveTab("dashboard")}
            >
              Live Dashboard
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "analytics"}
              className={`switch-tab ${activeTab === "analytics" ? "active" : ""}`}
              onClick={() => setActiveTab("analytics")}
            >
              Analytics
            </button>
          </div>
          <button
            type="button"
            className={`btn db-toggle ${dbError ? "db-err" : dbAutoInsert ? "db-on" : "db-off"}`}
            onClick={() => setDbAutoInsert((v) => !v)}
            title={
              dbError
                ? `DB Error: ${dbError}`
                : lastDbSaved
                ? `Last DB insert: ${lastDbSaved} (auto-inserts every 1m)`
                : "Toggle automatic 1-minute Postgres snapshot insert"
            }
          >
            <span className={`db-dot ${dbError ? "err" : dbAutoInsert ? "on" : "off"}`} />
            {dbSaving ? "DB: Saving..." : `DB 1m: ${dbAutoInsert ? "ON" : "OFF"}`}
          </button>
          {REFRESH_INTERVALS.map((opt) => (
            <button
              key={opt.ms}
              type="button"
              className={`btn ${autoRefresh && refreshIntervalMs === opt.ms ? "active" : ""}`}
              onClick={() => {
                setRefreshIntervalMs(opt.ms);
                setAutoRefresh(true);
              }}
            >
              {opt.label}
            </button>
          ))}
          <button
            type="button"
            className={`btn ${autoRefresh ? "active" : ""}`}
            onClick={() => setAutoRefresh((v) => !v)}
          >
            Auto {refreshIntervalMs / 1000}s: {autoRefresh ? "ON" : "OFF"}
          </button>
          <label
            className={`btn gift-toggle ${giftEnabled ? "active" : ""}`}
            title="Enable or disable Gift Nifty API calls"
          >
            <input
              type="checkbox"
              checked={giftEnabled}
              onChange={(e) => setGiftEnabled(e.target.checked)}
            />
            <span>G</span>
          </label>
          <label
            className={`btn gift-toggle ${showMoment ? "active" : ""}`}
            title="Show 1m, 5m, 15m stored net point changes across all tiles"
          >
            <input
              type="checkbox"
              checked={showMoment}
              onChange={(e) => setShowMoment(e.target.checked)}
            />
            <span>Show Moment</span>
          </label>
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              fetchPoints();
              if (giftEnabled) {
                fetchGiftNifty();
              }
              if (showMoment) {
                fetchIntradayPulse();
              }
            }}
          >
            Refresh
          </button>
        </div>
      </header>

      {activeTab === "dashboard" ? (
        <>
          {fastRadar && (
            <section
              className={`fast-radar-bar ${fastRadar.alignment.tone} ${
                fastRadar.isStrongImpulse ? "is-hot" : ""
              }`}
              aria-label="Fast Heavyweight Radar and Entry Alignment"
            >
              <div className="fast-radar-left">
                <span className={`orb-chip ${fastRadar.alignment.tone}`}>
                  {fastRadar.alignment.verdict}
                </span>
                <span className="fast-radar-reason">{fastRadar.alignment.reason}</span>
              </div>

              <div className="fast-radar-right">
                {fastRadar.fastMovers.length > 0 ? (
                  <span className="fast-movers-wrap">
                    <span className="fast-movers-tag">
                      ⚡ Fast ({fastRadar.moversSource === "1m" ? "1m" : "tick"}):
                    </span>
                    {fastRadar.fastMovers.map((m) => (
                      <span
                        key={m.symbol}
                        className={`delta-chip ${m.deltaPts >= 0 ? "pos" : "neg"}`}
                      >
                        <StockOptionLink symbol={m.symbol} />{" "}
                        {formatDeltaArrow(m.deltaPts, "p")}
                      </span>
                    ))}
                    {fastRadar.fastSector && (
                      <span
                        className={`delta-chip ${
                          fastRadar.fastSector.deltaPts >= 0 ? "pos" : "neg"
                        }`}
                      >
                        {fastRadar.fastSector.sector}{" "}
                        {formatDeltaArrow(fastRadar.fastSector.deltaPts, "p")}
                      </span>
                    )}
                  </span>
                ) : (
                  <span className="fast-movers-tag">
                    ⚡ Fast Movers: Waiting next tick / 1m Δ
                  </span>
                )}
                <button
                  type="button"
                  className={`btn btn-sm ${soundEnabled ? "active" : ""}`}
                  onClick={() => {
                    const next = !soundEnabled;
                    setSoundEnabled(next);
                    if (next) playPulseChime(true);
                  }}
                  title="Play soft chime when a heavyweight spikes ≥ ±0.8 pts"
                >
                  {soundEnabled ? "🔔 Sound: ON" : "🔕 Sound: OFF"}
                </button>
              </div>
            </section>
          )}

          <section className="summary-grid">
            <div className="stat-card pos">
              <div className="stat-label">Positive Contributors</div>
              <div className="stat-value-row">
                <div className="stat-value text-pos">{formatSigned(summary.posSum, " pts")}</div>
                <DeltaBadge
                  delta={summaryDeltas?.pos}
                  suffix=" pts"
                  title="Change vs previous stored data"
                />
              </div>
              <div className="stat-sub">{rawPositive.length} gainers</div>
            </div>

            <div className={`stat-card net-featured ${summary.net >= 0 ? "is-pos" : "is-neg"}`}>
              <div className="stat-label">Net NIFTY 50 Contribution</div>
              <div className="stat-value-row">
                <div className={`stat-value-lg ${summary.net >= 0 ? "text-pos" : "text-neg"}`}>
                  {formatSigned(summary.net, " pts")}
                </div>
                <DeltaBadge
                  delta={summaryDeltas?.net}
                  suffix=" pts"
                  showFlat={Boolean(summaryDeltas)}
                  title="Change vs previous stored data"
                />
              </div>
              <div className="stat-sub">
                <span className="text-pos">
                  {rawPositive.length} Positive ({formatSigned(summary.posSum, " pts")})
                </span>{" "}
                /{" "}
                <span className="text-neg">
                  {rawNegative.length} Negative ({formatSigned(summary.negSum, " pts")})
                </span>{" "}
                ({allList.length} total)
              </div>
              <div className="breadth-track">
                <div className="breadth-fill" style={{ width: `${summary.posPct}%` }} />
              </div>
              {giftEnabled && giftNifty && (
                <div className="gift-nifty-strip">
                  <span className="gift-nifty-tag">GIFT NIFTY</span>
                  <strong className="gift-nifty-price">
                    {Number(giftNifty.lastprice || 0).toLocaleString("en-IN", {
                      maximumFractionDigits: 2,
                    })}
                  </strong>
                  <DeltaBadge delta={giftDelta} title="Change vs previous stored GIFT NIFTY" />
                  <span
                    className={`gift-nifty-chg ${
                      Number(giftNifty.daychange) >= 0 ? "text-pos" : "text-neg"
                    }`}
                  >
                    {formatSigned(giftNifty.daychange, "")} (
                    {formatSigned(giftNifty.perchange, "%")})
                  </span>
                  {giftNifty.timestmp && (
                    <span className="gift-nifty-time">• {giftNifty.timestmp}</span>
                  )}
                </div>
              )}
              {showMoment && (
                <div className="net-moment-bar">
                  {pulseLoading && !pulseData ? (
                    <span className="tile-ltp">Loading 1m / 5m / 15m moments...</span>
                  ) : pulseError ? (
                    <span className="text-neg">Moment: {pulseError}</span>
                  ) : (pulseData?.count ?? 0) < 2 ? (
                    <span className="tile-ltp">
                      Moment: Need 2+ 1m snapshots ({pulseData?.count || 0} today)
                    </span>
                  ) : (
                    <>
                      {[
                        { key: "1m", w: pulseData?.windows?.m1 },
                        { key: "5m", w: pulseData?.windows?.m5 },
                        { key: "15m", w: pulseData?.windows?.m15 },
                      ].map(({ key, w }) => {
                        const val = w?.available ? w.nifty?.netDelta : null;
                        return (
                          <span key={key} className="net-moment-pill">
                            <strong>{key}:</strong>{" "}
                            <span
                              className={
                                val === null
                                  ? "tile-ltp"
                                  : val > 0.005
                                  ? "text-pos"
                                  : val < -0.005
                                  ? "text-neg"
                                  : "tile-ltp"
                              }
                            >
                              {val === null ? "—" : formatDeltaArrow(val, "p")}
                            </span>
                            {giftEnabled && w?.gift?.available && (
                              <span className="tile-ltp">
                                {" "}
                                (G {formatDeltaArrow(w.gift.priceDelta, "")})
                              </span>
                            )}
                          </span>
                        );
                      })}
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="stat-card neg">
              <div className="stat-label">Negative Contributors</div>
              <div className="stat-value-row">
                <div className="stat-value text-neg">{formatSigned(summary.negSum, " pts")}</div>
                <DeltaBadge
                  delta={summaryDeltas?.neg}
                  suffix=" pts"
                  title="Change vs previous stored data"
                />
              </div>
              <div className="stat-sub">{rawNegative.length} losers</div>
            </div>
          </section>

          {allList.length > 0 && (
            <div className="home-summary-split">
              <section className="panel home-cohort-panel" aria-label="NIFTY and cohort net summary">
              <div className="panel-head neutral home-cohort-head">
                <div className="analytics-title-group">
                  <span>NIFTY &amp; Weightage Summary</span>
                  {!showCohortSummary &&
                    liveCohorts.map((c) => (
                      <span key={c.key} className="analytics-meta-chip">
                        {c.key === "rest" ? "11–50" : c.label}:{" "}
                        <strong className={c.net >= 0 ? "text-pos" : "text-neg"}>
                          {formatSigned(c.net, "")}
                        </strong>
                      </span>
                    ))}
                </div>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setShowCohortSummary((v) => !v)}
                >
                  {showCohortSummary ? "Hide" : "Show"}
                </button>
              </div>
              {showCohortSummary && (
                <div className="home-cohort-strip">
                  <div
                    className={`home-cohort-line ${
                      summary.net > 0.25 ? "bull" : summary.net < -0.25 ? "bear" : "neutral"
                    }`}
                  >
                    <strong>NIFTY 50 (100%)</strong> Net is{" "}
                    <strong className={summary.net >= 0 ? "text-pos" : "text-neg"}>
                      {formatSigned(summary.net, " pts")}
                    </strong>{" "}
                    {summaryDeltas ? (
                      <>
                        <DeltaBadge
                          delta={summaryDeltas.net}
                          suffix=" pts"
                          showFlat
                          title="Change vs previous stored data"
                        />{" "}
                        (from {formatSigned(prevSummary.net, " pts")}){" "}
                      </>
                    ) : (
                      <span className="tile-ltp">(baseline stored — waiting next update) </span>
                    )}
                    — Positive:{" "}
                    <span className="text-pos">
                      {formatSigned(summary.posSum, " pts")} ({rawPositive.length})
                    </span>
                    , Negative:{" "}
                    <span className="text-neg">
                      {formatSigned(summary.negSum, " pts")} ({rawNegative.length})
                    </span>
                    .
                  </div>
                  {liveCohorts.map((c) => {
                    const prevCohort = prevCohortMap?.get(c.key);
                    const cohortDelta = prevCohort ? c.net - prevCohort.net : null;
                    const posDelta = prevCohort ? c.pos - prevCohort.pos : null;
                    const negDelta = prevCohort ? c.neg - prevCohort.neg : null;
                    const tone = c.net > 0.25 ? "bull" : c.net < -0.25 ? "bear" : "neutral";
                    return (
                      <div key={c.key} className={`home-cohort-line ${tone}`}>
                        <strong>
                          {c.label} ({c.weightPct.toFixed(1)}%)
                        </strong>{" "}
                        Net is{" "}
                        <strong className={c.net >= 0 ? "text-pos" : "text-neg"}>
                          {formatSigned(c.net, " pts")}
                        </strong>{" "}
                        {cohortDelta !== null && (
                          <>
                            <DeltaBadge
                              delta={cohortDelta}
                              suffix=" pts"
                              showFlat
                              title="Change vs previous stored data"
                            />{" "}
                          </>
                        )}
                        — Positive:{" "}
                        <span className="text-pos">
                          {formatSigned(c.pos, " pts")} ({c.posCount})
                        </span>{" "}
                        <DeltaBadge delta={posDelta} />
                        , Negative:{" "}
                        <span className="text-neg">
                          {formatSigned(c.neg, " pts")} ({c.negCount})
                        </span>{" "}
                        <DeltaBadge delta={negDelta} />
                        {showMoment && pulseCohortMap?.[c.key] && (
                          <span className="cohort-moment-inline">
                            {" "}
                            | 1m:{" "}
                            <strong
                              className={
                                (pulseCohortMap[c.key].m1 ?? 0) >= 0 ? "text-pos" : "text-neg"
                              }
                            >
                              {pulseCohortMap[c.key].m1 === null
                                ? "—"
                                : formatDeltaArrow(pulseCohortMap[c.key].m1, "p")}
                            </strong>
                            , 5m:{" "}
                            <strong
                              className={
                                (pulseCohortMap[c.key].m5 ?? 0) >= 0 ? "text-pos" : "text-neg"
                              }
                            >
                              {pulseCohortMap[c.key].m5 === null
                                ? "—"
                                : formatDeltaArrow(pulseCohortMap[c.key].m5, "p")}
                            </strong>
                            , 15m:{" "}
                            <strong
                              className={
                                (pulseCohortMap[c.key].m15 ?? 0) >= 0 ? "text-pos" : "text-neg"
                              }
                            >
                              {pulseCohortMap[c.key].m15 === null
                                ? "—"
                                : formatDeltaArrow(pulseCohortMap[c.key].m15, "p")}
                            </strong>
                          </span>
                        )}
                        .
                      </div>
                    );
                  })}
                </div>
              )}
              </section>

              {rawLiveSectors.length > 0 && (
                <section className="panel home-sectors-panel" aria-label="NIFTY Sector Split">
              <div className="panel-head neutral home-sectors-head">
                <div className="analytics-title-group">
                  <span>NIFTY Sector Rotation ({rawLiveSectors.length})</span>
                  {sectorHighlights?.leader && (
                    <span className="analytics-meta-chip">
                      Top:{" "}
                      <strong className="text-pos">
                        {sectorHighlights.leader.sector} (
                        {formatSigned(sectorHighlights.leader.avgPct, "%")})
                      </strong>
                    </span>
                  )}
                  {sectorHighlights?.laggard && (
                    <span className="analytics-meta-chip">
                      Weak:{" "}
                      <strong className="text-neg">
                        {sectorHighlights.laggard.sector} (
                        {formatSigned(sectorHighlights.laggard.avgPct, "%")})
                      </strong>
                    </span>
                  )}
                  {sectorHighlights?.fastUp && (
                    <span className="analytics-meta-chip">
                      Fast ↑:{" "}
                      <strong className="text-pos">
                        {sectorHighlights.fastUp.sector}{" "}
                        {formatSigned(sectorHighlights.fastUp.deltaPts, "")}
                      </strong>
                    </span>
                  )}
                  {sectorHighlights?.fastDn && (
                    <span className="analytics-meta-chip">
                      Fast ↓:{" "}
                      <strong className="text-neg">
                        {sectorHighlights.fastDn.sector}{" "}
                        {formatSigned(sectorHighlights.fastDn.deltaPts, "")}
                      </strong>
                    </span>
                  )}
                </div>

                <div className="analytics-head-actions">
                  {sectorFilter !== "ALL" && (
                    <button
                      type="button"
                      className="btn btn-sm active"
                      onClick={() => setSectorFilter("ALL")}
                    >
                      Clear: {sectorFilter} ×
                    </button>
                  )}
                  <div className="flip-tabs">
                    {[
                      { key: "avgPct", label: "Avg %" },
                      { key: "fast", label: "Fastest Δ" },
                      { key: "pts", label: "Net Pts" },
                      { key: "pn", label: "P&N" },
                    ].map((s) => (
                      <button
                        key={s.key}
                        type="button"
                        className={`flip-tab ${sectorSort === s.key ? "active" : ""}`}
                        onClick={() => setSectorSort(s.key)}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setShowSectors((v) => !v)}
                  >
                    {showSectors ? "Hide" : "Show"}
                  </button>
                </div>
              </div>

              {showSectors &&
                (() => {
                  const renderSectorChip = (sec) => {
                    const isPos =
                      sectorSort === "pn" || sectorSort === "pts"
                        ? sec.netPts >= 0
                        : sec.avgPct >= 0;
                    const isSelected = sectorFilter === sec.sector;
                    return (
                      <button
                        key={sec.sector}
                        type="button"
                        className={`home-sector-chip ${isPos ? "pos" : "neg"} ${
                          isSelected ? "selected" : ""
                        }`}
                        onClick={() =>
                          setSectorFilter((cur) => (cur === sec.sector ? "ALL" : sec.sector))
                        }
                        title={`${sec.sector} (${sec.stockCount} stocks, ${sec.weightPct.toFixed(
                          1
                        )}% wt) · Top: ${sec.topSymbol} · Click to filter`}
                      >
                        <div className="hsec-top">
                          <span className="hsec-name">{sec.sector}</span>
                          <span className="hsec-cnt">{sec.stockCount}</span>
                        </div>
                        <div className="hsec-mid">
                          <strong className={sec.avgPct >= 0 ? "text-pos" : "text-neg"}>
                            {formatSigned(sec.avgPct, "%")}
                          </strong>
                          <span className={sec.netPts >= 0 ? "text-pos" : "text-neg"}>
                            {formatSigned(sec.netPts, "p")}
                          </span>
                        </div>
                        {sec.deltaPts !== null && (
                          <div className="hsec-delta">
                            <DeltaBadge delta={sec.deltaPts} suffix="p" threshold={0.005} />
                          </div>
                        )}
                        {showMoment && pulseSectorMap?.get(sec.sector) && (
                          <div className="tile-moment-grid">
                            {[
                              { key: "1m", val: pulseSectorMap.get(sec.sector).m1 ?? null },
                              { key: "5m", val: pulseSectorMap.get(sec.sector).m5 ?? null },
                              { key: "15m", val: pulseSectorMap.get(sec.sector).m15 ?? null },
                            ].map((tf) => (
                              <div key={tf.key} className="tile-moment-cell">
                                <span className="tile-moment-lbl">{tf.key}</span>
                                <strong
                                  className={
                                    tf.val === null
                                      ? "tile-ltp"
                                      : tf.val > 0.005
                                      ? "text-pos"
                                      : tf.val < -0.005
                                      ? "text-neg"
                                      : "tile-ltp"
                                  }
                                >
                                  {tf.val === null ? "—" : formatDeltaArrow(tf.val, "")}
                                </strong>
                              </div>
                            ))}
                          </div>
                        )}
                      </button>
                    );
                  };

                  if (sectorSort === "pn") {
                    return (
                      <div className="home-sector-split">
                        <div className="home-sector-col">
                          <div className="atile-split-head pos">
                            <span>Positive ({splitLiveSectors.pos.length})</span>
                            <strong>{formatSigned(splitLiveSectors.posSum, "p")}</strong>
                          </div>
                          <div className="home-sector-col-grid">
                            {splitLiveSectors.pos.length === 0 ? (
                              <div className="subpanel-empty">No positive sectors.</div>
                            ) : (
                              splitLiveSectors.pos.map(renderSectorChip)
                            )}
                          </div>
                        </div>
                        <div className="home-sector-col">
                          <div className="atile-split-head neg">
                            <span>Negative ({splitLiveSectors.neg.length})</span>
                            <strong>{formatSigned(splitLiveSectors.negSum, "p")}</strong>
                          </div>
                          <div className="home-sector-col-grid">
                            {splitLiveSectors.neg.length === 0 ? (
                              <div className="subpanel-empty">No negative sectors.</div>
                            ) : (
                              splitLiveSectors.neg.map(renderSectorChip)
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div className="home-sector-grid">
                      {sortedLiveSectors.map(renderSectorChip)}
                    </div>
                  );
                })()}
                </section>
              )}
            </div>
          )}

          <button
            type="button"
            className="mobile-controls-toggle"
            onClick={() => setShowMobileControls((v) => !v)}
          >
            {showMobileControls ? "▾ Hide options" : "▸ Show options"}
          </button>

          <section className={`toolbar ${showMobileControls ? "mobile-open" : ""}`}>
            <div className="toolbar-group">
              <input
                type="text"
                className="input"
                placeholder="Search symbol..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <select
                className="select"
                value={sectorFilter}
                onChange={(e) => setSectorFilter(e.target.value)}
              >
                <option value="ALL">All Sectors ({rawLiveSectors.length})</option>
                {rawLiveSectors
                  .map((s) => s.sector)
                  .sort()
                  .map((sec) => (
                    <option key={sec} value={sec}>
                      {sec}
                    </option>
                  ))}
              </select>
              <select
                className="select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
              >
                <option value="contribution">Sort by Contribution</option>
                <option value="pct">Sort by % Change</option>
                <option value="ltp">Sort by LTP</option>
              </select>
            </div>

            <span
              className={`toolbar-net-pill ${filteredTotals.net >= 0 ? "pos" : "neg"}`}
              title="Net NIFTY contribution points for current filter"
            >
              {sectorFilter !== "ALL" ? `${sectorFilter} Net:` : "Net:"}{" "}
              <strong>{formatSigned(filteredTotals.net, " pts")}</strong>
              <DeltaBadge
                delta={filteredTotals.netDelta}
                suffix=" pts"
                title="Change vs previous stored data"
              />
            </span>

            <div className="toolbar-group">
              {STOCK_DESIGNS.map((d) => (
                <button
                  key={d.key}
                  type="button"
                  className={`btn ${design === d.key ? "active" : ""}`}
                  onClick={() => setDesign(d.key)}
                >
                  {d.label}
                </button>
              ))}
            </div>

            <div className="toolbar-group">
              <button
                type="button"
                className={`btn ${viewMode === "split" ? "active" : ""}`}
                onClick={() => setViewMode("split")}
              >
                Positive &amp; Negative
              </button>
              <button
                type="button"
                className={`btn ${viewMode === "all" ? "active" : ""}`}
                onClick={() => setViewMode("all")}
              >
                All ({combinedItems.length})
              </button>
            </div>
          </section>

          {loading && <div className="status-box">Loading NIFTY 50 contributions...</div>}
          {!loading && error && <div className="status-box error">{error}</div>}

          {!loading && !error && viewMode === "split" && (
            <section
              className={
                design === "bars" || design === "tiles" || design === "pills"
                  ? `split-grid split-side-mobile split-${design}`
                  : "split-grid"
              }
            >
              <ContributionPanel
                title="Positive"
                items={positiveItems}
                variant="pos"
                totalPoints={filteredTotals.posSum}
                maxAbs={maxAbs}
                emptyText="No positive contributors match your filter."
                design={design}
                barDir="left"
                prevMap={prevStockMap}
                momentMap={pulseStockMap}
              />
              <ContributionPanel
                title="Negative"
                items={negativeItems}
                variant="neg"
                totalPoints={filteredTotals.negSum}
                maxAbs={maxAbs}
                emptyText="No negative contributors match your filter."
                design={design}
                barDir="right"
                prevMap={prevStockMap}
                momentMap={pulseStockMap}
              />
            </section>
          )}

          {!loading && !error && viewMode === "all" && (
            <ContributionPanel
              title="All NIFTY 50 Contributors"
              items={combinedItems}
              variant="neutral"
              totalPoints={filteredTotals.net}
              maxAbs={maxAbs}
              emptyText="No stocks match your filter."
              design={design}
              barDir="auto"
              prevMap={prevStockMap}
              momentMap={pulseStockMap}
            />
          )}
        </>
      ) : (
        <div className="analytics-tab-wrap">
          <div className="analytics-live-strip">
            <span>
              Live Net:{" "}
              <strong className={summary.net >= 0 ? "text-pos" : "text-neg"}>
                {formatSigned(summary.net, " pts")}
              </strong>{" "}
              ({rawPositive.length}+ / {rawNegative.length}-)
            </span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => fetchMarketHistory({ incremental: false })}
            >
              Refresh DB History
            </button>
          </div>
          <IntradayAnalytics
            rows={historyRows}
            istDate={historyIstDate}
            loading={historyLoading}
            error={historyError}
            onSaveNow={() => recordSnapshot({ force: true })}
            savingNow={dbSaving}
          />
        </div>
      )}
    </main>
  );
}
