'use client'

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { brandDot } from "@/lib/use-queue-posts";
import { cn } from "@/lib/utils";
import { brandFor, type AnalyticsRow } from "@/lib/ghl-analytics";
import { Trends } from "./trends";

const BRANDS: AnalyticsRow["brand"][] = ["LachlanCB", "The 20% Vault", "ClearScale", "ACoS IQ"];
const PLATFORM_LABEL: Record<string, string> = {
  instagram: "Instagram",
  threads: "Threads",
  facebook: "Facebook",
  linkedin: "LinkedIn",
  youtube: "YouTube",
  google: "Google Business",
  tiktok: "TikTok",
};

// One profile-month from Google's monthly performance report email, saved by scripts/gbp/report-emails.mjs
// (board "analytics-gbp"). Metrics are null when that email didn't show them; change is the email's own %.
interface GbpMonthRow {
  source: "gbp-email";
  month: string; // YYYY-MM
  monthLabel: string;
  profile: string;
  owner: string | null;
  profileViews: number | null;
  websiteVisits: number | null;
  calls: number | null;
  chatClicks: number | null;
  searches: number | null;
  directions: number | null;
  interactions: number | null;
  change: Record<"profileViews" | "websiteVisits" | "calls" | "chatClicks" | "searches" | "directions", number | null>;
}

// Google Business profiles kept off My Stats (Lachy, 2026-12-20: "GBP remove tablelands, resolute and Brett
// handyman"). Their saved rows stay in the board; scripts/gbp/report-emails.mjs stops saving new ones.
const HIDDEN_GBP = [/tablelands/i, /resolute/i, /brett/i];

// Accounts with no automatic numbers yet, so the gap stays visible on the page. Each line hides itself
// once that source has a row in the week shown (the GBP line: once any GBP month is saved).
const NOT_TRACKED: { line: string; covered: (r: AnalyticsRow) => boolean; gbp?: boolean }[] = [
  {
    line: "LinkedIn personal: run the LinkedIn export (scripts/linkedin/analytics-export.mjs)",
    covered: (r) => r.source === "linkedin-export",
  },
  {
    line: "Google Business Profile: run scripts/gbp/report-emails.mjs (monthly, from Google's report emails)",
    covered: (r) => r.platform === "google",
    gbp: true,
  },
  { line: "Facebook personal: not reachable through GHL", covered: (r) => r.platform === "facebook" && r.type === "profile" },
];

const engagements = (r: AnalyticsRow) => r.engagements ?? r.likes + r.comments + r.shares;

function fmtDay(d: string) {
  return new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });
}

// Week-over-week from our own saved rows when last week exists, else GHL's own 7-day comparison.
function change(cur: number, prev: number | undefined, ghl: number | null) {
  if (prev !== undefined) return prev === 0 ? (cur === 0 ? 0 : null) : Math.round(((cur - prev) / prev) * 1000) / 10;
  return ghl;
}

function Delta({ value }: { value: number | null }) {
  if (value === null) return <span className="text-muted-foreground">new</span>;
  if (value === 0) return <span className="text-muted-foreground">flat</span>;
  return (
    <span className={value > 0 ? "text-emerald-500" : "text-rose-500"}>
      {value > 0 ? "+" : ""}
      {value}%
    </span>
  );
}

export function StatsClient() {
  const [rows, setRows] = useState<AnalyticsRow[]>([]);
  const [gbp, setGbp] = useState<GbpMonthRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [week, setWeek] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from("board_cards")
      .select("board, data")
      .in("board", ["analytics", "analytics-gbp"])
      .then(({ data, error }) => {
        if (error) setFailed(true);
        const all = (data ?? []) as { board: string; data: AnalyticsRow | GbpMonthRow }[];
        // Rows saved before the Vault got its own brand say LachlanCB, so GHL rows are re-labelled from the account name.
        setRows(
          all
            .filter((r) => r.board === "analytics")
            .map((r) => r.data as AnalyticsRow)
            .map((r) => (r.source === "ghl" ? { ...r, brand: brandFor(r.name) } : r)),
        );
        setGbp(
          all
            .filter((r) => r.board === "analytics-gbp")
            .map((r) => r.data as GbpMonthRow)
            .filter((r) => !HIDDEN_GBP.some((re) => re.test(r.profile))),
        );
        setLoaded(true);
      });
  }, []);

  const weeks = useMemo(() => [...new Set(rows.map((r) => r.weekOf))].sort().reverse(), [rows]);
  const current = week ?? weeks[0] ?? null;
  const prevWeek = current ? weeks[weeks.indexOf(current) + 1] : undefined;

  const thisWeek = rows.filter((r) => r.weekOf === current);
  const lastWeekByAccount = new Map(rows.filter((r) => r.weekOf === prevWeek).map((r) => [r.accountId, r]));

  if (!loaded) return <p className="px-6 py-5 text-sm text-muted-foreground">Loading…</p>;
  if (failed) return <p className="px-6 py-5 text-sm text-rose-500">Couldn&apos;t load the stats. Reload to try again.</p>;
  if (!current) return <p className="px-6 py-5 text-sm text-muted-foreground">No snapshot yet. The first one saves on Monday morning.</p>;

  const weekEnd = thisWeek[0]?.weekEnd ?? current;
  const totals = thisWeek.reduce(
    (t, r) => ({
      impressions: t.impressions + r.impressions,
      engagements: t.engagements + engagements(r),
      posts: t.posts + r.posts,
      followers: t.followers + (r.newFollowers ?? 0),
    }),
    { impressions: 0, engagements: 0, posts: 0, followers: 0 },
  );

  return (
    <div className="px-4 sm:px-6 py-5 space-y-6 max-w-5xl">
      <Trends rows={rows} />

      <div className="flex flex-wrap items-center gap-2">
        {weeks.slice(0, 8).map((w) => (
          <button
            key={w}
            onClick={() => setWeek(w)}
            className={cn(
              "px-3 py-1.5 rounded-md text-xs border border-border",
              w === current ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
            )}
          >
            Week of {fmtDay(w)}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {(
          [
            ["Impressions", totals.impressions],
            ["Engagements", totals.engagements],
            ["Posts", totals.posts],
            ["New followers", totals.followers],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="rounded-lg border border-border p-3">
            <div className="text-xs text-muted-foreground">{label}</div>
            <div className="text-xl font-semibold tabular-nums">{value.toLocaleString()}</div>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground -mt-3">
        {fmtDay(current)} to {fmtDay(weekEnd)}, all tracked accounts
      </p>

      {BRANDS.map((brand) => {
        const list = thisWeek.filter((r) => r.brand === brand).sort((a, b) => b.impressions - a.impressions);
        if (!list.length) return null;
        return (
          <section key={brand} className="space-y-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <span className={cn("h-2 w-2 rounded-full", brandDot(brand))} />
              {brand}
            </h2>
            <div className="divide-y divide-border rounded-lg border border-border">
              {list.map((r) => {
                const prev = lastWeekByAccount.get(r.accountId);
                const top = r.topPosts[0];
                return (
                  <div key={r.accountId} className="p-3 space-y-2">
                    <div className="flex items-baseline justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate">{r.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {PLATFORM_LABEL[r.platform] ?? r.platform}
                          {r.type === "page" ? " page" : ""}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-lg font-semibold tabular-nums">{r.impressions.toLocaleString()}</div>
                        <div className="text-xs">
                          <Delta value={change(r.impressions, prev?.impressions, r.change.impressions)} /> impressions
                        </div>
                      </div>
                    </div>
                    <div className="grid grid-cols-4 gap-2 text-xs">
                      <Stat label="Reach" value={r.reach} prev={prev?.reach ?? undefined} ghl={r.change.reach} />
                      {/* GHL's own engagement change still counts its link comments, so only our saved weeks compare. */}
                      <Stat label="Engagements" value={engagements(r)} prev={prev ? engagements(prev) : undefined} ghl={null} />
                      <Stat label="Posts" value={r.posts} prev={prev?.posts} ghl={r.change.posts} />
                      <Stat label="New followers" value={r.newFollowers} prev={prev?.newFollowers ?? undefined} ghl={null} />
                    </div>
                    {top && (top.likes > 0 || top.comments > 0 || (top.engagements ?? 0) > 0) && (
                      <div className="text-xs text-muted-foreground truncate">
                        Top post:{" "}
                        {top.link ? (
                          <a href={top.link} target="_blank" rel="noreferrer" className="underline hover:text-foreground">
                            {top.text || `post of ${fmtDay(top.publishedAt.slice(0, 10))}`}
                          </a>
                        ) : (
                          top.text
                        )}{" "}
                        ·{" "}
                        {top.engagements !== undefined
                          ? `${top.engagements} engagements · ${top.impressions ?? 0} impressions`
                          : `${top.likes} likes · ${top.comments} comments`}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}

      <GbpSection rows={gbp} />

      <section className="space-y-1">
        <h2 className="text-sm font-semibold">Not tracked automatically</h2>
        {NOT_TRACKED.filter((t) => !(t.gbp && gbp.length) && !thisWeek.some(t.covered)).map((t) => (
          <p key={t.line} className="text-xs text-muted-foreground">
            {t.line}
          </p>
        ))}
      </section>
    </div>
  );
}

function prevMonth(month: string) {
  const [y, m] = month.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

function shortMonth(month: string) {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-AU", { month: "short", timeZone: "UTC" });
}

// Monthly, not weekly: Google only reports GBP numbers once a month, so this sits apart from the week buttons.
// Each profile shows its own latest month; the change compares with our saved previous month, else the email's %.
function GbpSection({ rows }: { rows: GbpMonthRow[] }) {
  if (!rows.length) return null;
  const profiles = [...new Set(rows.map((r) => r.profile))]
    .map((name) => rows.filter((r) => r.profile === name).sort((a, b) => b.month.localeCompare(a.month)))
    .sort((a, b) => Number(b[0].owner === "ClearScale") - Number(a[0].owner === "ClearScale") || (b[0].profileViews ?? 0) - (a[0].profileViews ?? 0));

  return (
    <section className="space-y-2">
      <h2 className="flex flex-wrap items-center gap-x-2 text-sm font-semibold">
        <span className="h-2 w-2 rounded-full bg-zinc-400" />
        Google Business Profiles
        <span className="w-full sm:w-auto font-normal text-xs text-muted-foreground">monthly, from Google&apos;s report emails</span>
      </h2>
      <div className="divide-y divide-border rounded-lg border border-border">
        {profiles.map((months) => {
          const r = months[0];
          const prev = months.find((m) => m.month === prevMonth(r.month));
          const ch = (k: keyof GbpMonthRow["change"]) =>
            r[k] === null ? null : change(r[k] as number, prev ? (prev[k] ?? undefined) : undefined, r.change[k]);
          return (
            <div key={r.profile} className="p-3 space-y-2">
              <div className="flex items-baseline justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-medium truncate">{r.profile}</div>
                  <div className="text-xs text-muted-foreground">
                    {r.monthLabel}
                    {r.owner ? ` · ${r.owner}` : ""}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-lg font-semibold tabular-nums">{(r.profileViews ?? 0).toLocaleString()}</div>
                  <div className="text-xs">
                    <Delta value={ch("profileViews")} /> profile views
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-4 gap-2 text-xs">
                <GbpStat label="Website visits" value={r.websiteVisits} delta={ch("websiteVisits")} />
                <GbpStat label="Calls" value={r.calls} delta={ch("calls")} />
                <GbpStat label="Chat clicks" value={r.chatClicks} delta={ch("chatClicks")} />
                <GbpStat label="Searches" value={r.searches} delta={ch("searches")} />
              </div>
              {months.length > 1 && (
                <div className="text-xs text-muted-foreground truncate">
                  Views:{" "}
                  {months
                    .slice(0, 6)
                    .map((m) => `${shortMonth(m.month)} ${m.profileViews ?? "–"}`)
                    .join(" · ")}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function GbpStat({ label, value, delta }: { label: string; value: number | null; delta: number | null }) {
  return (
    <div>
      <div className="text-muted-foreground">{label}</div>
      <div className="tabular-nums">
        {value === null ? "–" : value.toLocaleString()}{" "}
        {value !== null && delta !== null && delta !== 0 && (
          <span className="text-[10px]">
            <Delta value={delta} />
          </span>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, prev, ghl }: { label: string; value: number | null; prev: number | undefined; ghl: number | null }) {
  return (
    <div>
      <div className="text-muted-foreground">{label}</div>
      <div className="tabular-nums">
        {value === null ? "–" : value.toLocaleString()}{" "}
        {value !== null && (prev !== undefined || ghl !== null) && change(value, prev, ghl) !== 0 && (
          <span className="text-[10px]">
            <Delta value={change(value, prev, ghl)} />
          </span>
        )}
      </div>
    </div>
  );
}
