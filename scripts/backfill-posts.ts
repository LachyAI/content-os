// Fill the "analytics-posts" board from GHL by hand: npx -y tsx scripts/backfill-posts.ts [days] [--dry]
// The Monday cron refreshes the last 60 days; this reaches further back. Keys are read into the
// environment here and never printed: Supabase from .env.prod, GHL from ~/.claude-secrets/secrets.env.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { buildPostRows, savePostRows } from "../lib/ghl-posts";

function load(file: string, keys: RegExp) {
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && keys.test(m[1]) && !process.env[m[1]])
      process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "").replace(/\\n/g, "").trim();
  }
}

load(join(__dirname, "..", ".env.prod"), /^NEXT_PUBLIC_SUPABASE_/);
load(join(homedir(), ".claude-secrets", "secrets.env"), /^GHL_API_KEY$/);
process.env.GHL_LOCATION_ID ??= "tx7kKvyK0kCdUCYvzl3B";

const days = Number(process.argv.find((a) => /^\d+$/.test(a)) ?? 120);
const dry = process.argv.includes("--dry");

async function main() {
  const rows = await buildPostRows(days);
  const by: Record<string, { posts: number; withNumbers: number; engagements: number }> = {};
  for (const r of rows) {
    const k = `${r.platform}/${r.accountName}`;
    by[k] ??= { posts: 0, withNumbers: 0, engagements: 0 };
    by[k].posts++;
    if (r.engagements !== null) {
      by[k].withNumbers++;
      by[k].engagements += r.engagements;
    }
  }
  console.table(by);
  console.log(dry ? `Dry run: ${rows.length} rows, nothing saved` : `Saved ${await savePostRows(rows)} rows (last ${days} days)`);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
