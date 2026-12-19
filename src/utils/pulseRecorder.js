import { createAdminClient } from "./supabase/admin.js";
import { getIstDayBounds } from "./optionsAnalytics.js";
import {
  buildSnapshotRecord,
  buildStockDetailsSummary,
  computePulseWindows,
} from "./snapshotAnalytics.js";

const DEFAULT_NIFTY_URL =
  "https://intradayscreener.com/api/indices/indexcontributors/NIFTY%2050";
const DEFAULT_GIFT_URL =
  "https://www.nseindia.in/api/NextApi/apiClient?functionName=getGiftNifty";

export const PULSE_SCALAR_COLUMNS = [
  "id",
  "fetched_at",
  "ist_date",
  "minute_bucket",
  "nifty_net",
  "nifty_pos",
  "nifty_neg",
  "pos_count",
  "neg_count",
  "top5_net",
  "top10_net",
  "rest_net",
  "gift_price",
  "gift_change",
  "gift_pct",
  "gift_timestamp",
  "sectors",
  "deltas_cache",
].join(", ");

export function isMissingPulseTableError(error) {
  const msg = error?.message || "";
  return (
    error?.code === "PGRST205" ||
    error?.code === "42P01" ||
    (msg.includes("intraday_snapshots") &&
      (msg.includes("does not exist") || msg.includes("Could not find the table")))
  );
}

/**
 * Checks if current wall-clock time is within NSE trading hours (Mon-Fri 09:15 to 15:30 IST).
 */
export function isNseMarketHoursIst(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);

  const getPart = (type) => parts.find((p) => p.type === type)?.value || "";
  const weekday = getPart("weekday");
  const hour = Number(getPart("hour"));
  const minute = Number(getPart("minute"));
  const isWeekday = !["Sat", "Sun"].includes(weekday);
  const totalMinutes = hour * 60 + minute;

  return {
    open: isWeekday && totalMinutes >= 9 * 60 + 15 && totalMinutes <= 15 * 60 + 30,
    weekday,
    istTime: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
  };
}

async function fetchUpstreamNifty() {
  const url = process.env.NIFTY50_POINTS_API_URL || DEFAULT_NIFTY_URL;
  const res = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
    headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0" },
  });
  if (!res.ok) {
    throw new Error(`NIFTY upstream failed (${res.status})`);
  }
  return res.json();
}

async function fetchUpstreamGift() {
  try {
    const url = process.env.GIFT_NIFTY_API_URL || DEFAULT_GIFT_URL;
    const res = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
      headers: {
        Accept: "application/json",
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Referer: "https://www.nseindia.in/",
      },
    });
    if (!res.ok) return null;
    const json = await res.json();
    return json?.data?.giftNifty || null;
  } catch {
    return null;
  }
}

/**
 * Inserts a 1-minute unified snapshot into public.intraday_snapshots with pre-calculated
 * 1m, 5m, and 15m deltas. Shared by POST /api/intraday-pulse and the 1m cron endpoint.
 */
export async function recordIntradayPulseSnapshot({
  force = false,
  payload = null,
  giftNifty = null,
  now = new Date(),
} = {}) {
  const admin = createAdminClient();
  const { istDate } = getIstDayBounds(now);

  if (!force) {
    const { data: latest, error: latestErr } = await admin
      .from("intraday_snapshots")
      .select("id, fetched_at, nifty_net, gift_price")
      .eq("ist_date", istDate)
      .order("fetched_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (latestErr) {
      if (isMissingPulseTableError(latestErr)) {
        return { tableMissing: true, error: latestErr };
      }
      throw new Error(latestErr.message);
    }

    if (latest?.fetched_at) {
      const elapsedMs = Date.now() - new Date(latest.fetched_at).getTime();
      if (elapsedMs < 55_000) {
        return {
          skipped: true,
          reason: "Already recorded within 1-minute window",
          latest,
        };
      }
    }
  }

  const niftyPayload = payload?.data ? payload : await fetchUpstreamNifty();
  const giftData =
    giftNifty?.lastprice !== undefined ? giftNifty : await fetchUpstreamGift();

  const draftRow = buildSnapshotRecord(niftyPayload, giftData, now);

  const cutoffIso = new Date(now.getTime() - 25 * 60_000).toISOString();
  const recentRes = await admin
    .from("intraday_snapshots")
    .select(`${PULSE_SCALAR_COLUMNS}, stocks`)
    .eq("ist_date", istDate)
    .gte("fetched_at", cutoffIso)
    .order("fetched_at", { ascending: true })
    .limit(40);

  if (recentRes.error && isMissingPulseTableError(recentRes.error)) {
    return { tableMissing: true, error: recentRes.error };
  }

  const recentRows = Array.isArray(recentRes.data) ? recentRes.data : [];
  const deltasCache =
    computePulseWindows([...recentRows, draftRow], { includeLong: false }) || {};

  const { data: inserted, error: insertErr } = await admin
    .from("intraday_snapshots")
    .insert({ ...draftRow, deltas_cache: deltasCache })
    .select(`${PULSE_SCALAR_COLUMNS}, stocks`)
    .single();

  if (insertErr) {
    if (isMissingPulseTableError(insertErr)) {
      return { tableMissing: true, error: insertErr };
    }
    throw new Error(insertErr.message);
  }

  const stockDetails = buildStockDetailsSummary(inserted, deltasCache);

  return {
    skipped: false,
    istDate,
    inserted,
    windows: deltasCache,
    stockDetails,
  };
}
