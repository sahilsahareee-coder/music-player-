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
    const msg = String(err?.message || err);
    const isTimeout = err?.code === "AUDIO_PROVIDER_TIMEOUT" || /timed out|abort/i.test(msg);
    const errorCode = isTimeout ? "AUDIO_PROVIDER_TIMEOUT" : "PROVIDER_NETWORK_ERROR";
    const friendlyMessage = isTimeout
      ? "Audio provider timeout"
      : "Network/provider error";
    console.error(`[AUDIO_RESOLVE] status=error code=${errorCode} message="${msg.slice(0, 140)}"`);
    return NextResponse.json(
      {
        success: false,
        matched: false,
        errorCode,
        reason: friendlyMessage,
        message: friendlyMessage,
      },
      { status: isTimeout ? 504 : 502 }
    );
  }
}
