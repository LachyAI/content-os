'use client'

import { useEffect, useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { brandDot } from "@/lib/use-queue-posts";
import { cn } from "@/lib/utils";
import type { PostRow } from "@/lib/ghl-posts";
import { brandFor } from "@/lib/ghl-analytics";
import {
  MATURE_H,
  buildAccounts,
  fmtDate,
  lengthOf,
  median,
  patternSets,
  timeOfDay,
  value,
  type Account,
  type Post,
} from "@/lib/post-scores";

const BAR = "#338ced"; // the one series hue, as on My Stats

export function PostsClient() {
  const [rows, setRows] = useState<PostRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    supabase
      .from("board_cards")
      .select("data")
      .eq("board", "analytics-posts")
      .then(({ data, error }) => {
        if (error) setFailed(true);
        setRows(
          ((data ?? []) as { data: PostRow }[])
            .map((r) => r.data)
            .map((r) => (r.source === "ghl" ? { ...r, brand: brandFor(r.accountName) } : r)),
        );
        setLoaded(true);
      });
  }, []);

  const accounts = useMemo(() => buildAccounts(rows, now), [rows, now]);
  const ranked = accounts.filter((a) => a.numbered > 0);
  const blind = accounts.filter((a) => a.numbered === 0);
  const account = ranked.find((a) => a.id === picked) ?? ranked[0];

  if (!loaded) return <p className="px-6 py-5 text-sm text-muted-foreground">Loading…</p>;
  if (failed) return <p className="px-6 py-5 text-sm text-rose-500">Couldn&apos;t load the posts. Reload to try again.</p>;
  if (!account) return <p className="px-6 py-5 text-sm text-muted-foreground">No posts saved yet. They save with Monday&apos;s stats run.</p>;

  return (
    <div className="px-4 sm:px-6 py-5 space-y-6 max-w-5xl">
      <div className="flex flex-wrap gap-2">
        {ranked.map((a) => (
          <button
            key={a.id}
            onClick={() => setPicked(a.id)}
            className={cn(
              "flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs border border-border",
              a.id === account.id ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <span className={cn("h-2 w-2 rounded-full", brandDot(a.brand))} />
            {a.name} · {a.sub}
          </button>
        ))}
      </div>
      <AccountView key={account.id} a={account} />
      {blind.length > 0 && (
        <p className="text-xs text-muted-foreground">
          No per-post numbers from GHL for {blind.map((a) => `${a.name} (${a.sub})`).join(", ")}. Their posts are saved for format
          and timing only.
        </p>
      )}
    </div>
  );
}

function AccountView({ a }: { a: Account }) {
  const [order, setOrder] = useState<"best" | "newest">("best");
  const [all, setAll] = useState(false);
  const unit = a.metric;
  const numbered = a.posts.filter((p) => value(p, a.metric) !== null);
  const mature = numbered.filter((p) => p.ageH >= MATURE_H);
  const fresh = numbered.length - mature.length;
  const waiting = a.posts.filter((p) => value(p, a.metric) === null);
  const vals = mature.map((p) => value(p, a.metric)!);
  const med = median(vals);
  const top = Math.max(0, ...vals);
  const byBest = [...mature].sort((x, y) => value(y, a.metric)! - value(x, a.metric)! || Date.parse(y.publishedAt) - Date.parse(x.publishedAt));
  const working = byBest.filter((p) => value(p, a.metric)! > med).slice(0, 5);
  const notWorking = [...byBest].reverse().filter((p) => !working.includes(p)).slice(0, 5);

  const list = order === "best" ? byBest : [...a.posts].reverse();
  const shown = all ? list : list.slice(0, 20);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {(
          [
            ["Posts ranked", mature.length.toLocaleString()],
            [`Typical ${unit}`, med.toLocaleString(undefined, { maximumFractionDigits: 1 })],
            [`Best post`, top.toLocaleString()],
            ["Posts with 0", vals.filter((v) => v === 0).length.toLocaleString()],
          ] as const
        ).map(([label, v]) => (
          <div key={label} className="rounded-lg border border-border p-3">
            <div className="text-xs text-muted-foreground">{label}</div>
            <div className="text-xl font-semibold tabular-nums">{v}</div>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground -mt-3">
        Ranked by {unit}, the median post is &ldquo;typical&rdquo;. Posts under 3 days old sit out ({fresh} now)
        {waiting.length > 0 && a.metric === "impressions"
          ? `. ${waiting.length} newer LinkedIn posts get their numbers at the next LinkedIn pull`
          : ""}
        {mature.length < 30 ? `. Only ${mature.length} posts so far: read the patterns as early signs, one post can swing them` : ""}.
      </p>

      {top === 0 ? (
        <p className="rounded-lg border border-border p-3 text-sm">
          Every post on this account has 0 {unit}. There is nothing to rank yet: no format or time is working here.
        </p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <PostList title="Working" note={`above the typical ${med.toLocaleString(undefined, { maximumFractionDigits: 1 })}`} posts={working} a={a} med={med} />
          <PostList title="Not working" note="the bottom of this account" posts={notWorking} a={a} med={med} />
        </div>
      )}

      {top > 0 && <Patterns posts={mature} a={a} med={med} />}

      <section className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold mr-2">Every post</h2>
          {(["best", "newest"] as const).map((o) => (
            <button
              key={o}
              onClick={() => setOrder(o)}
              className={cn(
                "px-3 py-1.5 rounded-md text-xs border border-border",
                o === order ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {o === "best" ? "Best first" : "Newest first"}
            </button>
          ))}
        </div>
        <div className="divide-y divide-border rounded-lg border border-border">
          {shown.map((p) => (
            <PostLine key={p.key} p={p} a={a} med={med} />
          ))}
        </div>
        {!all && list.length > shown.length && (
          <button onClick={() => setAll(true)} className="text-xs text-muted-foreground underline hover:text-foreground">
            Show all {list.length}
          </button>
        )}
      </section>
    </div>
  );
}

function PostList({ title, note, posts, a, med }: { title: string; note: string; posts: Post[]; a: Account; med: number }) {
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-semibold">
        {title} <span className="font-normal text-xs text-muted-foreground">{note}</span>
      </h2>
      <div className="divide-y divide-border rounded-lg border border-border">
        {posts.length ? (
          posts.map((p) => <PostLine key={p.key} p={p} a={a} med={med} />)
        ) : (
          <p className="p-3 text-xs text-muted-foreground">None yet.</p>
        )}
      </div>
    </section>
  );
}

function times(v: number, med: number) {
  if (med === 0) return v > 0 ? "above a typical 0" : "";
  return `${(Math.round((v / med) * 10) / 10).toLocaleString()}× typical`;
}

function PostLine({ p, a, med }: { p: Post; a: Account; med: number }) {
  const v = value(p, a.metric);
  const tags = [p.format, lengthOf(p), p.hour === null ? null : timeOfDay(p.hour).split(" (")[0].toLowerCase()].filter(Boolean);
  return (
    <div className="p-3 flex items-start justify-between gap-3">
      <div className="min-w-0 space-y-1">
        <div className="text-sm truncate">{p.firstLine || <span className="text-muted-foreground">(text not in GHL)</span>}</div>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
          <span>{fmtDate(p)}</span>
          {tags.map((t) => (
            <span key={t} className="rounded border border-border px-1.5 py-0.5">
              {t}
            </span>
          ))}
          {p.ageH < MATURE_H && <span className="rounded border border-border px-1.5 py-0.5">too new to rank</span>}
          {p.link && (
            <a href={p.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 underline hover:text-foreground">
              open <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      </div>
      <div className="text-right shrink-0 tabular-nums">
        <div className="text-sm font-semibold">{v === null ? "–" : v.toLocaleString()}</div>
        <div className="text-[11px] text-muted-foreground">{v === null ? "no numbers yet" : p.ageH < MATURE_H ? a.metric : times(v, med)}</div>
      </div>
    </div>
  );
}

function Patterns({ posts, a, med }: { posts: Post[]; a: Account; med: number }) {
  const sets = patternSets(posts, a.metric);

  if (!sets.length) return null;
  const max = Math.max(1, ...sets.flatMap((s) => s.groups.map((g) => g.med)));

  return (
    <section className="space-y-2">
      <h2 className="text-sm font-semibold">
        Patterns <span className="font-normal text-xs text-muted-foreground">typical {a.metric} per group, against this account&apos;s typical post</span>
      </h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {sets.map((s) => (
          <div key={s.title} className="rounded-lg border border-border p-3 space-y-2">
            <div className="text-xs font-medium">{s.title}</div>
            {s.groups.map((g) => (
              <div key={g.label} className={cn("space-y-1", g.n < 3 && "opacity-60")}>
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="truncate">{g.label}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">
                    {g.med.toLocaleString(undefined, { maximumFractionDigits: 1 })} · {g.n} post{g.n === 1 ? "" : "s"}
                    {g.n < 3 ? " (too few)" : med > 0 ? ` · ${times(g.med, med)}` : ""}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-muted">
                  <div className="h-2 rounded-full" style={{ width: `${Math.max(2, (g.med / max) * 100)}%`, background: BAR }} />
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
