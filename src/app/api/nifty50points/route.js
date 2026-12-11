import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const DEFAULT_UPSTREAM_URL =
  "https://intradayscreener.com/api/indices/indexcontributors/NIFTY%2050";

export async function GET() {
  const upstreamUrl = process.env.NIFTY50_POINTS_API_URL || DEFAULT_UPSTREAM_URL;

  try {
    const response = await fetch(upstreamUrl, {
      cache: "no-store",
      headers: {
        Accept: "application/json",
        "User-Agent": "Mozilla/5.0",
      },
    });

    if (!response.ok) {
      return NextResponse.json(
        { error: `Upstream request failed with status ${response.status}` },
        { status: response.status }
      );
    }

    const payload = await response.json();
    return NextResponse.json(payload);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to fetch NIFTY 50 points" },
      { status: 500 }
    );
  }
}
