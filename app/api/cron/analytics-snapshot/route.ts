import { NextResponse } from "next/server";
import { buildGhlSnapshot, saveAnalyticsRows } from "@/lib/ghl-analytics";

export const maxDuration = 120;

// Vercel Cron calls this every Monday (vercel.json) with `Authorization: Bearer $CRON_SECRET`.
// proxy.ts lets /api/cron/* through without the PIN cookie, so this check is the only gate.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const { week, rows, skipped } = await buildGhlSnapshot();
    const saved = await saveAnalyticsRows(rows);
    return NextResponse.json({
      week,
      saved,
      accounts: rows.map((r) => `${r.platform}/${r.name}: ${r.impressions} impressions`),
      skipped,
    });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
