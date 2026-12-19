import { NextResponse } from "next/server";
import {
  isNseMarketHoursIst,
  recordIntradayPulseSnapshot,
} from "../../../../utils/pulseRecorder";

export const dynamic = "force-dynamic";

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
  "Netlify-CDN-Cache-Control": "no-store",
};

function isAuthorized(request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return true;
  const authHeader = request.headers.get("authorization") || "";
  const urlSecret = new URL(request.url).searchParams.get("secret") || "";
  return authHeader === `Bearer ${secret}` || urlSecret === secret;
}

async function handleCron(request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_CACHE_HEADERS });
  }

  try {
    const { searchParams } = new URL(request.url);
    const force = searchParams.get("force") === "1" || searchParams.get("force") === "true";
    const market = isNseMarketHoursIst();

    if (!force && !market.open) {
      return NextResponse.json(
        {
          skipped: true,
          reason: "Outside NSE market hours (09:15-15:30 IST Mon-Fri)",
          market,
        },
        { status: 200, headers: NO_CACHE_HEADERS }
      );
    }

    const result = await recordIntradayPulseSnapshot({ force });
    if (result.tableMissing) {
      return NextResponse.json(
        {
          tableMissing: true,
          sqlPath: "supabase/intraday_snapshots.sql",
          error: result.error?.message || "Table public.intraday_snapshots missing",
        },
        { status: 503, headers: NO_CACHE_HEADERS }
      );
    }

    return NextResponse.json(
      { ok: true, market, ...result },
      { status: result.skipped ? 200 : 201, headers: NO_CACHE_HEADERS }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Cron pulse failed" },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}

export async function GET(request) {
  return handleCron(request);
}

export async function POST(request) {
  return handleCron(request);
}
