"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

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

function formatSigned(value, suffix = "") {
  const num = Number(value) || 0;
  const sign = num > 0 ? "+" : "";
  return `${sign}${num.toFixed(2)}${suffix}`;
}

function getTileBackground(pct) {
  const p = Number(pct) || 0;
  if (p >= 2) return "#4ade80";
  if (p >= 1) return "#86efac";
  if (p > 0) return "#dcfce7";
  if (p === 0) return "#f3f4f6";
  if (p > -1) return "#fee2e2";
  if (p > -2) return "#fca5a5";
  return "#f87171";
}

function TilesView({ items, maxAbs }) {
  return (
    <div className="tiles-grid">
      {items.map((item) => {
        const contrib = Number(item.contribution) || 0;
        const pct = Number(item.changepct) || 0;
        const width = Math.min(100, (Math.abs(contrib) / maxAbs) * 100);
        const isPos = contrib >= 0;

        return (
          <div
            key={item.symbol}
            className="stock-tile"
            style={{ background: getTileBackground(pct) }}
          >
            <div className="tile-top">
              <span className="tile-symbol">{item.symbol}</span>
              <span className="tile-ltp">{item.ltp}</span>
            </div>
            <div className="tile-mid">
              <span className="tile-contrib">{formatSigned(contrib, "")}</span>
              <span className={`tile-pct ${pct >= 0 ? "text-pos" : "text-neg"}`}>
                {formatSigned(pct, "%")}
              </span>
            </div>
            <div className="bar-track" style={{ background: "rgba(255,255,255,0.55)" }}>
              <div
                className="bar-fill"
                style={{
                  width: `${width}%`,
                  background: isPos ? "#15803d" : "#b91c1c",
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function BarsView({ items, maxAbs, barDir = "right" }) {
  return (
    <div className="bars-list">
      {items.map((item, idx) => {
        const contrib = Number(item.contribution) || 0;
        const pct = Number(item.changepct) || 0;
        const width = Math.min(100, (Math.abs(contrib) / maxAbs) * 100);
        const isPos = contrib >= 0;
        const dirClass =
          barDir === "left"
            ? "dir-left"
            : barDir === "auto"
            ? isPos
              ? "dir-left"
              : "dir-right"
            : "dir-right";

        return (
          <div key={item.symbol} className="bar-row">
            <div className="bar-row-head">
              <div className="bar-row-left">
                <span className="rank-badge">#{idx + 1}</span>
                <strong>{item.symbol}</strong>
                <span className="tile-ltp">LTP {item.ltp}</span>
              </div>
              <div className="bar-row-right">
                <span className={`pct-chip ${pct >= 0 ? "pos" : "neg"}`}>
                  {formatSigned(pct, "%")}
                </span>
                <span className={isPos ? "text-pos" : "text-neg"}>
                  {formatSigned(contrib, " pts")}
                </span>
              </div>
            </div>
            <div className={`bar-track ${dirClass}`}>
              <div
                className="bar-fill"
                style={{
                  width: `${width}%`,
                  background: isPos ? "#16a34a" : "#dc2626",
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function PillsView({ items }) {
  return (
    <div className="pills-wrap">
      {items.map((item) => {
        const contrib = Number(item.contribution) || 0;
        const pct = Number(item.changepct) || 0;
        const isPos = contrib >= 0;

        return (
          <div key={item.symbol} className={`stock-pill ${isPos ? "pos" : "neg"}`}>
            <span>{item.symbol}</span>
            <span>{formatSigned(contrib, "")}</span>
            <span>({formatSigned(pct, "%")})</span>
            <span className="pill-ltp">{item.ltp}</span>
          </div>
        );
      })}
    </div>
  );
}

function TableView({ items, maxAbs }) {
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>Symbol</th>
            <th>LTP</th>
            <th>% Change</th>
            <th>Contribution</th>
            <th className="col-impact">Impact</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const contrib = Number(item.contribution) || 0;
            const pct = Number(item.changepct) || 0;
            const width = Math.min(100, (Math.abs(contrib) / maxAbs) * 100);
            const isItemPos = contrib >= 0;

            return (
              <tr key={item.symbol}>
                <td>
                  <strong>{item.symbol}</strong>
                </td>
                <td>{item.ltp}</td>
                <td className={pct >= 0 ? "text-pos" : "text-neg"}>
                  <strong>{formatSigned(pct, "%")}</strong>
                </td>
                <td className={isItemPos ? "text-pos" : "text-neg"}>
                  <strong>{formatSigned(contrib, "")}</strong>
                </td>
                <td className="col-impact">
                  <div className="bar-track">
                    <div
                      className="bar-fill"
                      style={{
                        width: `${width}%`,
                        background: isItemPos ? "#16a34a" : "#dc2626",
                      }}
                    />
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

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
      ) : design === "tiles" ? (
        <TilesView items={items} maxAbs={maxAbs} />
      ) : design === "bars" ? (
        <BarsView items={items} maxAbs={maxAbs} barDir={barDir} />
      ) : design === "pills" ? (
        <PillsView items={items} />
      ) : (
        <TableView items={items} maxAbs={maxAbs} />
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
  const [design, setDesign] = useState("bars");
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
