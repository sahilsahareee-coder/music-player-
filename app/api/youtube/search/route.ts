import { NextRequest, NextResponse } from "next/server";
import { searchYouTube } from "@/lib/youtube/searchService";
import { YouTubeProviderError } from "@/lib/youtube/types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim();
  const pageToken = searchParams.get("pageToken") || undefined;
  const filter = searchParams.get("filter") || "music";

  if (!q) {
    return NextResponse.json(
      { success: false, code: "INVALID_QUERY", message: "Query parameter 'q' is required." },
      { status: 400 }
    );
  }

  try {
    const result = await searchYouTube({
      query: q,
      pageToken,
      musicOnly: filter !== "all",
    });
    return NextResponse.json({ success: true, data: result });
  } catch (err: any) {
    if (err instanceof YouTubeProviderError) {
      return NextResponse.json(
        {
          success: false,
          code: err.code,
          provider: err.provider,
          message: err.message,
        },
        { status: err.status || 502 }
      );
    }
    return NextResponse.json(
      {
        success: false,
        code: "PROVIDER_UNAVAILABLE",
        message: err?.message || "Failed to search YouTube.",
      },
      { status: 502 }
    );
  }
}
