import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { getIstDayBounds } from "../../../utils/optionsAnalytics";
import {
  buildStockDetailsSummary,
  computePulseWindows,
} from "../../../utils/snapshotAnalytics";
import {
  PULSE_SCALAR_COLUMNS,
  isMissingPulseTableError,
  recordIntradayPulseSnapshot,
} from "../../../utils/pulseRecorder";

export const dynamic = "force-dynamic";

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
  "Netlify-CDN-Cache-Control": "no-store",
};

function createPublicClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  }
  return createSupabaseClient(url, key, { auth: { persistSession: false } });
}

function missingTableResponse(error) {
  return NextResponse.json(
    {
      tableMissing: true,
      sqlPath: "supabase/intraday_snapshots.sql",
      error:
        error?.message ||
        "Table public.intraday_snapshots does not exist yet. Run supabase/intraday_snapshots.sql in Supabase SQL Editor.",
    },
    { status: 503, headers: NO_CACHE_HEADERS }
  );
}

function pickKeySnapshotIds(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const latestMs = new Date(rows[rows.length - 1].fetched_at).getTime();
  const closestId = (minutesAgo) => {
    if (rows.length < 2) return rows[0].id;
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
    return best.id;
  };

  return Array.from(
    new Set([
      rows[0].id,
      closestId(60),
      closestId(30),
      closestId(15),
      closestId(5),
      closestId(1),
      rows[rows.length - 1].id,
    ])
  );
}

/**
 * Common read API: returns today's (IST) snapshots plus pre-aligned 1m, 5m, 15m, 30m, 1h, and Open
 * changes across NIFTY 50, GIFT NIFTY, Cohorts, 10 Sectors, and all 50 stocks.
 */
export async function GET(request) {
  try {
    const supabase = createPublicClient();
    const { istDate } = getIstDayBounds();
    const { searchParams } = new URL(request.url);
    const targetDate = searchParams.get("date") || istDate;

    const { data: baseRows, error } = await supabase
      .from("intraday_snapshots")
      .select(PULSE_SCALAR_COLUMNS)
      .eq("ist_date", targetDate)
      .order("fetched_at", { ascending: true })
      .limit(1000);

    if (error) {
      if (isMissingPulseTableError(error)) return missingTableResponse(error);
      return NextResponse.json({ error: error.message }, { status: 500, headers: NO_CACHE_HEADERS });
    }

    const rows = Array.isArray(baseRows) ? baseRows : [];
    const stockMap = new Map();

    if (rows.length > 0) {
      const keyIds = pickKeySnapshotIds(rows);
      const stocksRes = await supabase
        .from("intraday_snapshots")
        .select("id, stocks")
        .in("id", keyIds);

      if (!stocksRes.error && Array.isArray(stocksRes.data)) {
        for (const r of stocksRes.data) {
          stockMap.set(r.id, Array.isArray(r.stocks) ? r.stocks : []);
        }
      }
    }

    const hydrated = rows.map((r) =>
      stockMap.has(r.id) ? { ...r, stocks: stockMap.get(r.id) } : r
    );

    const latest = hydrated.length > 0 ? hydrated[hydrated.length - 1] : null;
    const windows = computePulseWindows(hydrated, { includeLong: true });
    const stockDetails = buildStockDetailsSummary(latest, windows);
    const timeline = hydrated.map(({ stocks: _stocks, deltas_cache: _dc, ...rest }) => rest);

    return NextResponse.json(
      {
        istDate: targetDate,
        count: hydrated.length,
        latest,
        windows,
        stockDetails,
        deltasCache: latest?.deltas_cache || null,
        timeline,
      },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load intraday pulse" },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}

/**
 * Common write API: inserts a unified 1-minute snapshot (NIFTY + GIFT NIFTY + 10 Sectors + Stocks)
 * into public.intraday_snapshots along with freshly calculated 1m, 5m, and 15m deltas.
 */
export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const result = await recordIntradayPulseSnapshot({
      force: Boolean(body?.force),
      payload: body?.payload || null,
      giftNifty: body?.giftNifty || null,
    });

    if (result.tableMissing) return missingTableResponse(result.error);
    if (result.skipped) {
      return NextResponse.json(result, { status: 200, headers: NO_CACHE_HEADERS });
    }
    return NextResponse.json(result, { status: 201, headers: NO_CACHE_HEADERS });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save intraday pulse snapshot" },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}
