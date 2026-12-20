// Every brand and the accounts it posts to, for the "Brands & accounts" page.
// Source of truth for what each account is for: knowledge/operational/socials-playbook.md and
// content-creation.md (the batches). Update this file when either changes. Live reach comes from the
// "analytics" board (My Stats), matched by `stats` = the platform + account name the Monday run saves.

export type ChannelStatus = "active" | "trust" | "mirror" | "waiting" | "paused" | "parked" | "idle";

export interface Channel {
  platform: string;
  handle: string;
  url?: string;
  posts: string; // what it posts
  madeBy: string; // which batch or process makes it
  status: ChannelStatus;
  note?: string;
  stats?: { platform: string; name: string };
  pulse?: boolean; // one of the pulse lanes (2026-12-20)
}

export interface BrandGroup {
  name: string;
  dot: string; // tailwind bg class
  who: string; // who it is for
  channels: Channel[];
}

export const STATUS_LABEL: Record<ChannelStatus, string> = {
  active: "Active",
  trust: "Trust-only",
  mirror: "Mirror",
  waiting: "Waiting",
  paused: "Paused",
  parked: "Parked",
  idle: "Not posted to",
};

export const BRANDS: BrandGroup[] = [
  {
    name: "LachlanCB",
    dot: "bg-sky-400",
    who: "Agency owners and founders: AI systems, Growth Operator",
    channels: [
      {
        platform: "LinkedIn",
        handle: "Lachlan Coleman-Barrett (personal)",
        posts: "Lifestyle photo posts, remix posts, text posts",
        madeBy: "Batch 1, every 2 weeks",
        status: "active",
        note: "Pulse lane: 2 of about 5 posts a week follow a winning small-account skeleton",
        stats: { platform: "linkedin", name: "Lachlan Coleman-Barrett" },
        pulse: true,
      },
      {
        platform: "X",
        handle: "@LachlanCDB",
        url: "https://x.com/LachlanCDB",
        posts: "One X post for each LinkedIn post, cut to fit",
        madeBy: "Batch 1, with LinkedIn",
        status: "mirror",
      },
      {
        platform: "Blog",
        handle: "lachlancb.me",
        url: "https://lachlancb.me",
        posts: "4 long posts a month, one of them a /reviews/ page",
        madeBy: "Batch 3, monthly",
        status: "active",
        note: "Only /reviews/ pages earn search traffic",
      },
      {
        platform: "YouTube",
        handle: "@LachlanAI",
        url: "https://www.youtube.com/@LachlanAI",
        posts: "AI tools for agency owners",
        madeBy: "Nothing yet",
        status: "parked",
        note: "Parked 2 Nov. The likely restart, with LinkedIn",
        stats: { platform: "youtube", name: "LachlanCB-AI" },
      },
      {
        platform: "Instagram",
        handle: "lachlan.Ai",
        url: "https://www.instagram.com/lachlan.ai",
        posts: "Reels",
        madeBy: "Nothing",
        status: "paused",
        note: "Reels paused 2 Nov; on 27 Nov you said YouTube and LinkedIn only, no reels",
      },
      {
        platform: "TikTok",
        handle: "Same reels as lachlan.Ai",
        posts: "Reels",
        madeBy: "Nothing",
        status: "paused",
      },
    ],
  },
  {
    name: "Personal",
    dot: "bg-violet-400",
    who: "Friends and your own life",
    channels: [
      {
        platform: "Instagram",
        handle: "@lachlancbd",
        url: "https://www.instagram.com/lachlancbd",
        posts: "Photos only, a short caption, no hashtags",
        madeBy: "Batch 1, 2 a week",
        status: "active",
        note: "A friends account by design",
        stats: { platform: "instagram", name: "lachlancbd" },
      },
      {
        platform: "Threads",
        handle: "@lachlancbd",
        url: "https://www.threads.com/@lachlancbd",
        posts: "Copies every Instagram post automatically",
        madeBy: "Instagram",
        status: "mirror",
        note: "Your strongest reach, with no extra work",
        stats: { platform: "threads", name: "lachlancbd" },
      },
      {
        platform: "Facebook",
        handle: "lachlan.Ai.Cb (personal)",
        url: "https://www.facebook.com/lachlan.Ai.Cb",
        posts: "Personal posts, a lifestyle card, remix posts",
        madeBy: "Batch 1, every 2 weeks",
        status: "active",
        note: "Not in the stats yet",
      },
    ],
  },
  {
    name: "ClearScale",
    dot: "bg-orange-500",
    who: "Australian tradies: electricians and solar for SEO, contractors for outreach and ads",
    channels: [
      {
        platform: "Facebook page",
        handle: "ClearScale",
        posts: "Tip cards, blog shares, infographics",
        madeBy: "Batch 2, every 2 weeks",
        status: "trust",
        note: "Trust-only from the 4 Jan run, about 2 a week (decided 20 Dec). It is also the identity your solar Meta ads run from",
        stats: { platform: "facebook", name: "ClearScale" },
      },
      {
        platform: "Instagram",
        handle: "clearscaleau",
        url: "https://www.instagram.com/clearscaleau",
        posts: "The same Batch 2 posts",
        madeBy: "Batch 2, every 2 weeks",
        status: "trust",
        note: "Trust-only from the 4 Jan run. Shows 0 impressions: likely a stats permission gap (unverified)",
        stats: { platform: "instagram", name: "clearscaleau" },
      },
      {
        platform: "LinkedIn page",
        handle: "ClearScale Marketing",
        posts: "The same Batch 2 posts",
        madeBy: "Batch 2, every 2 weeks",
        status: "trust",
        note: "Gets the same posts, so it drops to trust-only with them",
        stats: { platform: "linkedin", name: "ClearScale Marketing" },
      },
      {
        platform: "Google Business",
        handle: "ClearScale",
        posts: "Profile, reviews, map listing",
        madeBy: "Monthly numbers from Google's emails",
        status: "active",
      },
      {
        platform: "Blog",
        handle: "clearscale.com.au",
        url: "https://clearscale.com.au/blog",
        posts: "2 long posts a month",
        madeBy: "Batch 3, monthly",
        status: "active",
      },
      {
        platform: "Facebook groups",
        handle: "Tradie groups (engagement, not an account)",
        posts: "Helpful answers in groups",
        madeBy: "Outreach",
        status: "active",
        note: "Off for the holiday shutdown",
      },
      {
        platform: "YouTube",
        handle: "@lachlanSEO",
        url: "https://www.youtube.com/@lachlanSEO",
        posts: "Local SEO for tradies",
        madeBy: "Nothing",
        status: "parked",
        note: "Parked 17 Oct",
      },
    ],
  },
  {
    name: "ACoS IQ",
    dot: "bg-emerald-500",
    who: "Amazon brand owners: PPC management",
    channels: [
      {
        platform: "LinkedIn page",
        handle: "ACoS IQ",
        posts: "Infographics and text posts",
        madeBy: "Batch 3, monthly",
        status: "trust",
        note: "Trust-only from the 9 Jan run, about 2 a week (decided 20 Dec; was 14 a month)",
        stats: { platform: "linkedin", name: "ACoSIQ" },
      },
      {
        platform: "Blog",
        handle: "acosiq.com",
        url: "https://acosiq.com/blog",
        posts: "3 long posts a month",
        madeBy: "Batch 3, monthly",
        status: "active",
      },
    ],
  },
  {
    name: "The 20% Vault",
    dot: "bg-amber-400",
    who: "Founders, SEOs and consultants: one book idea at a time",
    channels: [
      {
        platform: "Threads",
        handle: "@20percentvault",
        url: "https://www.threads.com/@20percentvault",
        posts: "Text one-liners: identity, book ideas, proof",
        madeBy: "Batch 4, every 2 weeks",
        status: "waiting",
        note: "Waiting on Meta's selfie check, then a 2-week warm-up to 3 a day. Pulse lane: 1 of 3 a day",
        stats: { platform: "threads", name: "20percentvault" },
        pulse: true,
      },
      {
        platform: "X",
        handle: "@20PercentVault",
        url: "https://x.com/20PercentVault",
        posts: "The same posts as Threads",
        madeBy: "Batch 4, through Buffer",
        status: "active",
        note: "Not in the stats yet",
      },
      {
        platform: "Instagram",
        handle: "@20percentvault",
        url: "https://www.instagram.com/20percentvault",
        posts: "Holds the Threads login",
        madeBy: "Not in any batch",
        status: "idle",
      },
      {
        platform: "Blog",
        handle: "the20vault.com",
        url: "https://www.the20vault.com",
        posts: "3 book summaries a month",
        madeBy: "Batch 3, monthly",
        status: "active",
      },
    ],
  },
  {
    name: "Lead sites",
    dot: "bg-zinc-400",
    who: "Niche sites that bring in leads, no brand of their own",
    channels: [
      {
        platform: "Blogs",
        handle: "Law firm SEO, dental SEO, accountant marketing",
        posts: "2, 2 and 3 posts a month",
        madeBy: "Batch 3, monthly",
        status: "active",
      },
    ],
  },
];

export const RETIRED = "Medium (killed 7 Aug) · Ghost (both sites moved to Next.js)";
