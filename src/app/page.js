"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BarsView,
  CircleView,
  DonutView,
  PillsView,
  ScatterView,
  TableView,
  TilesView,
  TreemapView,
  WaterfallView,
  formatSigned,
} from "../components/StockViews";

const REFRESH_INTERVALS = [
  { label: "2s", ms: 2000 },
  { label: "5s", ms: 5000 },
  { label: "10s", ms: 10000 },
];

const STOCK_DESIGNS = [
  { key: "circle", label: "Circle" },
  { key: "treemap", label: "Treemap" },
  { key: "donut", label: "Donut" },
  { key: "waterfall", label: "Waterfall" },
  { key: "scatter", label: "Scatter" },
  { key: "bars", label: "Bars" },
  { key: "tiles", label: "Tiles" },
  { key: "pills", label: "Pills" },
  { key: "table", label: "Table" },
];

const VIEW_COMPONENTS = {
  circle: CircleView,
  treemap: TreemapView,
  donut: DonutView,
  waterfall: WaterfallView,
  scatter: ScatterView,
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
        />
      )}
    </div>
  );
}

export default function HomePage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("contribution");
  const [viewMode, setViewMode] = useState("split");
  const [design, setDesign] = useState("circle");
  const [showMobileControls, setShowMobileControls] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [refreshIntervalMs, setRefreshIntervalMs] = useState(2000);
  const [lastUpdated, setLastUpdated] = useState("");
  const isFetchingRef = useRef(false);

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
      setData(json?.data || null);
      setLastUpdated(new Date().toLocaleTimeString());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load NIFTY 50 points");
    } finally {
      isFetchingRef.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPoints();
  }, [fetchPoints]);

  useEffect(() => {
    if (!autoRefresh) return undefined;
    const timer = setInterval(fetchPoints, refreshIntervalMs);
    return () => clearInterval(timer);
  }, [autoRefresh, refreshIntervalMs, fetchPoints]);

  const allList = useMemo(
    () => (Array.isArray(data?.indexContributionList) ? data.indexContributionList : []),
    [data]
  );

  const rawPositive = useMemo(() => {
    if (Array.isArray(data?.positiveIndexContributionList)) {
      return data.positiveIndexContributionList;
    }
    return allList.filter((item) => (Number(item.contribution) || 0) > 0);
  }, [data, allList]);

  const rawNegative = useMemo(() => {
    if (Array.isArray(data?.negativeIndexContributionList)) {
      return data.negativeIndexContributionList;
    }
    return allList.filter((item) => (Number(item.contribution) || 0) < 0);
  }, [data, allList]);

  const summary = useMemo(() => {
    const net = allList.reduce((sum, item) => sum + (Number(item.contribution) || 0), 0);
    const posSum = rawPositive.reduce((sum, item) => sum + (Number(item.contribution) || 0), 0);
    const negSum = rawNegative.reduce((sum, item) => sum + (Number(item.contribution) || 0), 0);
    const totalCount = rawPositive.length + rawNegative.length;
    const posPct = totalCount > 0 ? (rawPositive.length / totalCount) * 100 : 50;
    return { net, posSum, negSum, posPct };
  }, [allList, rawPositive, rawNegative]);

  const maxAbs = useMemo(() => {
    if (allList.length === 0) return 1;
    return Math.max(1, ...allList.map((item) => Math.abs(Number(item.contribution) || 0)));
  }, [allList]);

  const sortAndFilter = useCallback(
    (list, descending = true) => {
      const query = search.trim().toUpperCase();
      const filtered = query
        ? list.filter((item) => (item.symbol || "").toUpperCase().includes(query))
        : [...list];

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
    [search, sortBy]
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

  return (
    <main className="page">
      <header className="header">
        <div>
          <h1 className="title">AlgoAnalysis — NIFTY 50 Points Contribution</h1>
          <p className="subtitle">
            Powered by /api/nifty50points
            {lastUpdated ? ` • Last updated ${lastUpdated}` : ""}
          </p>
        </div>

        <div className="actions">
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
          <button type="button" className="btn primary" onClick={fetchPoints}>
            Refresh
          </button>
        </div>
      </header>

      <section className="summary-grid">
        <div className="stat-card pos">
          <div className="stat-label">Positive Contributors</div>
          <div className="stat-value text-pos">{formatSigned(summary.posSum, " pts")}</div>
          <div className="stat-sub">{rawPositive.length} gainers</div>
        </div>

        <div className={`stat-card net-featured ${summary.net >= 0 ? "is-pos" : "is-neg"}`}>
          <div className="stat-label">Net NIFTY 50 Contribution</div>
          <div className={`stat-value-lg ${summary.net >= 0 ? "text-pos" : "text-neg"}`}>
            {formatSigned(summary.net, " pts")}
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
        </div>

        <div className="stat-card neg">
          <div className="stat-label">Negative Contributors</div>
          <div className="stat-value text-neg">{formatSigned(summary.negSum, " pts")}</div>
          <div className="stat-sub">{rawNegative.length} losers</div>
        </div>
      </section>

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
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
          >
            <option value="contribution">Sort by Contribution</option>
            <option value="pct">Sort by % Change</option>
            <option value="ltp">Sort by LTP</option>
          </select>
        </div>

        <div className="toolbar-group toolbar-designs">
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
            All ({allList.length})
          </button>
        </div>
      </section>

      {loading && <div className="status-box">Loading NIFTY 50 contributions...</div>}
      {!loading && error && <div className="status-box error">{error}</div>}

      {!loading && !error && viewMode === "split" && (
        <section className={design === "bars" ? "split-grid split-bars" : "split-grid"}>
          <ContributionPanel
            title="Positive"
            items={positiveItems}
            variant="pos"
            totalPoints={summary.posSum}
            maxAbs={maxAbs}
            emptyText="No positive contributors match your filter."
            design={design}
            barDir="left"
          />
          <ContributionPanel
            title="Negative"
            items={negativeItems}
            variant="neg"
            totalPoints={summary.negSum}
            maxAbs={maxAbs}
            emptyText="No negative contributors match your filter."
            design={design}
            barDir="right"
          />
        </section>
      )}

      {!loading && !error && viewMode === "all" && (
        <ContributionPanel
          title="All NIFTY 50 Contributors"
          items={combinedItems}
          variant="neutral"
          totalPoints={summary.net}
          maxAbs={maxAbs}
          emptyText="No stocks match your filter."
          design={design}
          barDir="auto"
        />
      )}
    </main>
  );
}
