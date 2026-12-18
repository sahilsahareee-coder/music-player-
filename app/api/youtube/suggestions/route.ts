import { NextRequest, NextResponse } from "next/server";
import { getYouTubeSearchSuggestions } from "@/lib/youtube/providers/youtubeiProvider";
import { searchYouTube } from "@/lib/youtube/searchService";

export const dynamic = "force-dynamic";

export interface YouTubeSuggestionItem {
  text: string;
  subtitle?: string;
  kind: "query" | "video";
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim();

  if (q.length < 2) {
    return NextResponse.json({ success: true, suggestions: [] });
  }

  try {
    const raw = await getYouTubeSearchSuggestions(q);
    if (raw.length > 0) {
      const suggestions: YouTubeSuggestionItem[] = raw.map((text) => ({
        text,
        kind: "query",
      }));
      return NextResponse.json({
        success: true,
        provider: "youtubei.js",
        suggestions,
      });
    }
  } catch (err: any) {
    console.warn(
      `[YOUTUBE_SUGGESTIONS] primary_failed q="${q}" error="${String(err?.message || err).slice(0, 120)}"`
    );
  }

  // Fallback to existing /api/youtube/search service if autocomplete endpoint is unavailable
  try {
    const searchRes = await searchYouTube({ query: q, musicOnly: true });
    const seen = new Set<string>();
    const suggestions: YouTubeSuggestionItem[] = [];
    for (const item of searchRes.items) {
      const key = item.title.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      suggestions.push({
        text: item.title,
        subtitle: item.channelName,
        kind: "video",
      });
      if (suggestions.length >= 6) break;
    }
    return NextResponse.json({
      success: true,
      provider: searchRes.provider,
      suggestions,
    });
  } catch (err: any) {
    return NextResponse.json(
      {
        success: false,
        suggestions: [],
        message: err?.message || "Failed to fetch suggestions.",
      },
      { status: 502 }
    );
  }
}
