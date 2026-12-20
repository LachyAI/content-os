// One row per published post, for the "What's working" scoreboard (app/posts).
// GHL's posts/list returns each published post with its lifetime likes, comments and shares, but no views,
// and nothing at all for LinkedIn posts or Google Business posts. LinkedIn personal numbers come from
// scripts/linkedin/analytics-export.mjs (source "linkedin-export") and are matched to these rows by day.
// Rows live in board_cards, board "analytics-posts", id `post-<accountId>-<postId>`: a re-run refreshes the counts.

import { brandFor, type AnalyticsRow } from "./ghl-analytics";

const BASE = "https://services.leadconnectorhq.com";
const TZ_OFFSET_H = 7; // Chiang Mai, where Lachy reads the posting hour

export type PostFormat = "text" | "photo" | "card" | "photo set" | "video";

export interface PostRow {
  source: "ghl" | "linkedin-export";
  postId: string;
  accountId: string;
  accountName: string;
  platform: string;
  type: string;
  brand: AnalyticsRow["brand"];
  publishedAt: string; // ISO; linkedin-export rows carry the day only
  localDate: string; // YYYY-MM-DD, Chiang Mai
  hour: number | null; // 0-23, Chiang Mai; null when the source gives the day only
  weekday: number; // 0 Sunday … 6 Saturday
  text: string;
  firstLine: string;
  chars: number;
  format: PostFormat | null;
  images: number;
  linkInText: boolean;
  linkInComment: boolean;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  engagements: number | null; // null = this platform gives no per-post numbers
  impressions: number | null;
  link: string | null;
  updatedAt: string;
}

interface GhlAccount {
  id: string;
  name: string;
  platform: string;
  type: string;
  deleted: boolean;
}

interface GhlPost {
  _id: string;
  postId?: string;
  accountId: string;
  platform?: string;
  summary?: string;
  previewLink?: string;
  publishedAt?: string;
  displayDate?: string;
  followUpComment?: string;
  media?: { url?: string; type?: string }[];
  insights?: { like?: number; comment?: number; share?: number };
}

// GHL reads no per-post insights for these, so their likes come back 0 whatever happened (checked 2026-12-20:
// 0 of 116 LinkedIn and Google posts carried a number). They keep their rows for format and timing only.
const NO_POST_INSIGHTS = new Set(["linkedin", "google"]);

const num = (v: unknown) => (typeof v === "number" ? v : Number(v ?? 0)) || 0;
const URL_RE = /https?:\/\/\S+/i;

export function localParts(iso: string) {
  const t = new Date(Date.parse(iso) + TZ_OFFSET_H * 3600e3);
  return { localDate: t.toISOString().slice(0, 10), hour: t.getUTCHours(), weekday: t.getUTCDay() };
}

// Designed cards are the PNGs rendered into cdn.opscorescale.com/social/; real photos come in as JPEGs.
export function formatOf(media: GhlPost["media"]): { format: PostFormat; images: number } {
  const list = media ?? [];
  if (!list.length) return { format: "text", images: 0 };
  if (list.some((m) => (m.type ?? "").startsWith("video"))) return { format: "video", images: list.length };
  if (list.length > 1) return { format: "photo set", images: list.length };
  const m = list[0];
  const card = (m.type ?? "").includes("png") || /\/social\//.test(m.url ?? "");
  return { format: card && !(m.type ?? "").includes("jpeg") ? "card" : "photo", images: 1 };
}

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

export async function buildPostRows(days: number, now = new Date()): Promise<PostRow[]> {
  const loc = process.env.GHL_LOCATION_ID;
  if (!process.env.GHL_API_KEY || !loc) throw new Error("GHL_API_KEY or GHL_LOCATION_ID missing");
  const { results } = await ghl<{ results: { accounts: GhlAccount[] } }>(`/social-media-posting/${loc}/accounts`);
  const accounts = new Map(results.accounts.filter((a) => !a.deleted).map((a) => [a.id, a]));

  const from = new Date(now.getTime() - days * 86400e3).toISOString();
  const posts: GhlPost[] = [];
  for (let skip = 0; skip < 5000; skip += 50) {
    const page = await ghl<{ results?: { posts?: GhlPost[] } }>(`/social-media-posting/${loc}/posts/list`, {
      method: "POST",
      body: JSON.stringify({
        type: "published",
        skip: String(skip),
        limit: "50",
        fromDate: from,
        toDate: now.toISOString(),
        includeUsers: "false",
      }),
    });
    const got = page.results?.posts ?? [];
    posts.push(...got);
    if (got.length < 50) break;
  }

  const updatedAt = now.toISOString();
  const rows: PostRow[] = [];
  for (const p of posts) {
    const a = accounts.get(p.accountId);
    const publishedAt = p.publishedAt ?? p.displayDate;
    if (!a || !publishedAt) continue;
    const text = (p.summary ?? "").trim();
    const { format, images } = formatOf(p.media);
    const readable = !NO_POST_INSIGHTS.has(a.platform);
    // GHL's own follow-up link comment counts as a comment on Facebook; take it back out.
    const own = p.followUpComment && num(p.insights?.comment) > 0 ? 1 : 0;
    const likes = readable ? num(p.insights?.like) : null;
    const comments = readable ? Math.max(0, num(p.insights?.comment) - own) : null;
    const shares = readable ? num(p.insights?.share) : null;
    rows.push({
      source: "ghl",
      postId: p.postId ?? p._id,
      accountId: a.id,
      accountName: a.name,
      platform: a.platform,
      type: a.type,
      brand: brandFor(a.name),
      publishedAt,
      ...localParts(publishedAt),
      text: text.slice(0, 2000),
      firstLine: (text.split(/\n/).find((l) => l.trim()) ?? "").trim().slice(0, 140),
      chars: text.length,
      format,
      images,
      linkInText: URL_RE.test(text),
      linkInComment: URL_RE.test(p.followUpComment ?? ""),
      likes,
      comments,
      shares,
      engagements: readable ? (likes ?? 0) + (comments ?? 0) + (shares ?? 0) : null,
      impressions: null,
      link: p.previewLink ?? null,
      updatedAt,
    });
  }
  return rows;
}

// Same write path as saveAnalyticsRows: the anon key, upsert on id.
export async function savePostRows(rows: PostRow[]) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Supabase env missing");
  for (let i = 0; i < rows.length; i += 200) {
    const res = await fetch(`${url}/rest/v1/board_cards?on_conflict=id`, {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify(
        rows.slice(i, i + 200).map((r) => ({ id: `post-${r.accountId}-${r.postId}`, board: "analytics-posts", data: r })),
      ),
    });
    if (!res.ok) throw new Error(`Supabase upsert -> HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
  }
  return rows.length;
}
