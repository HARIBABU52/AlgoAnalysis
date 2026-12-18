"use client";

import { getOptionChainUrl } from "../utils/niftyWeights.js";

export function StockOptionLink({ symbol, className = "", children }) {
  return (
    <a
      href={getOptionChainUrl(symbol)}
      target="_blank"
      rel="noopener noreferrer"
      className={className ? `${className} oc-link` : "oc-link"}
      title={`Open ${symbol} Option Chain on Quantsapp`}
    >
      {children || symbol}
    </a>
  );
}

export function formatSigned(value, suffix = "") {
  const num = Number(value) || 0;
  const sign = num > 0 ? "+" : "";
  return `${sign}${num.toFixed(2)}${suffix}`;
}

export function formatDeltaArrow(value, suffix = "", threshold = 0.005) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return null;
  }
  const num = Number(value);
  if (num > threshold) return `↑ +${num.toFixed(2)}${suffix}`;
  if (num < -threshold) return `↓ ${num.toFixed(2)}${suffix}`;
  return `→ 0.00${suffix}`;
}

export function DeltaBadge({ delta, suffix = "", threshold = 0.01, showFlat = false, title = "" }) {
  if (delta === null || delta === undefined || !Number.isFinite(Number(delta))) {
    return null;
  }
  const num = Number(delta);
  if (!showFlat && Math.abs(num) < threshold) {
    return null;
  }
  const dir = num > threshold ? "pos" : num < -threshold ? "neg" : "flat";
  const text = formatDeltaArrow(num, suffix, threshold);
  return (
    <span className={`delta-chip ${dir}`} title={title || undefined}>
      {text}
    </span>
  );
}

function getStockDelta(prevMap, symbol, contrib) {
  if (!prevMap || !symbol || !prevMap.has(symbol)) return null;
  return contrib - prevMap.get(symbol).contribution;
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

export function TilesView({ items, maxAbs, prevMap }) {
  return (
    <div className="tiles-grid">
      {items.map((item) => {
        const contrib = Number(item.contribution) || 0;
        const pct = Number(item.changepct) || 0;
        const width = Math.min(100, (Math.abs(contrib) / maxAbs) * 100);
        const isPos = contrib >= 0;
        const delta = getStockDelta(prevMap, item.symbol, contrib);

        return (
          <div
            key={item.symbol}
            className="stock-tile"
            style={{ background: getTileBackground(pct) }}
          >
            <div className="tile-top">
              <StockOptionLink symbol={item.symbol} className="tile-symbol" />
              <span className="tile-ltp">{item.ltp}</span>
            </div>
            <div className="tile-mid">
              <span className="tile-contrib-wrap">
                <span className="tile-contrib">{formatSigned(contrib, "")}</span>
                <DeltaBadge delta={delta} title="Change vs previous stored data" />
              </span>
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

export function BarsView({ items, maxAbs, barDir = "right", prevMap }) {
  return (
    <div className="bars-list">
      {items.map((item, idx) => {
        const contrib = Number(item.contribution) || 0;
        const pct = Number(item.changepct) || 0;
        const width = Math.min(100, (Math.abs(contrib) / maxAbs) * 100);
        const isPos = contrib >= 0;
        const delta = getStockDelta(prevMap, item.symbol, contrib);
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
                <strong>
                  <StockOptionLink symbol={item.symbol} />
                </strong>
                <span className="tile-ltp">LTP {item.ltp}</span>
              </div>
              <div className="bar-row-right">
                <DeltaBadge delta={delta} title="Change vs previous stored data" />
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

export function PillsView({ items, prevMap }) {
  return (
    <div className="pills-wrap">
      {items.map((item) => {
        const contrib = Number(item.contribution) || 0;
        const pct = Number(item.changepct) || 0;
        const isPos = contrib >= 0;
        const delta = getStockDelta(prevMap, item.symbol, contrib);

        return (
          <div key={item.symbol} className={`stock-pill ${isPos ? "pos" : "neg"}`}>
            <StockOptionLink symbol={item.symbol} />
            <span>{formatSigned(contrib, "")}</span>
            <DeltaBadge delta={delta} title="Change vs previous stored data" />
            <span>({formatSigned(pct, "%")})</span>
            <span className="pill-ltp">{item.ltp}</span>
          </div>
        );
      })}
    </div>
  );
}

export function TableView({ items, maxAbs, prevMap }) {
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>Symbol</th>
            <th>LTP</th>
            <th>% Change</th>
            <th>Contribution</th>
            <th>vs Prev</th>
            <th className="col-impact">Impact</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const contrib = Number(item.contribution) || 0;
            const pct = Number(item.changepct) || 0;
            const width = Math.min(100, (Math.abs(contrib) / maxAbs) * 100);
            const isItemPos = contrib >= 0;
            const delta = getStockDelta(prevMap, item.symbol, contrib);
            const deltaText = formatDeltaArrow(delta, "", 0.01);

            return (
              <tr key={item.symbol}>
                <td>
                  <strong>
                    <StockOptionLink symbol={item.symbol} />
                  </strong>
                </td>
                <td>{item.ltp}</td>
                <td className={pct >= 0 ? "text-pos" : "text-neg"}>
                  <strong>{formatSigned(pct, "%")}</strong>
                </td>
                <td className={isItemPos ? "text-pos" : "text-neg"}>
                  <strong>{formatSigned(contrib, "")}</strong>
                </td>
                <td
                  className={
                    delta === null || Math.abs(delta) < 0.01
                      ? "tile-ltp"
                      : delta > 0
                      ? "text-pos"
                      : "text-neg"
                  }
                >
                  <strong>{deltaText || "—"}</strong>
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
