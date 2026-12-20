'use client'

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

// Read-only cards written by C:\Dev\scripts\content-os-sync.mjs after each content batch (board "queue").
export interface QueueCard {
  id: string;
  text: string;
  status: "queued";
  createdAt: string;
  source: "ghl" | "fb";
  sourceStatus: string;
  date: string; // YYYY-MM-DD, Chiang Mai
  time: string | null; // "6:00pm", null for Facebook personal (he picks the time in Facebook)
  at: string;
  brand: string;
  platform: string;
  how: string;
  image: string | null;
  extraImages: number;
  label: string | null;
}

export const BRAND_DOT: Record<string, string> = {
  LachlanCB: "bg-sky-400",
  ClearScale: "bg-orange-500",
  "ACoS IQ": "bg-emerald-500",
  "The 20% Vault": "bg-amber-400",
};

export function brandDot(brand: string) {
  return BRAND_DOT[brand.split(" + ")[0]] ?? "bg-zinc-400";
}

// Platform names as content-os-sync writes them (scripts/content-os-queue.mjs platformOf). One GHL post can
// go to several, joined with " + ", so the calendar draws one dot per platform.
export const PLATFORM_DOT: Record<string, string> = {
  LinkedIn: "bg-blue-500",
  "LinkedIn page": "bg-cyan-400",
  "Facebook (personal)": "bg-violet-400",
  "Facebook page": "bg-indigo-600",
  Instagram: "bg-pink-500",
  Threads: "bg-zinc-100",
  "Google Business Profile": "bg-amber-400",
};

export function platformsOf(card: QueueCard) {
  return card.platform.split(" + ");
}

export function platformDot(platform: string) {
  return PLATFORM_DOT[platform] ?? "bg-zinc-500";
}

export function todayChiangMai() {
  return new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
}

export function useQueuePosts() {
  const [posts, setPosts] = useState<QueueCard[]>([]);
  const [mounted, setMounted] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    supabase
      .from("board_cards")
      .select("data")
      .eq("board", "queue")
      .then(({ data, error }) => {
        if (error) console.error("[queue] load error:", error.message);
        setFailed(Boolean(error));
        const cards = (data ?? []).map((row) => row.data as QueueCard);
        cards.sort((a, b) => a.at.localeCompare(b.at));
        setPosts(cards);
        setMounted(true);
      });
  }, []);

  return { posts, mounted, failed };
}
