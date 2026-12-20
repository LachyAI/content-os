// Weekly snapshot of the social accounts connected to GHL's Social Planner (ClearScale sub-account).
// GHL's statistics endpoint only ever returns the last 7 days against the 7 before, with no date range,
// so each Monday's run is saved as its own row and the rows become the history.
// Rows live in board_cards, board "analytics", id `ghl-<weekOf>-<accountId>`: a re-run the same week overwrites.

const BASE = "https://services.leadconnectorhq.com";

export interface TopPost {
  text: string;
  link: string | null;
  publishedAt: string;
  likes: number;
  comments: number;
  shares: number;
  engagements?: number; // LinkedIn export: reactions + comments + reposts + clicks, not split
  impressions?: number;
}

export interface AnalyticsRow {
  source: "ghl" | "linkedin-export";
  weekOf: string; // Monday of the week covered, YYYY-MM-DD
  weekEnd: string; // Sunday, YYYY-MM-DD
  capturedAt: string;
  accountId: string;
  platform: string;
  type: string;
  name: string;
  brand: "ClearScale" | "LachlanCB" | "ACoS IQ" | "The 20% Vault";
  impressions: number;
  reach: number | null;
  likes: number;
  comments: number;
  shares: number;
  engagements: number; // GHL: likes + comments + shares. LinkedIn export: LinkedIn's own engagement count
  posts: number;
  newFollowers: number | null;
  change: { impressions: number | null; reach: number | null; posts: number | null; engagement: number | null };
  dailyImpressions: number[];
  topPosts: TopPost[];
}

interface GhlAccount {
  id: string;
  profileId: string;
  name: string;
  platform: string;
  type: string;
  isExpired: boolean;
  deleted: boolean;
  hasStatisticsPermissions?: boolean;
}

interface GhlPost {
  accountId: string;
  summary?: string;
  previewLink?: string;
  publishedAt?: string;
  displayDate?: string;
  followUpComment?: string;
  insights?: { like?: number; comment?: number; share?: number };
}

type Platforms<T> = Record<string, T>;
interface GhlStats {
  totals?: { likes?: number; comments?: number; posts?: number };
  breakdowns?: {
    posts?: { total?: number; totalChange?: number | string };
    impressions?: { total?: number; totalChange?: number | string };
    reach?: { total?: number; totalChange?: number | string };
    engagement?: Platforms<{ likes?: number; comments?: number; shares?: number; change?: number | string }>;
  };
  platformTotals?: {
    impressions?: Platforms<{ total?: number; series?: number[] }>;
    followers?: Platforms<{ total?: number }>;
  };
}

export function brandFor(name: string): AnalyticsRow["brand"] {
  if (/acos/i.test(name)) return "ACoS IQ";
  if (/vault|20percent/i.test(name)) return "The 20% Vault";
  if (/clearscale/i.test(name)) return "ClearScale";
  return "LachlanCB";
}

// Monday-to-Sunday week that ended yesterday when run on a Monday (GHL's 7 days end the day before the call).
export function lastFullWeek(now = new Date()) {
  const day = (d: Date) => d.toISOString().slice(0, 10);
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1));
  const start = new Date(end.getTime() - 6 * 86400e3);
  return { weekOf: day(start), weekEnd: day(end), from: `${day(start)}T00:00:00Z`, to: `${day(end)}T23:59:59Z` };
}

// Skipped: expired tokens, accounts GHL can't read stats for, and LinkedIn personal profiles
// (GHL only reads LinkedIn pages; the personal profile comes from the LinkedIn export script instead).
export function skipReason(a: GhlAccount): string | null {
  if (a.deleted) return "deleted";
  if (a.isExpired) return "token expired";
  if (a.hasStatisticsPermissions === false) return "no statistics permission in GHL";
  if (a.platform === "linkedin" && a.type === "profile") return "GHL reads LinkedIn pages only";
  return null;
}

const num = (v: unknown) => (typeof v === "number" ? v : Number(v ?? 0)) || 0;
const pct = (v: unknown) => (v === undefined || v === null || v === "" ? null : Math.round(Number(v) * 10) / 10);

// GHL throws the odd 503 "upstream connect error" (seen 2026-11-23), so 429 and 5xx get two retries.
async function ghl<T>(path: string, init?: RequestInit): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`${BASE}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${process.env.GHL_API_KEY}`,
        Version: "2021-07-28",
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      cache: "no-store",
    });
    if (res.ok) return (await res.json()) as T;
    if (attempt < 3 && (res.status === 429 || res.status >= 500)) {
      await new Promise((r) => setTimeout(r, attempt * 3000));
      continue;
    }
    throw new Error(`GHL ${path.split("?")[0]} -> HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
  }
}

export async function buildGhlSnapshot(now = new Date()) {
  const loc = process.env.GHL_LOCATION_ID;
  if (!process.env.GHL_API_KEY || !loc) throw new Error("GHL_API_KEY or GHL_LOCATION_ID missing");
  const week = lastFullWeek(now);
  const capturedAt = now.toISOString();

  const { results } = await ghl<{ results: { accounts: GhlAccount[] } }>(`/social-media-posting/${loc}/accounts`);
  const rows: AnalyticsRow[] = [];
  const skipped: { name: string; platform: string; reason: string }[] = [];

  for (const a of results.accounts) {
    const reason = skipReason(a);
    if (reason) {
      skipped.push({ name: a.name, platform: a.platform, reason });
      continue;
    }
    try {
      rows.push(await accountRow(loc, a, week, capturedAt));
    } catch (e) {
      skipped.push({ name: a.name, platform: a.platform, reason: `error: ${(e as Error).message.slice(0, 150)}` });
    }
  }
  return { week, rows, skipped };
}

async function accountRow(
  loc: string,
  a: GhlAccount,
  week: ReturnType<typeof lastFullWeek>,
  capturedAt: string,
): Promise<AnalyticsRow> {
  const stats = (
    await ghl<{ results: GhlStats }>(`/social-media-posting/statistics?locationId=${loc}`, {
      method: "POST",
      body: JSON.stringify({ profileIds: [a.profileId] }),
    })
  ).results;
  const postsRes = await ghl<{ results?: { posts?: GhlPost[] } }>(`/social-media-posting/${loc}/posts/list`, {
    method: "POST",
    body: JSON.stringify({
      type: "published",
      accounts: a.id,
      skip: "0",
      limit: "50",
      fromDate: week.from,
      toDate: week.to,
      includeUsers: "false",
    }),
  });
  const posts = (postsRes.results?.posts ?? []).filter((p) => p.accountId === a.id);

  // GHL's own follow-up link comment counts as a comment on Facebook and LinkedIn; take it back out.
  const ownComment = (p: GhlPost) => (p.followUpComment && num(p.insights?.comment) > 0 ? 1 : 0);
  const topPosts: TopPost[] = posts
    .map((p) => ({
      text: (p.summary ?? "").replace(/\s+/g, " ").trim().slice(0, 120),
      link: p.previewLink ?? null,
      publishedAt: p.publishedAt ?? p.displayDate ?? "",
      likes: num(p.insights?.like),
      comments: num(p.insights?.comment) - ownComment(p),
      shares: num(p.insights?.share),
    }))
    .sort((x, y) => y.likes + y.comments * 2 + y.shares * 3 - (x.likes + x.comments * 2 + x.shares * 3))
    .slice(0, 3);

  const eng = stats.breakdowns?.engagement?.[a.platform];
  const imp = stats.platformTotals?.impressions?.[a.platform];
  const likes = num(eng?.likes ?? stats.totals?.likes);
  // The account total counts GHL's link comment even where the post's own insights don't (LinkedIn pages),
  // so every post with a follow-up comment takes one off.
  const comments = Math.max(0, num(eng?.comments ?? stats.totals?.comments) - posts.filter((p) => p.followUpComment).length);
  const shares = num(eng?.shares);
  return {
    source: "ghl",
    weekOf: week.weekOf,
    weekEnd: week.weekEnd,
    capturedAt,
    accountId: a.id,
    platform: a.platform,
    type: a.type,
    name: a.name,
    brand: brandFor(a.name),
    impressions: num(stats.breakdowns?.impressions?.total),
    reach: num(stats.breakdowns?.reach?.total),
    likes,
    comments,
    shares,
    engagements: likes + comments + shares,
    // Threads reports 0 posts in the stats even when posts/list has them, so take the larger count.
    posts: Math.max(num(stats.breakdowns?.posts?.total), posts.length),
    newFollowers: stats.platformTotals?.followers?.[a.platform]?.total ?? null,
    change: {
      impressions: pct(stats.breakdowns?.impressions?.totalChange),
      reach: pct(stats.breakdowns?.reach?.totalChange),
      posts: pct(stats.breakdowns?.posts?.totalChange),
      engagement: pct(eng?.change),
    },
    dailyImpressions: imp?.series ?? [],
    topPosts,
  };
}

// Writes rows with the anon key, the same way the browser and content-os-sync.mjs write board_cards.
export async function saveAnalyticsRows(rows: AnalyticsRow[]) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Supabase env missing");
  if (!rows.length) return 0;
  const res = await fetch(`${url}/rest/v1/board_cards?on_conflict=id`, {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify(
      rows.map((r) => ({ id: `${r.source}-${r.weekOf}-${r.accountId}`, board: "analytics", data: r })),
    ),
  });
  if (!res.ok) throw new Error(`Supabase upsert -> HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
  return rows.length;
}
