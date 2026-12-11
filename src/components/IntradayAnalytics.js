"use client";

import { useMemo, useState } from "react";
import { computeIntradayAnalytics } from "../utils/optionsAnalytics";
import { formatSigned } from "./StockViews";

function IntradayChart({ points }) {
  const [hoverIdx, setHoverIdx] = useState(null);

  const chart = useMemo(() => {
    if (points.length < 2) return null;
    const W = 820;
    const H = 250;
    const pad = { top: 18, right: 20, bottom: 30, left: 52 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const allVals = points.flatMap((p) => [p.net, p.upper, p.lower, 0]);
    let minY = Math.min(...allVals);
    let maxY = Math.max(...allVals);
    const yPad = Math.max(2, (maxY - minY) * 0.12);
    minY -= yPad;
    maxY += yPad;

    const mapX = (i) =>
      pad.left + (i / Math.max(1, points.length - 1)) * plotW;
    const mapY = (v) =>
      pad.top + ((maxY - v) / Math.max(0.01, maxY - minY)) * plotH;

    const linePath = points
      .map((p, i) => `${i === 0 ? "M" : "L"}${mapX(i).toFixed(1)},${mapY(p.net).toFixed(1)}`)
      .join(" ");

    const maPath = points
      .map((p, i) => `${i === 0 ? "M" : "L"}${mapX(i).toFixed(1)},${mapY(p.ma).toFixed(1)}`)
      .join(" ");

    const upperPts = points.map((p, i) => `${mapX(i).toFixed(1)},${mapY(p.upper).toFixed(1)}`);
    const lowerPts = [...points]
      .reverse()
      .map((p, i) => {
        const origIdx = points.length - 1 - i;
        return `${mapX(origIdx).toFixed(1)},${mapY(p.lower).toFixed(1)}`;
      });
    const bandPolygon = [...upperPts, ...lowerPts].join(" ");

    const zeroY = mapY(0);
    const latest = points[points.length - 1];
    const isPos = latest.net >= 0;

    return {
      W,
      H,
      pad,
      minY,
      maxY,
      zeroY,
      linePath,
      maPath,
      bandPolygon,
      mapX,
      mapY,
      isPos,
    };
  }, [points]);

  if (!chart) return null;

  const activeIdx =
    hoverIdx !== null && hoverIdx >= 0 && hoverIdx < points.length
      ? hoverIdx
      : points.length - 1;
  const activePt = points[activeIdx];
  const ax = chart.mapX(activeIdx);
  const ay = chart.mapY(activePt.net);

  return (
    <div className="intraday-chart-wrap">
      <div className="intraday-chart-legend">
        <span>
          <strong>{activePt.timeLabel} IST</strong> · Net{" "}
          <strong className={activePt.net >= 0 ? "text-pos" : "text-neg"}>
            {formatSigned(activePt.net, " pts")}
          </strong>{" "}
          · Breadth {activePt.posCount}+ / {activePt.negCount}-
        </span>
        <span className="legend-keys">
          <span className="legend-dot net" /> Net Points
          <span className="legend-dot ma" /> Rolling Mean
          <span className="legend-dot band" /> ±1.5σ Vol Band
        </span>
      </div>

      <svg
        className="intraday-svg"
        viewBox={`0 0 ${chart.W} ${chart.H}`}
        role="img"
        aria-label="Intraday NIFTY 50 net contribution and volatility bands"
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

        {/* Volatility band */}
        <polygon points={chart.bandPolygon} fill="rgba(37, 99, 235, 0.10)" />

        {/* Rolling mean */}
        <path
          d={chart.maPath}
          fill="none"
          stroke="#64748b"
          strokeWidth="1.5"
          strokeDasharray="4 3"
        />

        {/* Net points line */}
        <path
          d={chart.linePath}
          fill="none"
          stroke={chart.isPos ? "#16a34a" : "#dc2626"}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />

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
          fill={activePt.net >= 0 ? "#16a34a" : "#dc2626"}
          stroke="#ffffff"
          strokeWidth="2"
        />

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
          {points[0].timeLabel}
        </text>
        <text x={chart.W / 2} y={chart.H - 10} textAnchor="middle" fontSize="10.5" fill="#6b7280">
          {points[Math.floor(points.length / 2)].timeLabel} IST
        </text>
        <text x={chart.W - chart.pad.right} y={chart.H - 10} textAnchor="end" fontSize="10.5" fill="#6b7280">
          {points[points.length - 1].timeLabel}
        </text>

        {/* Interactive hover hit slices */}
        {points.map((pt, i) => {
          const sliceW =
            (chart.W - chart.pad.left - chart.pad.right) / Math.max(1, points.length);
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
  const analytics = useMemo(() => computeIntradayAnalytics(rows), [rows]);

  const activeFlips =
    flipWindow === "open" ? analytics.openFlips : analytics.recentFlips;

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
          </span>
        </div>

        <div className="analytics-head-actions">
          <span className={`regime-badge ${biasClass}`}>
            {analytics.regime} · {analytics.bias}
          </span>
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
                Span {analytics.dayRange.toFixed(2)} pts · Pos {analytics.rangePosPct.toFixed(0)}%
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
            <IntradayChart points={analytics.points} />
          ) : (
            <div className="status-box">
              1 snapshot stored today ({analytics.latest.timeLabel} IST). The intraday chart,
              volatility bands, and momentum signals will unlock once 2+ snapshots are recorded.
            </div>
          )}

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
                  <button
                    type="button"
                    className={`flip-tab ${flipWindow === "recent" ? "active" : ""}`}
                    onClick={() => setFlipWindow("recent")}
                  >
                    Recent ~5m
                  </button>
                  <button
                    type="button"
                    className={`flip-tab ${flipWindow === "open" ? "active" : ""}`}
                    onClick={() => setFlipWindow("open")}
                  >
                    Since Open
                  </button>
                </div>
              </div>
              {analytics.count < 2 ? (
                <div className="subpanel-empty">
                  Need 2+ snapshots to catch Negative ↔ Positive crossovers.
                </div>
              ) : activeFlips.negToPos.length === 0 && activeFlips.posToNeg.length === 0 ? (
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
                          <div key={f.symbol} className="mover-row flip-pos">
                            <div className="mover-left">
                              <strong>{f.symbol}</strong>
                              <span className="tile-ltp">
                                {formatSigned(f.from, "")} → {formatSigned(f.to, "")}
                              </span>
                            </div>
                            <strong className="text-pos">
                              {formatSigned(f.shift, " pts")}
                            </strong>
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
                          <div key={f.symbol} className="mover-row flip-neg">
                            <div className="mover-left">
                              <strong>{f.symbol}</strong>
                              <span className="tile-ltp">
                                {formatSigned(f.from, "")} → {formatSigned(f.to, "")}
                              </span>
                            </div>
                            <strong className="text-neg">
                              {formatSigned(f.shift, " pts")}
                            </strong>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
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
                <strong>5-Min Heavyweight Accelerators</strong>
                <span>Δ Contribution</span>
              </div>
              {analytics.stockMovers.length === 0 ? (
                <div className="subpanel-empty">
                  Waiting for 2+ snapshots to compare stock-level point shifts.
                </div>
              ) : (
                <div className="movers-list">
                  {analytics.stockMovers.map((m) => {
                    const isUp = m.contribDelta >= 0;
                    return (
                      <div key={m.symbol} className="mover-row">
                        <div className="mover-left">
                          <strong>{m.symbol}</strong>
                          <span className="tile-ltp">LTP {m.ltp}</span>
                        </div>
                        <div className="mover-right">
                          <span className={`pct-chip ${m.pctDelta >= 0 ? "pos" : "neg"}`}>
                            {formatSigned(m.pctDelta, "%")}
                          </span>
                          <strong className={isUp ? "text-pos" : "text-neg"}>
                            {formatSigned(m.contribDelta, " pts")}
                          </strong>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
