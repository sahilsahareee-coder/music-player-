import { NextRequest, NextResponse } from "next/server";
import { resolveAuthorizedAudio } from "@/lib/youtube/resolveAudio";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const title = (searchParams.get("title") || searchParams.get("q") || "").trim();
  const channelName = (searchParams.get("channel") || "").trim();
  const durationSeconds = Number(searchParams.get("duration") || 0) || 0;

  if (!title) {
    return NextResponse.json(
      { success: false, matched: false, message: "Query parameter 'title' or 'q' is required." },
      { status: 400 }
    );
  }

  try {
    const result = await resolveAuthorizedAudio({
      title,
      channelName,
      durationSeconds,
    });
    return NextResponse.json({ success: true, ...result });
  } catch (err: any) {
    console.error(`[AUDIO_RESOLVE] status=error message="${String(err?.message || err).slice(0, 140)}"`);
    return NextResponse.json(
      {
        success: false,
        matched: false,
        message: err?.message || "Failed to resolve audio stream.",
      },
      { status: 502 }
    );
  }
}
