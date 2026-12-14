"use client";

import { useMemo, useState } from "react";
import { computeIntradayAnalytics } from "../utils/optionsAnalytics";
import { formatSigned } from "./StockViews";

function IntradayChart({ points, chartMode, onChangeMode, lookbackMin, onChangeLookback }) {
  const [hoverIdx, setHoverIdx] = useState(null);

  const visiblePoints = useMemo(() => {
    if (!lookbackMin || points.length <= 2) return points;
    const latestMs = new Date(points[points.length - 1].fetchedAt).getTime();
    const cutoff = latestMs - lookbackMin * 60_000;
    const filtered = points.filter((p) => new Date(p.fetchedAt).getTime() >= cutoff);
    return filtered.length >= 2 ? filtered : points.slice(-2);
  }, [points, lookbackMin]);

  const chart = useMemo(() => {
    if (visiblePoints.length < 2) return null;
    const W = 820;
    const H = 250;
    const pad = { top: 18, right: 20, bottom: 30, left: 52 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const allVals =
      chartMode === "pressure"
        ? visiblePoints.flatMap((p) => [p.pos, Math.abs(p.neg), 0])
        : visiblePoints.flatMap((p) => [p.net, p.upper, p.lower, 0]);
    let minY = Math.min(...allVals);
    let maxY = Math.max(...allVals);
    const yPad = Math.max(2, (maxY - minY) * 0.12);
    if (chartMode !== "pressure") minY -= yPad;
    else minY = 0;
    maxY += yPad;

    const mapX = (i) =>
      pad.left + (i / Math.max(1, visiblePoints.length - 1)) * plotW;
    const mapY = (v) =>
      pad.top + ((maxY - v) / Math.max(0.01, maxY - minY)) * plotH;

    const linePath = visiblePoints
      .map((p, i) => `${i === 0 ? "M" : "L"}${mapX(i).toFixed(1)},${mapY(p.net).toFixed(1)}`)
      .join(" ");

    const posPath = visiblePoints
      .map((p, i) => `${i === 0 ? "M" : "L"}${mapX(i).toFixed(1)},${mapY(p.pos).toFixed(1)}`)
      .join(" ");

    const negAbsPath = visiblePoints
      .map(
        (p, i) =>
          `${i === 0 ? "M" : "L"}${mapX(i).toFixed(1)},${mapY(Math.abs(p.neg)).toFixed(1)}`
      )
      .join(" ");

    const maPath = visiblePoints
      .map((p, i) => `${i === 0 ? "M" : "L"}${mapX(i).toFixed(1)},${mapY(p.ma).toFixed(1)}`)
      .join(" ");

    const upperPts = visiblePoints.map(
      (p, i) => `${mapX(i).toFixed(1)},${mapY(p.upper).toFixed(1)}`
    );
    const lowerPts = [...visiblePoints]
      .reverse()
      .map((p, i) => {
        const origIdx = visiblePoints.length - 1 - i;
        return `${mapX(origIdx).toFixed(1)},${mapY(p.lower).toFixed(1)}`;
      });
    const bandPolygon = [...upperPts, ...lowerPts].join(" ");

    const zeroY = mapY(0);
    const latest = visiblePoints[visiblePoints.length - 1];
    const isPos = latest.net >= 0;

    return {
      W,
      H,
      pad,
      minY,
      maxY,
      zeroY,
      linePath,
      posPath,
      negAbsPath,
      maPath,
      bandPolygon,
      mapX,
      mapY,
      isPos,
    };
  }, [visiblePoints, chartMode]);

  if (!chart) return null;

  const activeIdx =
    hoverIdx !== null && hoverIdx >= 0 && hoverIdx < visiblePoints.length
      ? hoverIdx
      : visiblePoints.length - 1;
  const activePt = visiblePoints[activeIdx];
  const ax = chart.mapX(activeIdx);
  const ay =
    chartMode === "pressure" ? chart.mapY(activePt.pos) : chart.mapY(activePt.net);

  return (
    <div className="intraday-chart-wrap">
      <div className="chart-controls-bar">
        <div className="flip-tabs">
          <button
            type="button"
            className={`flip-tab ${chartMode === "net" ? "active" : ""}`}
            onClick={() => onChangeMode("net")}
          >
            Net + Vol Bands
          </button>
          <button
            type="button"
            className={`flip-tab ${chartMode === "pressure" ? "active" : ""}`}
            onClick={() => onChangeMode("pressure")}
          >
            Bull vs Bear Pressure
          </button>
        </div>

        <div className="flip-tabs">
          {[
            { label: "All", min: 0 },
            { label: "60m", min: 60 },
            { label: "30m", min: 30 },
            { label: "15m", min: 15 },
          ].map((opt) => (
            <button
              key={opt.min}
              type="button"
              className={`flip-tab ${lookbackMin === opt.min ? "active" : ""}`}
              onClick={() => {
                setHoverIdx(null);
                onChangeLookback(opt.min);
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="intraday-chart-legend">
        <span>
          <strong>{activePt.timeLabel} IST</strong> · Net{" "}
          <strong className={activePt.net >= 0 ? "text-pos" : "text-neg"}>
            {formatSigned(activePt.net, " pts")}
          </strong>{" "}
          (<span className="text-pos">+{activePt.pos.toFixed(1)}</span> /{" "}
          <span className="text-neg">{activePt.neg.toFixed(1)}</span>) · Breadth{" "}
          {activePt.posCount}+ / {activePt.negCount}-
        </span>
        {chartMode === "net" ? (
          <span className="legend-keys">
            <span className="legend-dot net" /> Net Points
            <span className="legend-dot ma" /> Rolling Mean
            <span className="legend-dot band" /> ±1.5σ Vol Band
          </span>
        ) : (
          <span className="legend-keys">
            <span className="legend-dot net" /> Bull (+pts)
            <span className="legend-dot bear" /> Bear (|−pts|)
          </span>
        )}
      </div>

      <svg
        className="intraday-svg"
        viewBox={`0 0 ${chart.W} ${chart.H}`}
        role="img"
        aria-label="Intraday NIFTY 50 contribution analytics chart"
      >
        <rect
          x={chart.pad.left}
          y={chart.pad.top}
          width={chart.W - chart.pad.left - chart.pad.right}
          height={chart.H - chart.pad.top - chart.pad.bottom}
          fill="#f8fafc"
          stroke="#e5e7eb"
        />

        {/* Zero line */}
        <line
          x1={chart.pad.left}
          y1={chart.zeroY}
          x2={chart.W - chart.pad.right}
          y2={chart.zeroY}
          stroke="#94a3b8"
          strokeDasharray="4 4"
        />

        {chartMode === "net" ? (
          <>
            <polygon points={chart.bandPolygon} fill="rgba(37, 99, 235, 0.10)" />
            <path
              d={chart.maPath}
              fill="none"
              stroke="#64748b"
              strokeWidth="1.5"
              strokeDasharray="4 3"
            />
            <path
              d={chart.linePath}
              fill="none"
              stroke={chart.isPos ? "#16a34a" : "#dc2626"}
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
          </>
        ) : (
          <>
            <path
              d={chart.posPath}
              fill="none"
              stroke="#16a34a"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <path
              d={chart.negAbsPath}
              fill="none"
              stroke="#dc2626"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
          </>
        )}

        {/* Crosshair & active marker */}
        <line
          x1={ax}
          y1={chart.pad.top}
          x2={ax}
          y2={chart.H - chart.pad.bottom}
          stroke="#cbd5e1"
          strokeWidth="1"
        />
        <circle
          cx={ax}
          cy={ay}
          r="5"
          fill={
            chartMode === "pressure"
              ? "#16a34a"
              : activePt.net >= 0
              ? "#16a34a"
              : "#dc2626"
          }
          stroke="#ffffff"
          strokeWidth="2"
        />
        {chartMode === "pressure" && (
          <circle
            cx={ax}
            cy={chart.mapY(Math.abs(activePt.neg))}
            r="5"
            fill="#dc2626"
            stroke="#ffffff"
            strokeWidth="2"
          />
        )}

        {/* Y-axis labels */}
        <text x={chart.pad.left - 6} y={chart.pad.top + 10} textAnchor="end" fontSize="10.5" fill="#6b7280">
          {formatSigned(chart.maxY, "")}
        </text>
        <text x={chart.pad.left - 6} y={chart.zeroY + 4} textAnchor="end" fontSize="10.5" fontWeight="700" fill="#475569">
          0
        </text>
        <text x={chart.pad.left - 6} y={chart.H - chart.pad.bottom} textAnchor="end" fontSize="10.5" fill="#6b7280">
          {formatSigned(chart.minY, "")}
        </text>

        {/* X-axis start/mid/end labels */}
        <text x={chart.pad.left} y={chart.H - 10} fontSize="10.5" fill="#6b7280">
          {visiblePoints[0].timeLabel}
        </text>
        <text x={chart.W / 2} y={chart.H - 10} textAnchor="middle" fontSize="10.5" fill="#6b7280">
          {visiblePoints[Math.floor(visiblePoints.length / 2)].timeLabel} IST
        </text>
        <text x={chart.W - chart.pad.right} y={chart.H - 10} textAnchor="end" fontSize="10.5" fill="#6b7280">
          {visiblePoints[visiblePoints.length - 1].timeLabel}
        </text>

        {/* Interactive hover hit slices */}
        {visiblePoints.map((pt, i) => {
          const sliceW =
            (chart.W - chart.pad.left - chart.pad.right) / Math.max(1, visiblePoints.length);
          const xPos = chart.mapX(i) - sliceW / 2;
          return (
            <rect
              key={pt.id ?? i}
              x={Math.max(chart.pad.left, xPos)}
              y={chart.pad.top}
              width={sliceW}
              height={chart.H - chart.pad.top - chart.pad.bottom}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(i)}
              onClick={() => setHoverIdx(i)}
            />
          );
        })}
      </svg>
    </div>
  );
}

export default function IntradayAnalytics({
  rows,
  istDate,
  loading,
  error,
  onSaveNow,
  savingNow,
}) {
  const [flipWindow, setFlipWindow] = useState("recent");
  const [chartMode, setChartMode] = useState("net");
  const [lookbackMin, setLookbackMin] = useState(0);
  const [moverWindow, setMoverWindow] = useState("5m");
  const [tileSearch, setTileSearch] = useState("");
  const [tileFilter, setTileFilter] = useState("all");
  const [tileSort, setTileSort] = useState("current");
  const analytics = useMemo(() => computeIntradayAnalytics(rows), [rows]);

  const filteredStockTiles = useMemo(() => {
    const list = Array.isArray(analytics.allStockTiles) ? analytics.allStockTiles : [];
    const q = tileSearch.trim().toUpperCase();
    const filtered = list.filter((s) => {
      if (q && !s.symbol.toUpperCase().includes(q)) return false;
      if (tileFilter === "pos") return s.contribution > 0;
      if (tileFilter === "neg") return s.contribution < 0;
      return true;
    });

    filtered.sort((a, b) => {
      if (tileSort === "1m") return Math.abs(b.delta1m ?? 0) - Math.abs(a.delta1m ?? 0);
      if (tileSort === "5m") return Math.abs(b.delta5m ?? 0) - Math.abs(a.delta5m ?? 0);
      if (tileSort === "15m") return Math.abs(b.delta15m ?? 0) - Math.abs(a.delta15m ?? 0);
      if (tileSort === "1h") return Math.abs(b.delta1h ?? 0) - Math.abs(a.delta1h ?? 0);
      if (tileSort === "open") return Math.abs(b.deltaOpen ?? 0) - Math.abs(a.deltaOpen ?? 0);
      return Math.abs(b.contribution) - Math.abs(a.contribution);
    });
    return filtered;
  }, [analytics.allStockTiles, tileSearch, tileFilter, tileSort]);

  const posStockTiles = useMemo(
    () => filteredStockTiles.filter((s) => s.contribution >= 0),
    [filteredStockTiles]
  );

  const negStockTiles = useMemo(
    () => filteredStockTiles.filter((s) => s.contribution < 0),
    [filteredStockTiles]
  );

  const renderStockTile = (st) => {
    const isPos = st.contribution >= 0;
    const pctPos = st.changepct >= 0;
    const tfItems = [
      { label: "1m", val: st.delta1m },
      { label: "5m", val: st.delta5m },
      { label: "15m", val: st.delta15m },
      { label: "1h", val: st.delta1h },
      { label: "O", val: st.deltaOpen },
    ];

    return (
      <div
        key={st.symbol}
        className={`analytics-stock-tile ${isPos ? "pos" : "neg"}`}
      >
        <div className="atile-top">
          <strong className="atile-symbol">{st.symbol}</strong>
          <span className="tile-ltp">{st.ltp}</span>
        </div>

        <div className="atile-mid">
          <strong className={`atile-pts ${isPos ? "text-pos" : "text-neg"}`}>
            {formatSigned(st.contribution, " pts")}
          </strong>
          <span className={`pct-chip ${pctPos ? "pos" : "neg"}`}>
            {formatSigned(st.changepct, "%")}
          </span>
        </div>

        <div className="atile-tf-grid">
          {tfItems.map((tf) => (
            <div key={tf.label} className="atile-tf-cell">
              <span className="atile-tf-lbl">{tf.label}</span>
              <strong
                className={
                  tf.val === null
                    ? "atile-tf-none"
                    : tf.val > 0.005
                    ? "text-pos"
                    : tf.val < -0.005
                    ? "text-neg"
                    : "atile-tf-flat"
                }
              >
                {tf.val === null ? "—" : formatSigned(tf.val, "")}
              </strong>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const activeFlips =
    flipWindow === "open"
      ? analytics.openFlips
      : flipWindow === "15m"
      ? analytics.window15mFlips
      : analytics.recentFlips;

  const handleExportCsv = () => {
    if (!analytics.points.length) return;
    const header = [
      "ist_time",
      "fetched_at_utc",
      "net_value",
      "positive_value",
      "negative_value",
      "positive_stocks_count",
      "negative_stocks_count",
    ];
    const lines = analytics.points.map((p) =>
      [
        p.timeLabel,
        p.fetchedAt,
        p.net.toFixed(4),
        p.pos.toFixed(4),
        p.neg.toFixed(4),
        p.posCount,
        p.negCount,
      ].join(",")
    );
    const blob = new Blob([[header.join(","), ...lines].join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `algoanalysis-${istDate || "intraday"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const biasClass =
    analytics.bias?.includes("Bullish") || analytics.bias?.includes("Uptrend")
      ? "pos"
      : analytics.bias?.includes("Bearish") || analytics.bias?.includes("Downtrend")
      ? "neg"
      : "neutral";

  return (
    <section className="analytics-section panel">
      <div className="panel-head neutral analytics-head">
        <div className="analytics-title-group">
          <span>Intraday Options &amp; Volatility Analytics</span>
          <span className="analytics-meta-chip">
            {istDate || "Today (IST)"} · {analytics.count} samples
            {analytics.latest ? ` · ${analytics.latest.posCount}+ / ${analytics.latest.negCount}- stocks` : ""}
          </span>
        </div>

        <div className="analytics-head-actions">
          <span className={`regime-badge ${biasClass}`}>
            {analytics.regime} · {analytics.bias}
          </span>
          {analytics.count > 0 && (
            <button type="button" className="btn btn-sm" onClick={handleExportCsv}>
              Export CSV
            </button>
          )}
          <button
            type="button"
            className="btn btn-sm"
            onClick={onSaveNow}
            disabled={savingNow}
          >
            {savingNow ? "Saving..." : "Save Snapshot Now"}
          </button>
        </div>
      </div>

      {loading && analytics.count === 0 && (
        <div className="status-box">Loading today&apos;s Supabase intraday snapshots...</div>
      )}

      {!loading && error && <div className="status-box error">{error}</div>}

      {!loading && !error && analytics.count === 0 && (
        <div className="status-box">
          No snapshots recorded for today ({istDate}) yet. Turn on <strong>DB 1m</strong> or click{" "}
          <strong>Save Snapshot Now</strong> to start building intraday volatility &amp; momentum
          analytics.
        </div>
      )}

      {analytics.count > 0 && (
        <div className="analytics-body">
          <div className="analytics-kpi-grid">
            <div className="kpi-card">
              <div className="kpi-label">Session Range (High / Low)</div>
              <div className="kpi-value">
                {formatSigned(analytics.dayHigh, "")} / {formatSigned(analytics.dayLow, "")}
              </div>
              <div className="kpi-sub">
                HOD @{analytics.dayHighTime} · LOD @{analytics.dayLowTime} · Bull/Bear{" "}
                {analytics.bullBearRatio.toFixed(2)}×
              </div>
              <div className="range-bar">
                <div
                  className="range-marker"
                  style={{ left: `${Math.min(100, Math.max(0, analytics.rangePosPct))}%` }}
                />
              </div>
            </div>

            <div className="kpi-card">
              <div className="kpi-label">Realized Vol (1m σ / Expansion)</div>
              <div className="kpi-value">
                {analytics.tickVol.toFixed(2)} pts{" "}
                <span
                  className={`kpi-tag ${
                    analytics.volExpansionRatio >= 1.3
                      ? "warn"
                      : analytics.volExpansionRatio <= 0.7
                      ? "cool"
                      : "neutral"
                  }`}
                >
                  {analytics.volExpansionRatio.toFixed(2)}×
                </span>
              </div>
              <div className="kpi-sub">
                Recent 5m σ: {analytics.recentVol.toFixed(2)} · Session proj ±
                {analytics.sessionVolProj.toFixed(1)} pts
              </div>
            </div>

            <div className="kpi-card">
              <div className="kpi-label">Efficiency &amp; Mean Z-Score</div>
              <div className="kpi-value">
                ER {analytics.efficiencyRatio.toFixed(2)}{" "}
                <span className="kpi-tag neutral">
                  Z {formatSigned(analytics.zScore, "σ")}
                </span>
              </div>
              <div className="kpi-sub">
                {analytics.efficiencyRatio >= 0.5
                  ? "Trending flow"
                  : analytics.efficiencyRatio <= 0.25
                  ? "Choppy / mean-reverting"
                  : "Balanced rotation"}{" "}
                · Mean {formatSigned(analytics.meanNet, "")}
              </div>
            </div>

            <div className="kpi-card">
              <div className="kpi-label">Impulse Velocity (1m / 5m / 15m)</div>
              <div className="kpi-value impulse-row">
                <span className={analytics.delta1m >= 0 ? "text-pos" : "text-neg"}>
                  {formatSigned(analytics.delta1m, "")}
                </span>
                <span className="sep">/</span>
                <span className={analytics.delta5m >= 0 ? "text-pos" : "text-neg"}>
                  {formatSigned(analytics.delta5m, "")}
                </span>
                <span className="sep">/</span>
                <span className={analytics.delta15m >= 0 ? "text-pos" : "text-neg"}>
                  {formatSigned(analytics.delta15m, "")}
                </span>
              </div>
              <div className="kpi-sub">
                Breadth 5m shift:{" "}
                <strong className={analytics.breadthDelta5m >= 0 ? "text-pos" : "text-neg"}>
                  {analytics.breadthDelta5m > 0 ? "+" : ""}
                  {analytics.breadthDelta5m} stocks
                </strong>{" "}
                · Accel {formatSigned(analytics.acceleration, "")}
              </div>
            </div>
          </div>

          <div className={`setup-card ${analytics.tradePlan.tone}`}>
            <div className="setup-head">
              <div>
                <span className="setup-action">{analytics.tradePlan.action}</span>
                <span className="setup-grade">{analytics.tradePlan.grade}</span>
              </div>
              <span className="setup-score">
                Confluence {analytics.tradePlan.score}/100
              </span>
            </div>

            <div className="setup-zones-grid">
              <div className="setup-zone">
                <span className="setup-zone-label">Entry Zone</span>
                <strong>{analytics.tradePlan.entryZone}</strong>
              </div>
              <div className="setup-zone">
                <span className="setup-zone-label">Exit / Stop</span>
                <strong>{analytics.tradePlan.stopLevel}</strong>
              </div>
              <div className="setup-zone">
                <span className="setup-zone-label">Target / Book</span>
                <strong>{analytics.tradePlan.targetZone}</strong>
              </div>
            </div>

            <div className="setup-reason">{analytics.tradePlan.reason}</div>

            <div className="levels-strip">
              <span>LOD: {formatSigned(analytics.levels.lod, "")}</span>
              <span>-1.5σ: {formatSigned(analytics.levels.lowerBand, "")}</span>
              <span>Mean: {formatSigned(analytics.levels.mean, "")}</span>
              <strong>Now: {formatSigned(analytics.levels.current, "")}</strong>
              <span>+1.5σ: {formatSigned(analytics.levels.upperBand, "")}</span>
              <span>HOD: {formatSigned(analytics.levels.hod, "")}</span>
            </div>
          </div>

          <div className="playbook-banner">
            <strong>Options Playbook:</strong> {analytics.strategyHint}
          </div>

          {analytics.count >= 2 ? (
            <IntradayChart
              points={analytics.points}
              chartMode={chartMode}
              onChangeMode={setChartMode}
              lookbackMin={lookbackMin}
              onChangeLookback={setLookbackMin}
            />
          ) : (
            <div className="status-box">
              1 snapshot stored today ({analytics.latest.timeLabel} IST). The intraday chart,
              volatility bands, and momentum signals will unlock once 2+ snapshots are recorded.
            </div>
          )}

          <div className="analytics-bottom-grid">
            <div className="subpanel">
              <div className="subpanel-head">
                <strong>15-Min Opening Range Breakout (ORB)</strong>
                <span className={`orb-chip ${analytics.orb.tone}`}>
                  {analytics.orb.status}
                </span>
              </div>
              <div className="orb-body">
                <div className="orb-levels">
                  <span>
                    ORB High: <strong>{formatSigned(analytics.orb.high, "")}</strong>
                  </span>
                  <span>
                    ORB Low: <strong>{formatSigned(analytics.orb.low, "")}</strong>
                  </span>
                  <span>
                    Span: <strong>{analytics.orb.span.toFixed(2)} pts</strong>
                  </span>
                </div>
                <div className="kpi-sub">
                  Based on first {analytics.orb.samples} sample(s) from {analytics.open.timeLabel} IST.
                </div>
              </div>
            </div>

            <div className="subpanel">
              <div className="subpanel-head">
                <strong>Intraday Session Phase Breakdown</strong>
                <span>IST Windows</span>
              </div>
              <div className="phases-list">
                {analytics.sessionPhases.map((ph) => (
                  <div key={ph.key} className="phase-row">
                    <span className="phase-label">{ph.label}</span>
                    {ph.count === 0 ? (
                      <span className="flip-none">No samples</span>
                    ) : (
                      <span className="phase-metrics">
                        <strong className={ph.netDelta >= 0 ? "text-pos" : "text-neg"}>
                          {formatSigned(ph.netDelta, " pts")}
                        </strong>
                        <span>
                          σ {ph.vol.toFixed(2)} · {ph.count} pts
                        </span>
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="subpanel">
            <div className="subpanel-head">
              <strong>Index Positive &amp; Negative Contribution Catcher (1m · 5m · 15m · 30m · 1h · O)</strong>
              <div className="analytics-head-actions">
                <span className="analytics-meta-chip">
                  Now: <strong className="text-pos">{analytics.latest.posCount}+</strong> /{" "}
                  <strong className="text-neg">{analytics.latest.negCount}-</strong>
                </span>
                <span className={`orb-chip ${analytics.timeframeCatcher.tone}`}>
                  {analytics.timeframeCatcher.verdict}
                </span>
              </div>
            </div>
            <div className="tf-grid">
              {analytics.timeframeCatcher.windows.map((w) => {
                const isNetPos = w.netDelta >= 0;
                const isPosUp = w.posDelta >= 0;
                const isNegDrag = w.negDelta < 0;
                return (
                  <div
                    key={w.key}
                    className={`tf-card ${
                      !w.available ? "neutral" : isNetPos ? "pos" : "neg"
                    }`}
                  >
                    <div className="tf-head">
                      <strong>{w.label}</strong>
                      <span className="tf-since">
                        {!w.available
                          ? "Need 2+"
                          : w.isPartial
                          ? `~${w.actualMin}m`
                          : `@${w.sinceTime}`}
                      </span>
                    </div>

                    <div
                      className={`tf-net ${
                        !w.available ? "" : isNetPos ? "text-pos" : "text-neg"
                      }`}
                    >
                      {w.available ? formatSigned(w.netDelta, " pts") : "—"}
                    </div>

                    <div className="tf-rows">
                      <div className="tf-row">
                        <span>+Contrib Δ</span>
                        <strong className={isPosUp ? "text-pos" : "text-neg"}>
                          {w.available ? formatSigned(w.posDelta, "") : "—"}
                        </strong>
                      </div>
                      <div className="tf-row">
                        <span>−Contrib Δ</span>
                        <strong className={isNegDrag ? "text-neg" : "text-pos"}>
                          {w.available ? formatSigned(w.negDelta, "") : "—"}
                        </strong>
                      </div>
                      <div className="tf-row">
                        <span>+Stocks</span>
                        <strong>
                          {w.available ? (
                            <>
                              {w.prevPosCount}→{w.nowPosCount}{" "}
                              <span className={w.posCountDelta >= 0 ? "text-pos" : "text-neg"}>
                                ({w.posCountDelta > 0 ? "+" : ""}
                                {w.posCountDelta})
                              </span>
                            </>
                          ) : (
                            "—"
                          )}
                        </strong>
                      </div>
                      <div className="tf-row">
                        <span>−Stocks</span>
                        <strong>
                          {w.available ? (
                            <>
                              {w.prevNegCount}→{w.nowNegCount}{" "}
                              <span className={w.negCountDelta <= 0 ? "text-pos" : "text-neg"}>
                                ({w.negCountDelta > 0 ? "+" : ""}
                                {w.negCountDelta})
                              </span>
                            </>
                          ) : (
                            "—"
                          )}
                        </strong>
                      </div>
                    </div>

                    <div className="tf-driver">{w.driver}</div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className={`stay-card ${analytics.stayPredictor.tone}`}>
            <div className="setup-head">
              <div>
                <span className="setup-action">Move Sustainability: {analytics.stayPredictor.verdict}</span>
              </div>
              <span className="setup-score">
                Stay Score {analytics.stayPredictor.score}/100
              </span>
            </div>
            <div className="stay-metrics">
              <span>
                Top-3 Share:{" "}
                <strong>{analytics.stayPredictor.top3ConcentrationPct.toFixed(0)}%</strong>
              </span>
              <span>
                Giveback:{" "}
                <strong>{analytics.stayPredictor.givebackPct.toFixed(0)}%</strong>
              </span>
              <span>
                Heavyweights Aligned:{" "}
                <strong>
                  {analytics.stayPredictor.alignedHeavyweights}/
                  {analytics.stayPredictor.topHeavyweightsCount}
                </strong>
              </span>
              <span>
                Net 5m Flips:{" "}
                <strong className={analytics.netFlipFlow >= 0 ? "text-pos" : "text-neg"}>
                  {analytics.netFlipFlow > 0 ? "+" : ""}
                  {analytics.netFlipFlow}
                </strong>
              </span>
            </div>
            {analytics.stayPredictor.reasons.length > 0 && (
              <div className="setup-reason">{analytics.stayPredictor.reasons.join(" ")}</div>
            )}
          </div>

          <div className="analytics-bottom-grid">
            <div className="subpanel">
              <div className="subpanel-head">
                <strong>Sign-Flip Catcher (− ↔ +)</strong>
                <div className="flip-tabs">
                  {[
                    { key: "recent", label: "~5m" },
                    { key: "15m", label: "~15m" },
                    { key: "open", label: "Open" },
                    { key: "radar", label: "Near 0" },
                  ].map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      className={`flip-tab ${flipWindow === tab.key ? "active" : ""}`}
                      onClick={() => setFlipWindow(tab.key)}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {analytics.count < 2 ? (
                <div className="subpanel-empty">
                  Need 2+ snapshots to catch Negative ↔ Positive crossovers.
                </div>
              ) : flipWindow === "radar" ? (
                analytics.nearZeroRadar.approachingPos.length === 0 &&
                analytics.nearZeroRadar.approachingNeg.length === 0 ? (
                  <div className="subpanel-empty">
                    No stocks currently within ±2.5 pts trending toward zero.
                  </div>
                ) : (
                  <div className="flips-grid">
                    <div>
                      <div className="flip-col-title text-pos">
                        Approaching +0 ({analytics.nearZeroRadar.approachingPos.length})
                      </div>
                      <div className="movers-list">
                        {analytics.nearZeroRadar.approachingPos.length === 0 ? (
                          <div className="flip-none">None</div>
                        ) : (
                          analytics.nearZeroRadar.approachingPos.map((r) => (
                            <div key={r.symbol} className="flip-card pos">
                              <div className="flip-card-top">
                                <span className="flip-card-sym">
                                  <strong>{r.symbol}</strong>
                                  <span className="flip-sector">{r.sector}</span>
                                </span>
                                <strong className="text-pos">
                                  {formatSigned(r.windowDelta, " Δ")}
                                </strong>
                              </div>
                              <div className="flip-card-sub">
                                <span>
                                  Now {formatSigned(r.contribution, "")} ({r.distanceToZero.toFixed(2)} to +0)
                                </span>
                                <span className="streak-badge pos">
                                  {r.streak > 0 ? `${r.streak}↑` : "Rising"}
                                </span>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    <div>
                      <div className="flip-col-title text-neg">
                        Approaching −0 ({analytics.nearZeroRadar.approachingNeg.length})
                      </div>
                      <div className="movers-list">
                        {analytics.nearZeroRadar.approachingNeg.length === 0 ? (
                          <div className="flip-none">None</div>
                        ) : (
                          analytics.nearZeroRadar.approachingNeg.map((r) => (
                            <div key={r.symbol} className="flip-card neg">
                              <div className="flip-card-top">
                                <span className="flip-card-sym">
                                  <strong>{r.symbol}</strong>
                                  <span className="flip-sector">{r.sector}</span>
                                </span>
                                <strong className="text-neg">
                                  {formatSigned(r.windowDelta, " Δ")}
                                </strong>
                              </div>
                              <div className="flip-card-sub">
                                <span>
                                  Now {formatSigned(r.contribution, "")} ({r.distanceToZero.toFixed(2)} to −0)
                                </span>
                                <span className="streak-badge neg">
                                  {r.streak < 0 ? `${Math.abs(r.streak)}↓` : "Sliding"}
                                </span>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                )
              ) : (
                <>
                  <div className="flip-flow-bar">
                    <span className="text-pos">
                      ↑ {activeFlips.negToPos.length} ({formatSigned(activeFlips.posShiftPts, " pts")})
                    </span>
                    <strong className={activeFlips.netShiftPts >= 0 ? "text-pos" : "text-neg"}>
                      Net Flip: {formatSigned(activeFlips.netShiftPts, " pts")}
                    </strong>
                    <span className="text-neg">
                      ↓ {activeFlips.posToNeg.length} ({formatSigned(activeFlips.negShiftPts, " pts")})
                    </span>
                  </div>

                  {activeFlips.negToPos.length === 0 && activeFlips.posToNeg.length === 0 ? (
                    <div className="subpanel-empty">
                      No Negative ↔ Positive stock crossovers in this window.
                    </div>
                  ) : (
                    <div className="flips-grid">
                      <div>
                        <div className="flip-col-title text-pos">
                          Neg → Pos ({activeFlips.negToPos.length})
                        </div>
                        <div className="movers-list">
                          {activeFlips.negToPos.length === 0 ? (
                            <div className="flip-none">None</div>
                          ) : (
                            activeFlips.negToPos.map((f) => (
                              <div key={f.symbol} className="flip-card pos">
                                <div className="flip-card-top">
                                  <span className="flip-card-sym">
                                    <strong>{f.symbol}</strong>
                                    <span className="flip-sector">{f.sector}</span>
                                    <span
                                      className={`fresh-badge ${
                                        f.freshness === "JUST FLIPPED"
                                          ? "hot"
                                          : f.freshness === "WHIPSAW"
                                          ? "warn"
                                          : "clean"
                                      }`}
                                    >
                                      {f.freshness === "WHIPSAW"
                                        ? `WHIPSAW ${f.flipCount}×`
                                        : f.freshness}
                                    </span>
                                  </span>
                                  <strong className="text-pos">
                                    {formatSigned(f.shift, " pts")}
                                  </strong>
                                </div>
                                <div className="flip-card-sub">
                                  <span>
                                    {formatSigned(f.from, "")} → {formatSigned(f.to, "")} · @
                                    {f.flippedAt}
                                    {f.heldMinutes > 0 ? ` (${f.heldMinutes}m)` : ""}
                                  </span>
                                  <span>
                                    Follow {formatSigned(f.postFlipFollow, "")} · LTP {f.ltp}
                                  </span>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      <div>
                        <div className="flip-col-title text-neg">
                          Pos → Neg ({activeFlips.posToNeg.length})
                        </div>
                        <div className="movers-list">
                          {activeFlips.posToNeg.length === 0 ? (
                            <div className="flip-none">None</div>
                          ) : (
                            activeFlips.posToNeg.map((f) => (
                              <div key={f.symbol} className="flip-card neg">
                                <div className="flip-card-top">
                                  <span className="flip-card-sym">
                                    <strong>{f.symbol}</strong>
                                    <span className="flip-sector">{f.sector}</span>
                                    <span
                                      className={`fresh-badge ${
                                        f.freshness === "JUST FLIPPED"
                                          ? "hot"
                                          : f.freshness === "WHIPSAW"
                                          ? "warn"
                                          : "clean"
                                      }`}
                                    >
                                      {f.freshness === "WHIPSAW"
                                        ? `WHIPSAW ${f.flipCount}×`
                                        : f.freshness}
                                    </span>
                                  </span>
                                  <strong className="text-neg">
                                    {formatSigned(f.shift, " pts")}
                                  </strong>
                                </div>
                                <div className="flip-card-sub">
                                  <span>
                                    {formatSigned(f.from, "")} → {formatSigned(f.to, "")} · @
                                    {f.flippedAt}
                                    {f.heldMinutes > 0 ? ` (${f.heldMinutes}m)` : ""}
                                  </span>
                                  <span>
                                    Follow {formatSigned(f.postFlipFollow, "")} · LTP {f.ltp}
                                  </span>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="subpanel">
              <div className="subpanel-head">
                <strong>Sustained Big Movers (Streaks)</strong>
                <span>Recent Window Δ</span>
              </div>
              {analytics.count < 2 ||
              (analytics.sustainedMovers.bullish.length === 0 &&
                analytics.sustainedMovers.bearish.length === 0) ? (
                <div className="subpanel-empty">
                  Needs 2+ snapshots to rank sustained streaks &amp; consistency.
                </div>
              ) : (
                <div className="flips-grid">
                  <div>
                    <div className="flip-col-title text-pos">Sustained ↑</div>
                    <div className="movers-list">
                      {analytics.sustainedMovers.bullish.map((s) => (
                        <div key={s.symbol} className="mover-row">
                          <div className="mover-left">
                            <strong>{s.symbol}</strong>
                            <span className="streak-badge pos">
                              {s.streak > 0 ? `${s.streak}↑` : `${s.upBars}/${s.totalSteps}`}
                            </span>
                          </div>
                          <strong className="text-pos">
                            {formatSigned(s.windowDelta, "")}
                          </strong>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="flip-col-title text-neg">Sustained ↓</div>
                    <div className="movers-list">
                      {analytics.sustainedMovers.bearish.map((s) => (
                        <div key={s.symbol} className="mover-row">
                          <div className="mover-left">
                            <strong>{s.symbol}</strong>
                            <span className="streak-badge neg">
                              {s.streak < 0 ? `${Math.abs(s.streak)}↓` : `${s.downBars}/${s.totalSteps}`}
                            </span>
                          </div>
                          <strong className="text-neg">
                            {formatSigned(s.windowDelta, "")}
                          </strong>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="subpanel">
            <div className="subpanel-head">
              <strong>NIFTY Sector Cluster Balance</strong>
              <span>Banks vs IT vs Energy</span>
            </div>
            <div className="sector-grid">
              {analytics.sectorClusters.map((sec) => {
                const isPos = sec.netPts >= 0;
                return (
                  <div key={sec.sector} className={`sector-card ${isPos ? "pos" : "neg"}`}>
                    <div className="sector-top">
                      <strong>{sec.sector}</strong>
                      <strong className={isPos ? "text-pos" : "text-neg"}>
                        {formatSigned(sec.netPts, " pts")}
                      </strong>
                    </div>
                    <div className="sector-sub">
                      <span>
                        {sec.posCount}+ / {sec.negCount}- · Top: {sec.topSymbol}
                      </span>
                      <span className={sec.delta5m >= 0 ? "text-pos" : "text-neg"}>
                        5m {formatSigned(sec.delta5m, "")}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="analytics-bottom-grid">
            <div className="subpanel">
              <div className="subpanel-head">
                <strong>Moment Catches (Live Signals)</strong>
                <span>{analytics.signals.length} active</span>
              </div>
              {analytics.signals.length === 0 ? (
                <div className="subpanel-empty">
                  {analytics.count < 3
                    ? "Signals activate after 3+ intraday snapshots."
                    : "No breakout, spike, squeeze, or divergence trigger at this minute."}
                </div>
              ) : (
                <div className="signals-list">
                  {analytics.signals.map((sig) => (
                    <div key={sig.id} className={`signal-item ${sig.severity}`}>
                      <div className="signal-title">{sig.title}</div>
                      <div className="signal-detail">{sig.detail}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="subpanel">
              <div className="subpanel-head">
                <strong>Heavyweight Accelerators</strong>
                <div className="flip-tabs">
                  {[
                    { key: "1m", label: "Last ~1m" },
                    { key: "5m", label: "Last ~5m" },
                    { key: "open", label: "Since Open" },
                  ].map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      className={`flip-tab ${moverWindow === tab.key ? "active" : ""}`}
                      onClick={() => setMoverWindow(tab.key)}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
              {(() => {
                const activeMovers =
                  moverWindow === "1m"
                    ? analytics.stockMovers1m || []
                    : moverWindow === "open"
                    ? analytics.openMovers || []
                    : analytics.stockMovers || [];
                if (activeMovers.length === 0) {
                  return (
                    <div className="subpanel-empty">
                      Waiting for 2+ snapshots to compare stock-level point shifts.
                    </div>
                  );
                }
                return (
                  <div className="movers-list">
                    {activeMovers.map((m) => {
                      const delta = moverWindow === "open" ? m.sessionDelta : m.contribDelta;
                      const isUp = delta >= 0;
                      return (
                        <div key={m.symbol} className="mover-row">
                          <div className="mover-left">
                            <strong>{m.symbol}</strong>
                            <span className="tile-ltp">
                              {moverWindow === "open"
                                ? `${formatSigned(m.openContrib, "")} → ${formatSigned(
                                    m.nowContrib,
                                    ""
                                  )}`
                                : `LTP ${m.ltp}`}
                            </span>
                          </div>
                          <div className="mover-right">
                            {moverWindow !== "open" && (
                              <span className={`pct-chip ${m.pctDelta >= 0 ? "pos" : "neg"}`}>
                                {formatSigned(m.pctDelta, "%")}
                              </span>
                            )}
                            <strong className={isUp ? "text-pos" : "text-neg"}>
                              {formatSigned(delta, " pts")}
                            </strong>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          </div>

          <div className="subpanel">
            <div className="subpanel-head analytics-tiles-head">
              <div className="analytics-title-group">
                <strong>
                  All Stocks Timeframe Tiles ({filteredStockTiles.length}/
                  {analytics.allStockTiles?.length || 0})
                </strong>
                {analytics.count >= 2 && analytics.tileSpans && (
                  <span className="analytics-meta-chip">
                    Spans: {analytics.tileSpans.m1}m · {analytics.tileSpans.m5}m ·{" "}
                    {analytics.tileSpans.m15}m · {analytics.tileSpans.m60}m · O(
                    {analytics.tileSpans.open}m)
                  </span>
                )}
              </div>

              <div className="analytics-tiles-controls">
                <input
                  type="text"
                  className="input input-sm"
                  placeholder="Search symbol..."
                  value={tileSearch}
                  onChange={(e) => setTileSearch(e.target.value)}
                />
                <select
                  className="select select-sm"
                  value={tileSort}
                  onChange={(e) => setTileSort(e.target.value)}
                >
                  <option value="current">Sort: Current Pts</option>
                  <option value="1m">Sort: 1m Δ</option>
                  <option value="5m">Sort: 5m Δ</option>
                  <option value="15m">Sort: 15m Δ</option>
                  <option value="1h">Sort: 1h Δ</option>
                  <option value="open">Sort: Open (O) Δ</option>
                </select>
                <div className="flip-tabs">
                  {[
                    { key: "all", label: "All" },
                    { key: "split", label: "Side-by-Side" },
                    { key: "pos", label: "+" },
                    { key: "neg", label: "−" },
                  ].map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      className={`flip-tab ${tileFilter === f.key ? "active" : ""}`}
                      onClick={() => setTileFilter(f.key)}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {filteredStockTiles.length === 0 ? (
              <div className="subpanel-empty">No stocks match your filter.</div>
            ) : tileFilter === "split" ? (
              <div className="analytics-tiles-split">
                <div className="atile-split-col">
                  <div className="atile-split-head pos">
                    <span>Positive ({posStockTiles.length})</span>
                    <strong>
                      {formatSigned(
                        posStockTiles.reduce((s, x) => s + x.contribution, 0),
                        " pts"
                      )}
                    </strong>
                  </div>
                  <div className="analytics-tiles-grid split-col-grid">
                    {posStockTiles.length === 0 ? (
                      <div className="subpanel-empty">No positive stocks.</div>
                    ) : (
                      posStockTiles.map(renderStockTile)
                    )}
                  </div>
                </div>

                <div className="atile-split-col">
                  <div className="atile-split-head neg">
                    <span>Negative ({negStockTiles.length})</span>
                    <strong>
                      {formatSigned(
                        negStockTiles.reduce((s, x) => s + x.contribution, 0),
                        " pts"
                      )}
                    </strong>
                  </div>
                  <div className="analytics-tiles-grid split-col-grid">
                    {negStockTiles.length === 0 ? (
                      <div className="subpanel-empty">No negative stocks.</div>
                    ) : (
                      negStockTiles.map(renderStockTile)
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="analytics-tiles-grid">
                {filteredStockTiles.map(renderStockTile)}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
