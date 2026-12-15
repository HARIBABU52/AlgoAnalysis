import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const DEFAULT_GIFT_NIFTY_URL =
  "https://www.nseindia.in/api/NextApi/apiClient?functionName=getGiftNifty";

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
  "Netlify-CDN-Cache-Control": "no-store",
};

export async function GET() {
  const upstreamUrl = process.env.GIFT_NIFTY_API_URL || DEFAULT_GIFT_NIFTY_URL;

  try {
    const response = await fetch(upstreamUrl, {
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
      headers: {
        Accept: "application/json",
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Referer: "https://www.nseindia.in/",
      },
    });

    if (!response.ok) {
      return NextResponse.json(
        { error: `Gift Nifty upstream failed (${response.status})` },
        { status: response.status, headers: NO_CACHE_HEADERS }
      );
    }

    const payload = await response.json();
    const giftNifty = payload?.data?.giftNifty || null;
    return NextResponse.json({ giftNifty }, { headers: NO_CACHE_HEADERS });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to fetch Gift Nifty" },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}
