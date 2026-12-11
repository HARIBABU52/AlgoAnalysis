"use client";

import { useMemo, useState } from "react";

export function formatSigned(value, suffix = "") {
  const num = Number(value) || 0;
  const sign = num > 0 ? "+" : "";
  return `${sign}${num.toFixed(2)}${suffix}`;
}

export function getHeatmapPalette(pct, contrib = 0) {
  const p = Number(pct) || 0;
  const c = Number(contrib) || 0;
  if (p >= 2.5) return { bg: "#15803d", border: "#166534", text: "#ffffff", sub: "#dcfce7" };
  if (p >= 1.25) return { bg: "#22c55e", border: "#16a34a", text: "#052e16", sub: "#064e3b" };
  if (p > 0) return { bg: "#bbf7d0", border: "#4ade80", text: "#14532d", sub: "#166534" };
  if (p === 0) {
    if (c > 0) return { bg: "#dcfce7", border: "#86efac", text: "#14532d", sub: "#166534" };
    if (c < 0) return { bg: "#fee2e2", border: "#fca5a5", text: "#7f1d1d", sub: "#991b1b" };
    return { bg: "#f3f4f6", border: "#d1d5db", text: "#1f2937", sub: "#4b5563" };
  }
  if (p > -1.25) return { bg: "#fecaca", border: "#f87171", text: "#7f1d1d", sub: "#991b1b" };
  if (p > -2.5) return { bg: "#ef4444", border: "#dc2626", text: "#ffffff", sub: "#fee2e2" };
  return { bg: "#b91c1c", border: "#991b1b", text: "#ffffff", sub: "#fee2e2" };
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

function StockInspectorBar({ item, totalAbs }) {
  if (!item) return null;
  const contrib = Number(item.contribution) || 0;
  const pct = Number(item.changepct) || 0;
  const isPos = contrib >= 0;
  const share = totalAbs > 0 ? (Math.abs(contrib) / totalAbs) * 100 : 0;

  return (
    <div className={`inspector-bar ${isPos ? "pos" : "neg"}`}>
      <div className="inspector-left">
        <span className="inspector-symbol">{item.symbol}</span>
        <span className="inspector-ltp">LTP {item.ltp}</span>
      </div>
      <div className="inspector-metrics">
        <span className={`pct-chip ${pct >= 0 ? "pos" : "neg"}`}>{formatSigned(pct, "%")}</span>
        <strong className={isPos ? "text-pos" : "text-neg"}>
          {formatSigned(contrib, " pts")}
        </strong>
        <span className="inspector-share">{share.toFixed(1)}% impact share</span>
      </div>
    </div>
  );
}

/**
 * Proportional bubble circles with radial impact ring and interactive selection.
 */
export function CircleView({ items, maxAbs }) {
  const [activeSymbol, setActiveSymbol] = useState(null);

  const totalAbs = useMemo(
    () => items.reduce((sum, item) => sum + Math.abs(Number(item.contribution) || 0), 0),
    [items]
  );

  const activeItem = useMemo(() => {
    if (!items.length) return null;
    return items.find((it) => it.symbol === activeSymbol) || items[0];
  }, [items, activeSymbol]);

  return (
    <div className="circle-stage-wrap">
      <StockInspectorBar item={activeItem} totalAbs={totalAbs} />
      <div className="circle-stage">
        {items.map((item) => {
          const contrib = Number(item.contribution) || 0;
          const pct = Number(item.changepct) || 0;
          const ratio = Math.min(1, Math.abs(contrib) / Math.max(0.01, maxAbs));
          // Scale area proportionally via sqrt(ratio) so larger contributors stand out naturally
          const size = Math.round(74 + Math.sqrt(ratio) * 76);
          const isPos = contrib >= 0;
          const palette = getHeatmapPalette(pct, contrib);
          const isSelected = activeItem?.symbol === item.symbol;

          const ringRadius = 46;
          const circumference = 2 * Math.PI * ringRadius;
          const dashOffset = circumference * (1 - ratio);

          return (
            <button
              key={item.symbol}
              type="button"
              onMouseEnter={() => setActiveSymbol(item.symbol)}
              onFocus={() => setActiveSymbol(item.symbol)}
              onClick={() => setActiveSymbol(item.symbol)}
              className={`stock-circle ${isPos ? "pos" : "neg"} ${isSelected ? "selected" : ""}`}
              style={{
                width: `${size}px`,
                height: `${size}px`,
                background: `radial-gradient(circle at 30% 28%, rgba(255,255,255,0.28), transparent 62%), ${palette.bg}`,
                borderColor: palette.border,
                color: palette.text,
              }}
              title={`${item.symbol}: ${formatSigned(contrib, " pts")} (${formatSigned(pct, "%")}) • LTP ${item.ltp}`}
            >
              <svg className="circle-ring" viewBox="0 0 100 100" aria-hidden="true">
                <circle
                  cx="50"
                  cy="50"
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeOpacity="0.16"
                  strokeWidth="3.5"
                />
                <circle
                  cx="50"
                  cy="50"
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeOpacity="0.7"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  transform="rotate(-90 50 50)"
                />
              </svg>
              <span className="circle-symbol">{item.symbol}</span>
              <span className="circle-contrib">{formatSigned(contrib, "")}</span>
              <span className="circle-pct" style={{ color: palette.sub }}>
                {formatSigned(pct, "%")}
              </span>
              {size >= 112 && (
                <span className="circle-ltp" style={{ color: palette.sub }}>
                  ₹{item.ltp}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Squarified treemap layout helper returning percentage-based { item, x, y, w, h } rects.
 */
function computeSquarifiedTreemap(items, maxAbs) {
  if (!items.length) return [];

  const minFloor = Math.max(0.05, maxAbs * 0.04);
  const nodes = [...items]
    .map((item) => ({
      item,
      weight: Math.max(minFloor, Math.abs(Number(item.contribution) || 0)),
    }))
    .sort((a, b) => b.weight - a.weight);

  const totalWeight = nodes.reduce((sum, n) => sum + n.weight, 0);
  if (totalWeight <= 0) return [];

  const totalArea = 100 * 100;
  for (const n of nodes) {
    n.area = (n.weight / totalWeight) * totalArea;
  }

  const rects = [];

  function worstAspect(row, shortSide) {
    if (!row.length || shortSide <= 0) return Infinity;
    const sum = row.reduce((s, r) => s + r.area, 0);
    const maxA = Math.max(...row.map((r) => r.area));
    const minA = Math.min(...row.map((r) => r.area));
    const s2 = shortSide * shortSide;
    return Math.max((s2 * maxA) / (sum * sum), (sum * sum) / (s2 * minA));
  }

  function layoutRow(row, box) {
    const sum = row.reduce((s, r) => s + r.area, 0);
    if (box.w >= box.h) {
      const stripW = box.h > 0 ? sum / box.h : 0;
      let y = box.y;
      for (const r of row) {
        const cellH = stripW > 0 ? r.area / stripW : 0;
        rects.push({ item: r.item, x: box.x, y, w: stripW, h: cellH });
        y += cellH;
      }
      return { x: box.x + stripW, y: box.y, w: Math.max(0, box.w - stripW), h: box.h };
    }
    const stripH = box.w > 0 ? sum / box.w : 0;
    let x = box.x;
    for (const r of row) {
      const cellW = stripH > 0 ? r.area / stripH : 0;
      rects.push({ item: r.item, x, y: box.y, w: cellW, h: stripH });
      x += cellW;
    }
    return { x: box.x, y: box.y + stripH, w: box.w, h: Math.max(0, box.h - stripH) };
  }

  let box = { x: 0, y: 0, w: 100, h: 100 };
  let row = [];

  for (const node of nodes) {
    const shortSide = Math.min(box.w, box.h);
    if (row.length === 0 || worstAspect([...row, node], shortSide) <= worstAspect(row, shortSide)) {
      row.push(node);
    } else {
      box = layoutRow(row, box);
      row = [node];
    }
  }
  if (row.length > 0) {
    layoutRow(row, box);
  }

  return rects;
}

/**
 * Finviz-style proportional market heatmap treemap.
 */
export function TreemapView({ items, maxAbs }) {
  const [activeSymbol, setActiveSymbol] = useState(null);

  const totalAbs = useMemo(
    () => items.reduce((sum, item) => sum + Math.abs(Number(item.contribution) || 0), 0),
    [items]
  );

  const rects = useMemo(() => computeSquarifiedTreemap(items, maxAbs), [items, maxAbs]);

  const activeItem = useMemo(() => {
    if (!items.length) return null;
    return items.find((it) => it.symbol === activeSymbol) || items[0];
  }, [items, activeSymbol]);

  return (
    <div className="treemap-wrap">
      <StockInspectorBar item={activeItem} totalAbs={totalAbs} />
      <div className="treemap-canvas">
        {rects.map(({ item, x, y, w, h }) => {
          const contrib = Number(item.contribution) || 0;
          const pct = Number(item.changepct) || 0;
          const palette = getHeatmapPalette(pct, contrib);
          const area = w * h;
          const isLarge = area >= 140 && w >= 12 && h >= 10;
          const isMedium = area >= 55 && w >= 8 && h >= 7;
          const isTiny = w < 6 || h < 5.5;
          const isSelected = activeItem?.symbol === item.symbol;

          return (
            <button
              key={item.symbol}
              type="button"
              onMouseEnter={() => setActiveSymbol(item.symbol)}
              onFocus={() => setActiveSymbol(item.symbol)}
              onClick={() => setActiveSymbol(item.symbol)}
              className={`treemap-cell ${isSelected ? "selected" : ""}`}
              style={{
                left: `${x}%`,
                top: `${y}%`,
                width: `${w}%`,
                height: `${h}%`,
                background: palette.bg,
                color: palette.text,
              }}
              title={`${item.symbol}: ${formatSigned(contrib, " pts")} (${formatSigned(pct, "%")}) • LTP ${item.ltp}`}
            >
              {!isTiny && (
                <>
                  <span className="treemap-symbol">{item.symbol}</span>
                  {isMedium && (
                    <span className="treemap-contrib">{formatSigned(contrib, "")}</span>
                  )}
                  {isLarge && (
                    <span className="treemap-pct" style={{ color: palette.sub }}>
                      {formatSigned(pct, "%")} · ₹{item.ltp}
                    </span>
                  )}
                </>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Donut share ring + ranked share breakdown.
 */
export function DonutView({ items, totalPoints }) {
  const [activeSymbol, setActiveSymbol] = useState(null);

  const { segments, totalAbs } = useMemo(() => {
    const absSum = items.reduce((s, it) => s + Math.abs(Number(it.contribution) || 0), 0);
    if (absSum <= 0) return { segments: [], totalAbs: 0 };

    const sorted = [...items].sort(
      (a, b) => Math.abs(Number(b.contribution) || 0) - Math.abs(Number(a.contribution) || 0)
    );

    const r = 74;
    const c = 2 * Math.PI * r;
    let offset = 0;

    const segs = sorted.map((item) => {
      const contrib = Number(item.contribution) || 0;
      const pct = Number(item.changepct) || 0;
      const share = Math.abs(contrib) / absSum;
      const arcLen = share * c;
      const palette = getHeatmapPalette(pct, contrib);
      const seg = {
        item,
        contrib,
        pct,
        share,
        arcLen,
        offset,
        color: palette.bg,
      };
      offset += arcLen;
      return seg;
    });

    return { segments: segs, totalAbs: absSum };
  }, [items]);

  const activeSeg = useMemo(() => {
    if (!segments.length) return null;
    return segments.find((s) => s.item.symbol === activeSymbol) || segments[0];
  }, [segments, activeSymbol]);

  const r = 74;
  const c = 2 * Math.PI * r;
  const isNetPos = (Number(totalPoints) || 0) >= 0;

  return (
    <div className="donut-layout">
      <div className="donut-chart-box">
        <svg className="donut-svg" viewBox="0 0 200 200">
          <circle cx="100" cy="100" r={r} fill="none" stroke="#e5e7eb" strokeWidth="28" />
          {segments.map((seg) => {
            const isSelected = activeSeg?.item.symbol === seg.item.symbol;
            return (
              <circle
                key={seg.item.symbol}
                cx="100"
                cy="100"
                r={r}
                fill="none"
                stroke={seg.color}
                strokeWidth={isSelected ? 34 : 28}
                strokeDasharray={`${Math.max(0.8, seg.arcLen - 0.8)} ${c}`}
                strokeDashoffset={-seg.offset}
                transform="rotate(-90 100 100)"
                className="donut-arc"
                onMouseEnter={() => setActiveSymbol(seg.item.symbol)}
                onClick={() => setActiveSymbol(seg.item.symbol)}
              />
            );
          })}
        </svg>
        <div className="donut-center">
          <span className="donut-center-label">
            {activeSeg ? activeSeg.item.symbol : "Total"}
          </span>
          <strong
            className={`donut-center-val ${
              activeSeg
                ? activeSeg.contrib >= 0
                  ? "text-pos"
                  : "text-neg"
                : isNetPos
                ? "text-pos"
                : "text-neg"
            }`}
          >
            {activeSeg
              ? formatSigned(activeSeg.contrib, " pts")
              : formatSigned(totalPoints, " pts")}
          </strong>
          <span className="donut-center-sub">
            {activeSeg
              ? `${(activeSeg.share * 100).toFixed(1)}% share · ${formatSigned(activeSeg.pct, "%")}`
              : `${items.length} stocks`}
          </span>
        </div>
      </div>

      <div className="donut-legend">
        {segments.map((seg, idx) => {
          const isSelected = activeSeg?.item.symbol === seg.item.symbol;
          const isPos = seg.contrib >= 0;
          return (
            <button
              key={seg.item.symbol}
              type="button"
              className={`donut-legend-row ${isSelected ? "selected" : ""}`}
              onMouseEnter={() => setActiveSymbol(seg.item.symbol)}
              onClick={() => setActiveSymbol(seg.item.symbol)}
            >
              <span className="donut-legend-left">
                <span className="donut-swatch" style={{ background: seg.color }} />
                <span className="donut-rank">#{idx + 1}</span>
                <strong>{seg.item.symbol}</strong>
              </span>
              <span className="donut-legend-right">
                <span className="donut-share">{(seg.share * 100).toFixed(1)}%</span>
                <strong className={isPos ? "text-pos" : "text-neg"}>
                  {formatSigned(seg.contrib, "")}
                </strong>
              </span>
            </button>
          );
        })}
        <div className="donut-summary-foot">
          <span>Gross Impact: {totalAbs.toFixed(2)} pts</span>
          <strong className={isNetPos ? "text-pos" : "text-neg"}>
            Net: {formatSigned(totalPoints, " pts")}
          </strong>
        </div>
      </div>
    </div>
  );
}

/**
 * Cumulative points waterfall bridge showing step-by-step buildup to panel total.
 */
export function WaterfallView({ items, totalPoints }) {
  const { steps, minCum, span, zeroPct, finalCum } = useMemo(() => {
    let running = 0;
    let minVal = 0;
    let maxVal = 0;

    const list = items.map((item) => {
      const contrib = Number(item.contribution) || 0;
      const prev = running;
      running += contrib;
      minVal = Math.min(minVal, prev, running);
      maxVal = Math.max(maxVal, prev, running);
      return {
        item,
        contrib,
        pct: Number(item.changepct) || 0,
        start: prev,
        end: running,
      };
    });

    const totalSpan = Math.max(0.01, maxVal - minVal);
    const zPct = ((0 - minVal) / totalSpan) * 100;

    return {
      steps: list,
      minCum: minVal,
      span: totalSpan,
      zeroPct: zPct,
      finalCum: running,
    };
  }, [items]);

  const netStartPct = ((Math.min(0, finalCum) - minCum) / span) * 100;
  const netWidthPct = Math.max(0.8, (Math.abs(finalCum) / span) * 100);
  const isNetPos = (Number(totalPoints) || 0) >= 0;

  return (
    <div className="waterfall-wrap">
      <div className="waterfall-head-note">
        <span>Floating bars trace cumulative index points from 0</span>
        <strong>Final: {formatSigned(finalCum, " pts")}</strong>
      </div>

      <div className="waterfall-list">
        {steps.map((step, idx) => {
          const isPos = step.contrib >= 0;
          const leftPct = ((Math.min(step.start, step.end) - minCum) / span) * 100;
          const widthPct = Math.max(0.9, (Math.abs(step.contrib) / span) * 100);

          return (
            <div key={step.item.symbol} className="waterfall-row">
              <div className="waterfall-meta">
                <span className="rank-badge">#{idx + 1}</span>
                <strong>{step.item.symbol}</strong>
                <span className={`pct-chip ${step.pct >= 0 ? "pos" : "neg"}`}>
                  {formatSigned(step.pct, "%")}
                </span>
              </div>

              <div className="waterfall-track">
                <div className="waterfall-zero" style={{ left: `${zeroPct}%` }} />
                <div
                  className={`waterfall-bar ${isPos ? "pos" : "neg"}`}
                  style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                  title={`${step.item.symbol}: ${formatSigned(step.contrib, " pts")} → Cum ${formatSigned(step.end, " pts")}`}
                />
              </div>

              <div className="waterfall-vals">
                <span className={isPos ? "text-pos" : "text-neg"}>
                  {formatSigned(step.contrib, "")}
                </span>
                <span className="waterfall-cum">Σ {formatSigned(step.end, "")}</span>
              </div>
            </div>
          );
        })}

        <div className="waterfall-row waterfall-total-row">
          <div className="waterfall-meta">
            <strong>NET BRIDGE</strong>
          </div>
          <div className="waterfall-track">
            <div className="waterfall-zero" style={{ left: `${zeroPct}%` }} />
            <div
              className={`waterfall-bar total ${isNetPos ? "pos" : "neg"}`}
              style={{ left: `${netStartPct}%`, width: `${netWidthPct}%` }}
            />
          </div>
          <div className="waterfall-vals">
            <strong className={isNetPos ? "text-pos" : "text-neg"}>
              {formatSigned(totalPoints, " pts")}
            </strong>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * 2D Scatter plot: % Change (X) vs Points Contribution (Y), bubble radius ~ |contribution|.
 */
export function ScatterView({ items, maxAbs }) {
  const [activeSymbol, setActiveSymbol] = useState(null);

  const totalAbs = useMemo(
    () => items.reduce((sum, item) => sum + Math.abs(Number(item.contribution) || 0), 0),
    [items]
  );

  const { points, minX, maxX, minY, maxY, zeroX, zeroY } = useMemo(() => {
    const pcts = items.map((it) => Number(it.changepct) || 0);
    const contribs = items.map((it) => Number(it.contribution) || 0);

    let loX = Math.min(0, ...pcts);
    let hiX = Math.max(0, ...pcts);
    let loY = Math.min(0, ...contribs);
    let hiY = Math.max(0, ...contribs);

    const padX = Math.max(0.4, (hiX - loX) * 0.1);
    const padY = Math.max(1, (hiY - loY) * 0.12);
    loX -= padX;
    hiX += padX;
    loY -= padY;
    hiY += padY;

    const W = 680;
    const H = 380;
    const pad = { top: 24, right: 24, bottom: 38, left: 48 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const mapX = (val) => pad.left + ((val - loX) / Math.max(0.01, hiX - loX)) * plotW;
    const mapY = (val) => pad.top + ((hiY - val) / Math.max(0.01, hiY - loY)) * plotH;

    // Label top 10 contributors by |contribution| to keep the chart crisp
    const ranked = [...items]
      .sort((a, b) => Math.abs(Number(b.contribution) || 0) - Math.abs(Number(a.contribution) || 0))
      .slice(0, 10)
      .map((it) => it.symbol);
    const labelSet = new Set(ranked);

    const pts = items.map((item) => {
      const pct = Number(item.changepct) || 0;
      const contrib = Number(item.contribution) || 0;
      const ratio = Math.min(1, Math.abs(contrib) / Math.max(0.01, maxAbs));
      const r = 6 + Math.sqrt(ratio) * 16;
      const palette = getHeatmapPalette(pct, contrib);
      return {
        item,
        pct,
        contrib,
        cx: mapX(pct),
        cy: mapY(contrib),
        r,
        color: palette.bg,
        border: palette.border,
        showLabel: labelSet.has(item.symbol),
      };
    });

    return {
      points: pts,
      minX: loX,
      maxX: hiX,
      minY: loY,
      maxY: hiY,
      zeroX: mapX(0),
      zeroY: mapY(0),
    };
  }, [items, maxAbs]);

  const activeItem = useMemo(() => {
    if (!items.length) return null;
    return items.find((it) => it.symbol === activeSymbol) || points[0]?.item || items[0];
  }, [items, points, activeSymbol]);

  const W = 680;
  const H = 380;
  const pad = { top: 24, right: 24, bottom: 38, left: 48 };

  return (
    <div className="scatter-wrap">
      <StockInspectorBar item={activeItem} totalAbs={totalAbs} />
      <div className="scatter-box">
        <svg className="scatter-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Scatter plot of percentage change vs index points contribution">
          {/* Quadrant shading */}
          <rect
            x={zeroX}
            y={pad.top}
            width={Math.max(0, W - pad.right - zeroX)}
            height={Math.max(0, zeroY - pad.top)}
            fill="#f0fdf4"
          />
          <rect
            x={pad.left}
            y={zeroY}
            width={Math.max(0, zeroX - pad.left)}
            height={Math.max(0, H - pad.bottom - zeroY)}
            fill="#fef2f2"
          />

          {/* Plot border */}
          <rect
            x={pad.left}
            y={pad.top}
            width={W - pad.left - pad.right}
            height={H - pad.top - pad.bottom}
            fill="none"
            stroke="#e5e7eb"
          />

          {/* Zero crosshairs */}
          <line
            x1={zeroX}
            y1={pad.top}
            x2={zeroX}
            y2={H - pad.bottom}
            stroke="#94a3b8"
            strokeDasharray="4 4"
          />
          <line
            x1={pad.left}
            y1={zeroY}
            x2={W - pad.right}
            y2={zeroY}
            stroke="#94a3b8"
            strokeDasharray="4 4"
          />

          {/* Axis min/max labels */}
          <text x={pad.left} y={H - 12} fontSize="11" fill="#6b7280">
            {formatSigned(minX, "%")}
          </text>
          <text x={W / 2} y={H - 12} textAnchor="middle" fontSize="11" fontWeight="700" fill="#4b5563">
            % Change (0% at dashed line)
          </text>
          <text x={W - pad.right} y={H - 12} textAnchor="end" fontSize="11" fill="#6b7280">
            {formatSigned(maxX, "%")}
          </text>

          <text x={pad.left - 6} y={pad.top + 10} textAnchor="end" fontSize="11" fill="#6b7280">
            {formatSigned(maxY, "")}
          </text>
          <text x={pad.left - 6} y={zeroY + 4} textAnchor="end" fontSize="11" fontWeight="700" fill="#4b5563">
            0 pts
          </text>
          <text x={pad.left - 6} y={H - pad.bottom} textAnchor="end" fontSize="11" fill="#6b7280">
            {formatSigned(minY, "")}
          </text>

          {/* Points */}
          {points.map((pt) => {
            const isSelected = activeItem?.symbol === pt.item.symbol;
            return (
              <g
                key={pt.item.symbol}
                className="scatter-point"
                onMouseEnter={() => setActiveSymbol(pt.item.symbol)}
                onClick={() => setActiveSymbol(pt.item.symbol)}
              >
                <circle
                  cx={pt.cx}
                  cy={pt.cy}
                  r={pt.r}
                  fill={pt.color}
                  fillOpacity={isSelected ? 0.95 : 0.8}
                  stroke={isSelected ? "#111827" : pt.border}
                  strokeWidth={isSelected ? 2.5 : 1.5}
                />
                {(pt.showLabel || isSelected) && (
                  <text
                    x={pt.cx}
                    y={pt.cy - pt.r - 4}
                    textAnchor="middle"
                    fontSize={isSelected ? "11.5" : "10"}
                    fontWeight="800"
                    fill="#111827"
                  >
                    {pt.item.symbol}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export function TilesView({ items, maxAbs }) {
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

export function BarsView({ items, maxAbs, barDir = "right" }) {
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

export function PillsView({ items }) {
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

export function TableView({ items, maxAbs }) {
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
