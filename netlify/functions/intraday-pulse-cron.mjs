// Netlify Scheduled Function: triggers 1-minute NIFTY + GIFT NIFTY + Sector DB recording
// during NSE market hours (09:15 - 15:30 IST = 03:45 - 10:00 UTC, Mon-Fri).
export const config = {
  schedule: "* 3-10 * * 1-5",
};

export default async function handler() {
  const siteUrl = process.env.URL || process.env.DEPLOY_PRIME_URL;
  if (!siteUrl) {
    return new Response("Missing Netlify site URL", { status: 200 });
  }

  const headers = { "Content-Type": "application/json" };
  if (process.env.CRON_SECRET) {
    headers.Authorization = `Bearer ${process.env.CRON_SECRET}`;
  }

  try {
    const res = await fetch(`${siteUrl}/api/cron/intraday-pulse`, {
      method: "POST",
      headers,
    });
    const text = await res.text();
    return new Response(text, { status: res.status });
  } catch (err) {
    return new Response(err instanceof Error ? err.message : "Cron invocation failed", {
      status: 500,
    });
  }
}
