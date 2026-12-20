'use client'

import { useEffect, useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import type { AnalyticsRow } from "@/lib/ghl-analytics";
import { BRANDS, RETIRED, STATUS_LABEL, type Channel, type ChannelStatus } from "@/lib/accounts-map";

const STATUS_STYLE: Record<ChannelStatus, string> = {
  active: "border-emerald-500/40 text-emerald-600 dark:text-emerald-400",
  trust: "border-amber-500/40 text-amber-600 dark:text-amber-400",
  mirror: "border-sky-500/40 text-sky-600 dark:text-sky-400",
  waiting: "border-violet-500/40 text-violet-600 dark:text-violet-400",
  paused: "border-border text-muted-foreground",
  parked: "border-border text-muted-foreground",
  idle: "border-border text-muted-foreground",
};

interface Reach {
  perPost: number | null;
  postsPerWeek: number;
  weeks: number;
  through: string;
}

const keyOf = (platform: string, name: string) => `${platform}|${name}`;

// Last 4 saved weeks per account: impressions per post and posts a week.
function reachByAccount(rows: AnalyticsRow[]): Map<string, Reach> {
  const byAccount = new Map<string, AnalyticsRow[]>();
  for (const r of rows) {
    const k = keyOf(r.platform, r.name);
    byAccount.set(k, [...(byAccount.get(k) ?? []), r]);
  }
  const out = new Map<string, Reach>();
  for (const [k, list] of byAccount) {
    const last = [...list].sort((a, b) => a.weekOf.localeCompare(b.weekOf)).slice(-4);
    const imp = last.reduce((s, r) => s + (r.impressions ?? 0), 0);
    const posts = last.reduce((s, r) => s + (r.posts ?? 0), 0);
    out.set(k, {
      perPost: posts ? Math.round(imp / posts) : null,
      postsPerWeek: Math.round((posts / last.length) * 10) / 10,
      weeks: last.length,
      through: last[last.length - 1]?.weekEnd ?? "",
    });
  }
  return out;
}

const fmtDay = (iso: string) =>
  iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" }) : "";

export function AccountsClient() {
  const [rows, setRows] = useState<AnalyticsRow[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    supabase
      .from("board_cards")
      .select("data")
      .eq("board", "analytics")
      .then(({ data, error }) => {
        if (error) setFailed(true);
        setRows(((data ?? []) as { data: AnalyticsRow }[]).map((r) => r.data));
      });
  }, []);

  const reach = useMemo(() => reachByAccount(rows), [rows]);
  const all = BRANDS.flatMap((b) => b.channels);
  const counts = (Object.keys(STATUS_LABEL) as ChannelStatus[])
    .map((s) => [s, all.filter((c) => c.status === s).length] as const)
    .filter(([, n]) => n > 0);
  const top = all
    .map((c) => ({ c, r: c.stats ? reach.get(keyOf(c.stats.platform, c.stats.name)) : undefined }))
    .filter((x) => x.r?.perPost != null)
    .sort((a, b) => (b.r!.perPost ?? 0) - (a.r!.perPost ?? 0));

  return (
    <div className="px-4 sm:px-6 py-5 space-y-6 max-w-5xl">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-border p-3 space-y-2">
          <div className="text-xs text-muted-foreground">{all.length} accounts and channels across {BRANDS.length} brands</div>
          <div className="flex flex-wrap gap-1.5">
            {counts.map(([s, n]) => (
              <span key={s} className={cn("rounded border px-1.5 py-0.5 text-[11px]", STATUS_STYLE[s])}>
                {STATUS_LABEL[s]} {n}
              </span>
            ))}
          </div>
        </div>
        <div className="rounded-lg border border-border p-3 space-y-1.5">
          <div className="text-xs text-muted-foreground">Where the reach is (impressions a post, last 4 saved weeks)</div>
          {failed && <div className="text-xs text-rose-500">Couldn&apos;t load the stats.</div>}
          {top.slice(0, 4).map(({ c, r }) => (
            <div key={`${c.platform}${c.handle}`} className="flex items-center justify-between gap-3 text-sm">
              <span className="truncate">
                {c.platform} · {c.handle}
              </span>
              <span className="tabular-nums font-semibold">{r!.perPost!.toLocaleString()}</span>
            </div>
          ))}
        </div>
      </div>

      {BRANDS.map((b) => (
        <section key={b.name} className="space-y-2">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className={cn("h-2 w-2 rounded-full self-center", b.dot)} />
            <h2 className="text-sm font-semibold">{b.name}</h2>
            <span className="text-xs text-muted-foreground">{b.who}</span>
          </div>
          <div className="divide-y divide-border rounded-lg border border-border">
            {b.channels.map((c) => (
              <Row key={`${c.platform}${c.handle}`} c={c} r={c.stats ? reach.get(keyOf(c.stats.platform, c.stats.name)) : undefined} />
            ))}
          </div>
        </section>
      ))}

      <p className="text-xs text-muted-foreground">Retired: {RETIRED}</p>
    </div>
  );
}

function Row({ c, r }: { c: Channel; r: Reach | undefined }) {
  return (
    <div className="p-3 flex items-start justify-between gap-3">
      <div className="min-w-0 space-y-1">
        <div className="text-sm">
          <span className="font-medium">{c.platform}</span>{" "}
          {c.url ? (
            <a href={c.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-muted-foreground underline hover:text-foreground">
              {c.handle} <ExternalLink className="h-3 w-3" />
            </a>
          ) : (
            <span className="text-muted-foreground">{c.handle}</span>
          )}
        </div>
        <div className="text-xs text-muted-foreground">
          {c.posts} · {c.madeBy}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className={cn("rounded border px-1.5 py-0.5", STATUS_STYLE[c.status])}>{STATUS_LABEL[c.status]}</span>
          {c.pulse && <span className="rounded border border-sky-500/40 px-1.5 py-0.5 text-sky-600 dark:text-sky-400">Pulse lane</span>}
          {c.note && <span className="text-muted-foreground">{c.note}</span>}
        </div>
      </div>
      <div className="text-right shrink-0 tabular-nums">
        {r && r.perPost != null ? (
          <>
            <div className="text-sm font-semibold">{r.perPost.toLocaleString()}</div>
            <div className="text-[11px] text-muted-foreground">a post · {r.postsPerWeek} a week</div>
            <div className="text-[11px] text-muted-foreground">to {fmtDay(r.through)}</div>
          </>
        ) : (
          <div className="text-[11px] text-muted-foreground">{c.stats ? "no posts in the stats yet" : "not tracked"}</div>
        )}
      </div>
    </div>
  );
}
