"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import IntradayAnalytics from "../../components/IntradayAnalytics";
import { formatSigned } from "../../components/StockViews";
import { createClient as createSupabaseBrowserClient } from "../../utils/supabase/client";

export default function AnalyticsPage() {
  const [rows, setRows] = useState([]);
  const [istDate, setIstDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [savingNow, setSavingNow] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [insertFlash, setInsertFlash] = useState("");
  const lastIdRef = useRef(0);
  const istDateRef = useRef("");
  const flashTimerRef = useRef(null);

  const showInsertFlash = useCallback((message) => {
    setInsertFlash(message);
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    flashTimerRef.current = setTimeout(() => {
      setInsertFlash("");
      flashTimerRef.current = null;
    }, 2000);
  }, []);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    };
  }, []);

  const appendRowsDeduped = useCallback((incoming, nextDate) => {
    const dayChanged = Boolean(nextDate && istDateRef.current && istDateRef.current !== nextDate);
    if (nextDate) {
      istDateRef.current = nextDate;
      setIstDate(nextDate);
    }
    if (dayChanged) {
      lastIdRef.current = 0;
    }
    if (!Array.isArray(incoming) || incoming.length === 0) {
      if (dayChanged) setRows([]);
      return;
    }
    setRows((prev) => {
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
      if (last?.id) lastIdRef.current = last.id;
      return merged;
    });
  }, []);

  const fetchMarketHistory = useCallback(
    async ({ incremental = false } = {}) => {
      setError("");
      try {
        const afterId = incremental ? lastIdRef.current : 0;
        const url = afterId > 0 ? `/api/market-data?afterId=${afterId}` : "/api/market-data";
        const res = await fetch(url, { cache: "no-store" });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(json.error || `Failed to load analytics (${res.status})`);
        }
        const incoming = Array.isArray(json.rows) ? json.rows : [];
        if (json.incremental) {
          appendRowsDeduped(incoming, json.istDate);
        } else {
          istDateRef.current = json.istDate || "";
          setIstDate(json.istDate || "");
          setRows(incoming);
          const last = incoming[incoming.length - 1];
          lastIdRef.current = last?.id || 0;
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load DB snapshots");
      } finally {
        setLoading(false);
      }
    },
    [appendRowsDeduped]
  );

  const handleSaveNow = useCallback(async () => {
    if (savingNow) return;
    setSavingNow(true);
    setSaveError("");
    try {
      const res = await fetch("/api/market-data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force: true }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || `DB insert failed (${res.status})`);
      }
      if (!json.skipped) {
        const netVal = Number(json.inserted?.net_value);
        const netText = Number.isFinite(netVal)
          ? ` • Net ${formatSigned(netVal, " pts")}`
          : "";
        showInsertFlash(`✅ Inserted into DB${netText}`);
        if (json.inserted) {
          appendRowsDeduped([json.inserted], json.istDate || istDateRef.current);
        } else {
          await fetchMarketHistory({ incremental: true });
        }
      }
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "DB insert failed");
    } finally {
      setSavingNow(false);
    }
  }, [appendRowsDeduped, fetchMarketHistory, savingNow, showInsertFlash]);

  useEffect(() => {
    fetchMarketHistory({ incremental: false });
  }, [fetchMarketHistory]);

  useEffect(() => {
    let supabase;
    let channel;
    try {
      supabase = createSupabaseBrowserClient();
      channel = supabase
        .channel("analytics_market_data")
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
  }, [fetchMarketHistory]);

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
          <h1 className="title">AlgoAnalysis — Intraday Options &amp; Movers Analytics</h1>
          <p className="subtitle">
            Same-day Supabase Postgres analysis ({istDate || "IST"})
            {saveError ? ` • Save error: ${saveError}` : ""}
          </p>
        </div>

        <div className="actions">
          <Link href="/" className="btn">
            ← Live Dashboard
          </Link>
          <button
            type="button"
            className="btn primary"
            onClick={() => fetchMarketHistory({ incremental: false })}
          >
            Refresh DB
          </button>
        </div>
      </header>

      <IntradayAnalytics
        rows={rows}
        istDate={istDate}
        loading={loading}
        error={error}
        onSaveNow={handleSaveNow}
        savingNow={savingNow}
      />
    </main>
  );
}
