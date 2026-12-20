// Scoring for the "What's working" page (app/posts): pure, so scripts can run it on the saved rows too.
import type { PostRow } from "./ghl-posts";

// Posts keep collecting for days (LinkedIn gets most of its reach by day 3), so younger posts sit out the ranking.
export const MATURE_H = 72;
export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const PLATFORM_LABEL: Record<string, string> = {
  instagram: "Instagram",
  threads: "Threads",
  facebook: "Facebook",
  linkedin: "LinkedIn",
  google: "Google Business",
  youtube: "YouTube",
};

export interface Post extends PostRow {
  key: string;
  matched: boolean;
  ageH: number;
  gapH: number | null;
  postsThatDay: number;
}

export interface Account {
  id: string;
  name: string;
  sub: string;
  brand: string;
  posts: Post[];
  metric: "impressions" | "engagements";
  numbered: number;
}

export const value = (p: Post, m: Account["metric"]) => p[m];

export function median(xs: number[]) {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export function fmtDate(p: Post) {
  return new Date(`${p.localDate}T00:00:00Z`).toLocaleDateString("en-AU", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

export function timeOfDay(h: number) {
  if (h >= 5 && h < 12) return "Morning (5am to noon)";
  if (h >= 12 && h < 17) return "Afternoon (noon to 5pm)";
  if (h >= 17 && h < 22) return "Evening (5pm to 10pm)";
  return "Night (10pm to 5am)";
}

export const lengthOf = (p: Post) =>
  p.source === "linkedin-export" && !p.matched ? null : p.chars < 100 ? "Under 100 characters" : p.chars <= 500 ? "100 to 500 characters" : "Over 500 characters";

// The tags a post can be compared on, all read from the post itself (format, length, link, timing).
// Hand tags (hook type, image type, angle) come later, from the batch that made the post.
export const PATTERNS: { title: string; of: (p: Post) => string | null }[] = [
  { title: "Format", of: (p) => p.format },
  { title: "Caption length", of: lengthOf },
  {
    title: "Link",
    of: (p) =>
      p.source === "linkedin-export" && !p.matched ? null : p.linkInText ? "Link in the post" : p.linkInComment ? "Link in the first comment" : "No link",
  },
  { title: "Time posted (Chiang Mai)", of: (p) => (p.hour === null ? null : timeOfDay(p.hour)) },
  { title: "Day", of: (p) => DAYS[p.weekday] },
  { title: "Posts on the same day", of: (p) => (p.postsThatDay > 1 ? "2 or more that day" : "Only post that day") },
  { title: "Gap since the last post", of: (p) => (p.gapH === null ? null : p.gapH < 24 ? "Under 24 hours" : "24 hours or more") },
];

// GHL holds the text and timing of LinkedIn personal posts but no numbers; the LinkedIn export holds the numbers
// but no text. They share no id (share vs activity urn), so a day with exactly one GHL post takes the export's numbers.
export function buildAccounts(rows: PostRow[], now: number): Account[] {
  const ghl: Post[] = rows
    .filter((r) => r.source === "ghl")
    .map((r) => ({ ...r, key: `${r.accountId}-${r.postId}`, matched: false, ageH: 0, gapH: null, postsThatDay: 1 }));
  const liAccount = ghl.find((p) => p.platform === "linkedin" && p.type === "profile")?.accountId ?? "linkedin-personal";
  const byDay = new Map<string, Post[]>();
  for (const p of ghl.filter((p) => p.accountId === liAccount)) byDay.set(p.localDate, [...(byDay.get(p.localDate) ?? []), p]);

  const extra: Post[] = [];
  for (const e of rows.filter((r) => r.source === "linkedin-export")) {
    const same = byDay.get(e.localDate) ?? [];
    if (same.length === 1 && !same[0].matched) {
      Object.assign(same[0], { engagements: e.engagements, impressions: e.impressions, link: e.link ?? same[0].link, matched: true });
      continue;
    }
    extra.push({
      ...e,
      accountId: liAccount,
      key: `export-${e.postId}`,
      firstLine: same.length > 1 ? `One of ${same.length} posts that day` : "",
      matched: false,
      ageH: 0,
      gapH: null,
      postsThatDay: 1,
    });
  }

  const groups = new Map<string, Post[]>();
  for (const p of [...ghl, ...extra]) groups.set(p.accountId, [...(groups.get(p.accountId) ?? []), p]);

  return [...groups.values()]
    .map((posts) => {
      const ms = (p: Post) => Date.parse(p.hour === null ? `${p.publishedAt.slice(0, 10)}T12:00:00Z` : p.publishedAt);
      posts.sort((a, b) => ms(a) - ms(b));
      const perDay = new Map<string, number>();
      for (const p of posts) perDay.set(p.localDate, (perDay.get(p.localDate) ?? 0) + 1);
      posts.forEach((p, i) => {
        p.ageH = (now - ms(p)) / 3600e3;
        p.gapH = i ? (ms(p) - ms(posts[i - 1])) / 3600e3 : null;
        p.postsThatDay = perDay.get(p.localDate) ?? 1;
      });
      const withEng = posts.filter((p) => p.engagements !== null).length;
      const withImp = posts.filter((p) => p.impressions !== null).length;
      const metric: Account["metric"] = withImp > 0 && withImp >= withEng / 2 ? "impressions" : "engagements";
      const ghlRow = posts.find((p) => p.source === "ghl") ?? posts[0];
      return {
        id: ghlRow.accountId,
        name: ghlRow.accountName,
        sub: `${PLATFORM_LABEL[ghlRow.platform] ?? ghlRow.platform}${ghlRow.type === "page" ? " page" : ""}`,
        brand: ghlRow.brand,
        posts,
        metric,
        numbered: posts.filter((p) => value(p, metric) !== null).length,
      };
    })
    .sort((a, b) => b.numbered - a.numbered);
}

// Each pattern's groups with the typical value per group; a pattern needs 2+ groups to compare.
export function patternSets(posts: Post[], metric: Account["metric"]) {
  return PATTERNS.map((pat) => {
    const by = new Map<string, number[]>();
    for (const p of posts) {
      const k = pat.of(p);
      const v = value(p, metric);
      if (k === null || v === null) continue;
      by.set(k, [...(by.get(k) ?? []), v]);
    }
    const groups = [...by.entries()].map(([label, vs]) => ({ label, n: vs.length, med: median(vs) })).sort((x, y) => y.med - x.med);
    return { title: pat.title, groups };
  }).filter((s) => s.groups.length >= 2);
}
