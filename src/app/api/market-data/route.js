import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "../../../utils/supabase/admin";
import { getIstDayBounds } from "../../../utils/optionsAnalytics";

export const dynamic = "force-dynamic";

const DEFAULT_UPSTREAM_URL =
  "https://intradayscreener.com/api/indices/indexcontributors/NIFTY%2050";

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

function summarizePayload(payload) {
  const d = payload?.data || {};
  const allList = Array.isArray(d.indexContributionList) ? d.indexContributionList : [];
  const posList = Array.isArray(d.positiveIndexContributionList)
    ? d.positiveIndexContributionList
    : allList.filter((item) => (Number(item.contribution) || 0) > 0);
  const negList = Array.isArray(d.negativeIndexContributionList)
    ? d.negativeIndexContributionList
    : allList.filter((item) => (Number(item.contribution) || 0) < 0);

  const posVal = posList.reduce((sum, item) => sum + (Number(item.contribution) || 0), 0);
  const negVal = negList.reduce((sum, item) => sum + (Number(item.contribution) || 0), 0);
  const netVal = allList.reduce((sum, item) => sum + (Number(item.contribution) || 0), 0);

  return {
    net_value: Number(netVal.toFixed(4)),
    positive_value: Number(posVal.toFixed(4)),
    negative_value: Number(negVal.toFixed(4)),
    positive_stocks_count: posList.length,
    negative_stocks_count: negList.length,
    positive_stocks: posList,
    negative_stocks: negList,
    raw_data: payload,
  };
}

const SCALAR_COLUMNS =
  "id, fetched_at, net_value, positive_value, negative_value, positive_stocks_count, negative_stocks_count";

function compactStocks(list) {
  if (!Array.isArray(list)) return [];
  return list.map((item) => ({
    symbol: item.symbol,
    contribution: Number(item.contribution) || 0,
    changepct: Number(item.changepct) || 0,
    ltp: Number(item.ltp) || 0,
  }));
}

export async function GET(request) {
  try {
    const supabase = createPublicClient();
    const { istDate, startIso, endIso } = getIstDayBounds();
    const afterIdParam = new URL(request.url).searchParams.get("afterId");
    const afterId = afterIdParam ? Number(afterIdParam) : 0;

    if (Number.isInteger(afterId) && afterId > 0) {
      const { data, error } = await supabase
        .from("market_data")
        .select(`${SCALAR_COLUMNS}, positive_stocks, negative_stocks`)
        .gte("fetched_at", startIso)
        .lte("fetched_at", endIso)
        .gt("id", afterId)
        .order("fetched_at", { ascending: true })
        .limit(100);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500, headers: NO_CACHE_HEADERS });
      }

      const rows = (data || []).map((r) => ({
        ...r,
        positive_stocks: compactStocks(r.positive_stocks),
        negative_stocks: compactStocks(r.negative_stocks),
      }));

      return NextResponse.json(
        { istDate, incremental: true, rows },
        { headers: NO_CACHE_HEADERS }
      );
    }

    const scalarsRes = await supabase
      .from("market_data")
      .select(SCALAR_COLUMNS)
      .gte("fetched_at", startIso)
      .lte("fetched_at", endIso)
      .order("fetched_at", { ascending: true })
      .limit(1000);

    if (scalarsRes.error) {
      return NextResponse.json(
        { error: scalarsRes.error.message },
        { status: 500, headers: NO_CACHE_HEADERS }
      );
    }

    const scalarRows = Array.isArray(scalarsRes.data) ? scalarsRes.data : [];
    const stockMap = new Map();

    if (scalarRows.length > 0) {
      const latestMs = new Date(scalarRows[scalarRows.length - 1].fetched_at).getTime();
      const pickClosestId = (minutesAgo) => {
        if (scalarRows.length < 2) return scalarRows[0].id;
        const targetMs = latestMs - minutesAgo * 60_000;
        let bestRow = scalarRows[0];
        let bestDiff = Math.abs(new Date(scalarRows[0].fetched_at).getTime() - targetMs);
        for (let i = 1; i < scalarRows.length - 1; i += 1) {
          const diff = Math.abs(new Date(scalarRows[i].fetched_at).getTime() - targetMs);
          if (diff <= bestDiff) {
            bestDiff = diff;
            bestRow = scalarRows[i];
          }
        }
        return bestRow.id;
      };

      const neededIds = Array.from(
        new Set([
          scalarRows[0].id,
          pickClosestId(60),
          pickClosestId(30),
          pickClosestId(15),
          pickClosestId(5),
          pickClosestId(1),
          ...scalarRows.slice(-15).map((r) => r.id),
        ])
      );

      const stocksRes = await supabase
        .from("market_data")
        .select("id, positive_stocks, negative_stocks")
        .in("id", neededIds);

      if (!stocksRes.error && Array.isArray(stocksRes.data)) {
        for (const r of stocksRes.data) {
          stockMap.set(r.id, {
            positive_stocks: compactStocks(r.positive_stocks),
            negative_stocks: compactStocks(r.negative_stocks),
          });
        }
      }
    }

    const rows = scalarRows.map((row) => {
      const stocks = stockMap.get(row.id);
      return stocks ? { ...row, ...stocks } : row;
    });

    return NextResponse.json(
      { istDate, incremental: false, rows },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load market_data" },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}

export async function POST(request) {
  try {
    const admin = createAdminClient();
    const body = await request.json().catch(() => ({}));
    const force = Boolean(body?.force);

    if (!force) {
      const { data: latest, error: latestErr } = await admin
        .from("market_data")
        .select("id, fetched_at, net_value, positive_value, negative_value")
        .order("fetched_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (latestErr) {
        return NextResponse.json(
          { error: latestErr.message },
          { status: 500, headers: NO_CACHE_HEADERS }
        );
      }

      if (latest?.fetched_at) {
        const elapsedMs = Date.now() - new Date(latest.fetched_at).getTime();
        if (elapsedMs < 55_000) {
          return NextResponse.json(
            {
              skipped: true,
              reason: "Already recorded within 1-minute window",
              latest,
            },
            { status: 200, headers: NO_CACHE_HEADERS }
          );
        }
      }
    }

    let payload = body?.payload;
    if (!payload?.data) {
      const upstreamUrl = process.env.NIFTY50_POINTS_API_URL || DEFAULT_UPSTREAM_URL;
      const upstreamRes = await fetch(upstreamUrl, {
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
        headers: {
          Accept: "application/json",
          "User-Agent": "Mozilla/5.0",
        },
      });
      if (!upstreamRes.ok) {
        return NextResponse.json(
          { error: `Upstream request failed (${upstreamRes.status})` },
          { status: upstreamRes.status, headers: NO_CACHE_HEADERS }
        );
      }
      payload = await upstreamRes.json();
    }

    const row = summarizePayload(payload);
    const { data: inserted, error: insertErr } = await admin
      .from("market_data")
      .insert(row)
      .select(`${SCALAR_COLUMNS}, positive_stocks, negative_stocks`)
      .single();

    if (insertErr) {
      return NextResponse.json(
        { error: insertErr.message },
        { status: 500, headers: NO_CACHE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        skipped: false,
        istDate: getIstDayBounds(new Date(inserted.fetched_at)).istDate,
        inserted: {
          ...inserted,
          positive_stocks: compactStocks(inserted.positive_stocks),
          negative_stocks: compactStocks(inserted.negative_stocks),
        },
      },
      { status: 201, headers: NO_CACHE_HEADERS }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save market_data" },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}
