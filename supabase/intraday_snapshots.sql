-- Unified 1-minute snapshot table for NIFTY 50, GIFT NIFTY, Cohorts, and 10 Sectors
-- Run this in Supabase -> SQL Editor

CREATE TABLE IF NOT EXISTS public.intraday_snapshots (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ist_date DATE NOT NULL,
    minute_bucket TIMESTAMPTZ NOT NULL,

    -- Index contribution totals
    nifty_net NUMERIC(14, 4) NOT NULL DEFAULT 0,
    nifty_pos NUMERIC(14, 4) NOT NULL DEFAULT 0,
    nifty_neg NUMERIC(14, 4) NOT NULL DEFAULT 0,
    pos_count INTEGER NOT NULL DEFAULT 0,
    neg_count INTEGER NOT NULL DEFAULT 0,

    -- Heavyweight weightage cohorts
    top5_net NUMERIC(14, 4) NOT NULL DEFAULT 0,
    top10_net NUMERIC(14, 4) NOT NULL DEFAULT 0,
    rest_net NUMERIC(14, 4) NOT NULL DEFAULT 0,

    -- GIFT NIFTY fields
    gift_price NUMERIC(14, 2),
    gift_change NUMERIC(14, 2),
    gift_pct NUMERIC(10, 4),
    gift_timestamp TEXT,

    -- Pre-aggregated 10-sector metrics & compact 50-stock points
    sectors JSONB NOT NULL DEFAULT '[]'::jsonb,
    stocks JSONB NOT NULL DEFAULT '[]'::jsonb,

    -- Pre-computed 1m, 5m, 15m deltas at insertion time
    deltas_cache JSONB NOT NULL DEFAULT '{}'::jsonb,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_intraday_snapshots_ist_fetched
ON public.intraday_snapshots (ist_date, fetched_at DESC);

CREATE INDEX IF NOT EXISTS idx_intraday_snapshots_bucket
ON public.intraday_snapshots (ist_date, minute_bucket DESC);

ALTER TABLE public.intraday_snapshots
ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read on intraday_snapshots" ON public.intraday_snapshots;
CREATE POLICY "Allow public read on intraday_snapshots"
ON public.intraday_snapshots
FOR SELECT
USING (true);

NOTIFY pgrst, 'reload schema';
