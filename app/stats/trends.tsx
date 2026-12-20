'use client'

import { useMemo, useState } from "react";
import { brandDot } from "@/lib/use-queue-posts";
import { cn } from "@/lib/utils";
import type { AnalyticsRow } from "@/lib/ghl-analytics";

// One small chart per account, each on its own scale: the accounts differ by 1,000x, so one shared axis
// would flatten every business page to the baseline. One series per chart, so one hue (validated on the
// dark surface, 2026-12-20) and no legend; the account name is the label.
const LINE = "#338ced";
const MAX_WEEKS = 12;

type Metric = "impressions" | "engagements" | "perPost";
const METRICS: { key: Metric; label: string; unit: string }[] = [
  { key: "impressions", label: "Impressions", unit: "impressions" },
  { key: "engagements", label: "Engagements", unit: "engagements" },
  { key: "perPost", label: "Per post", unit: "impressions per post" },
];

const PLATFORM_LABEL: Record<string, string> = {
  instagram: "Instagram",
  threads: "Threads",
  facebook: "Facebook",
  linkedin: "LinkedIn",
  youtube: "YouTube",
};

function valueOf(r: AnalyticsRow, m: Metric): number | null {
  if (m === "impressions") return r.impressions;
  if (m === "engagements") return r.engagements ?? r.likes + r.comments + r.shares;
  return r.posts ? Math.round(r.impressions / r.posts) : null;
}

function fmtDay(d: string) {
  return new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });
}

interface Series {
  id: string;
  name: string;
  sub: string;
  brand: string;
  byWeek: Map<string, AnalyticsRow>;
  total: number;
  readsZero: boolean;
}

export function Trends({ rows }: { rows: AnalyticsRow[] }) {
  const [metric, setMetric] = useState<Metric>("impressions");
  const [asTable, setAsTable] = useState(false);

  const weeks = useMemo(() => [...new Set(rows.map((r) => r.weekOf))].sort().slice(-MAX_WEEKS), [rows]);
  const series = useMemo(() => {
    const map = new Map<string, Series>();
    for (const r of rows) {
      if (!weeks.includes(r.weekOf)) continue;
      const s =
        map.get(r.accountId) ??
        ({
          id: r.accountId,
          name: r.name,
          sub: `${PLATFORM_LABEL[r.platform] ?? r.platform}${r.type === "page" ? " page" : ""}`,
          brand: r.brand,
          byWeek: new Map(),
          total: 0,
          readsZero: true,
        } satisfies Series);
      s.byWeek.set(r.weekOf, r);
      s.total += r.impressions;
      if (r.impressions > 0) s.readsZero = false;
      map.set(r.accountId, s);
    }
    // An account with no posts and no impressions in the window (the parked YouTube channel) is noise here.
    return [...map.values()]
      .filter((s) => s.total > 0 || [...s.byWeek.values()].some((r) => r.posts > 0))
      .sort((a, b) => b.total - a.total);
  }, [rows, weeks]);

  if (weeks.length < 2) return null;
  const unit = METRICS.find((m) => m.key === metric)!.unit;

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-semibold mr-2">Over time</h2>
        {METRICS.map((m) => (
          <button
            key={m.key}
            onClick={() => setMetric(m.key)}
            className={cn(
              "px-3 py-1.5 rounded-md text-xs border border-border",
              m.key === metric ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {m.label}
          </button>
        ))}
        <button
          onClick={() => setAsTable((t) => !t)}
          className="ml-auto px-3 py-1.5 rounded-md text-xs border border-border text-muted-foreground hover:text-foreground"
        >
          {asTable ? "Show charts" : "Show as table"}
        </button>
      </div>

      {asTable ? (
        <TrendTable series={series} weeks={weeks} metric={metric} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {series.map((s) => (
            <TrendCard key={s.id} s={s} weeks={weeks} metric={metric} unit={unit} />
          ))}
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        Weekly, Monday to Sunday. Each chart has its own scale: compare the shape, not the height.
      </p>
    </section>
  );
}

const W = 300;
const H = 84;
const PAD = { l: 4, r: 4, t: 14, b: 4 };

function TrendCard({ s, weeks, metric, unit }: { s: Series; weeks: string[]; metric: Metric; unit: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const vals = weeks.map((w) => {
    const r = s.byWeek.get(w);
    return r ? valueOf(r, metric) : null;
  });
  const known = vals.filter((v): v is number => v !== null);
  const max = Math.max(1, ...known);
  const step = (W - PAD.l - PAD.r) / Math.max(1, weeks.length - 1);
  const x = (i: number) => PAD.l + i * step;
  const y = (v: number) => PAD.t + (H - PAD.t - PAD.b) * (1 - v / max);

  // Break the line at missing weeks rather than drawing across them.
  const segments: string[] = [];
  let cur: string[] = [];
  vals.forEach((v, i) => {
    if (v === null) {
      if (cur.length) segments.push(cur.join(" "));
      cur = [];
    } else cur.push(`${x(i)},${y(v)}`);
  });
  if (cur.length) segments.push(cur.join(" "));

  const lastI = vals.findLastIndex((v) => v !== null);
  const last = lastI >= 0 ? vals[lastI]! : null;
  const prev = lastI > 0 ? vals.slice(0, lastI).findLast((v) => v !== null) : undefined;
  const delta = last !== null && prev !== undefined && prev !== null && prev > 0 ? Math.round(((last - prev) / prev) * 100) : null;
  const shown = hover ?? lastI;
  const shownRow = shown >= 0 ? s.byWeek.get(weeks[shown]) : undefined;

  return (
    <div className="rounded-lg border border-border p-3 space-y-1">
      <div className="flex items-baseline justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-sm font-medium truncate">
            <span className={cn("h-2 w-2 shrink-0 rounded-full", brandDot(s.brand))} />
            <span className="truncate">{s.name}</span>
          </div>
          <div className="text-xs text-muted-foreground">{s.sub}</div>
        </div>
        <div className="text-right shrink-0">
          <div className="text-lg font-semibold tabular-nums">{last === null ? "–" : last.toLocaleString()}</div>
          <div className="text-[11px] text-muted-foreground">
            {delta === null ? "last week" : `${delta > 0 ? "+" : ""}${delta}% on the week before`}
          </div>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto touch-none"
        role="img"
        aria-label={`${s.name}, ${unit} per week, ${fmtDay(weeks[0])} to ${fmtDay(weeks[weeks.length - 1])}, latest ${last ?? "none"}`}
        onPointerLeave={() => setHover(null)}
      >
        <line x1={PAD.l} x2={W - PAD.r} y1={y(max)} y2={y(max)} className="stroke-border" strokeDasharray="2 3" />
        <line x1={PAD.l} x2={W - PAD.r} y1={y(0)} y2={y(0)} className="stroke-border" />
        <text x={PAD.l} y={PAD.t - 4} className="fill-muted-foreground" fontSize="9">
          {max.toLocaleString()}
        </text>
        {hover !== null && (
          <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={H - PAD.b} className="stroke-muted-foreground" strokeWidth={1} />
        )}
        {segments.map((pts) => (
          <polyline key={pts} points={pts} fill="none" stroke={LINE} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        ))}
        {shown >= 0 && vals[shown] !== null && (
          <circle cx={x(shown)} cy={y(vals[shown]!)} r={4} fill={LINE} className="stroke-background" strokeWidth={2} />
        )}
        {weeks.map((w, i) => (
          <rect
            key={w}
            x={x(i) - step / 2}
            y={0}
            width={step}
            height={H}
            fill="transparent"
            onPointerEnter={() => setHover(i)}
            onPointerDown={() => setHover(i)}
          />
        ))}
      </svg>

      <div className="text-[11px] text-muted-foreground tabular-nums truncate">
        {shownRow
          ? `Week of ${fmtDay(weeks[shown])}: ${(valueOf(shownRow, metric) ?? 0).toLocaleString()} ${unit} · ${shownRow.posts} post${shownRow.posts === 1 ? "" : "s"}`
          : `No data for week of ${fmtDay(weeks[hover ?? 0])}`}
      </div>
      {s.readsZero && metric !== "engagements" && (
        <div className="text-[11px] text-amber-500">Posts went out but impressions read 0: likely a stats permission gap in GHL.</div>
      )}
    </div>
  );
}

function TrendTable({ series, weeks, metric }: { series: Series[]; weeks: string[]; metric: Metric }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-xs tabular-nums">
        <thead>
          <tr className="text-muted-foreground">
            <th className="text-left font-normal p-2 sticky left-0 bg-background">Account</th>
            {weeks.map((w) => (
              <th key={w} className="text-right font-normal p-2 whitespace-nowrap">
                {fmtDay(w)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {series.map((s) => (
            <tr key={s.id}>
              <td className="p-2 whitespace-nowrap sticky left-0 bg-background">
                {s.name} <span className="text-muted-foreground">{s.sub}</span>
              </td>
              {weeks.map((w) => {
                const r = s.byWeek.get(w);
                const v = r ? valueOf(r, metric) : null;
                return (
                  <td key={w} className="p-2 text-right">
                    {v === null ? "–" : v.toLocaleString()}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
