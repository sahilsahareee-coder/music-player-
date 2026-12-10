import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";
import { getServerSupabase, hashRoomPassword } from "@/lib/supabase-server";

export async function GET() {
  const supabase = getServerSupabase();
  if (!supabase) {
    return NextResponse.json({ success: true, data: [], dbReady: false });
  }

  try {
    const { data, error } = await supabase
      .from("rooms")
      .select(
        "id, name, description, host_id, host_name, visibility, control_mode, allow_member_queue, current_track, playback_status, created_at"
      )
      .eq("is_active", true)
      .eq("visibility", "public")
      .order("created_at", { ascending: false })
      .limit(20);

    if (error) {
      // Table might not exist yet in Supabase; gracefully degrade to Realtime-only mode
      return NextResponse.json({ success: true, data: [], dbReady: false });
    }

    return NextResponse.json({ success: true, data: data || [], dbReady: true });
  } catch {
    return NextResponse.json({ success: true, data: [], dbReady: false });
  }
}

export async function POST(req: NextRequest) {
  const supabase = getServerSupabase();
  if (!supabase) {
    return NextResponse.json({ success: true, dbReady: false });
  }

  try {
    const body = await req.json();
    const id = String(body?.id || "").trim().toUpperCase();
    const name = String(body?.name || "").trim() || "Chill Session";
    const description = String(body?.description || "").trim().slice(0, 160);
    const hostId = String(body?.hostId || "").trim();
    const hostName = String(body?.hostName || "Host").trim().slice(0, 32);
    const visibility = ["public", "private", "invite-only"].includes(body?.visibility)
      ? body.visibility
      : "public";
    const controlMode = body?.controlMode === "everyone" ? "everyone" : "host-only";
    const allowMemberQueue = body?.allowMemberQueue !== false;
    const passwordHash = hashRoomPassword(body?.password);

    if (!id || !hostId) {
      return NextResponse.json(
        { success: false, message: "Missing room id or host id" },
        { status: 400 }
      );
    }

    const { error } = await supabase.from("rooms").upsert({
      id,
      name,
      description,
      host_id: hostId,
      host_name: hostName,
      visibility,
      password_hash: passwordHash,
      control_mode: controlMode,
      allow_member_queue: allowMemberQueue,
      current_track: body?.currentTrack || null,
      current_track_id: body?.currentTrack?.id || null,
      playback_status: body?.isPlaying ? "playing" : "paused",
      playback_position: Number(body?.position || 0),
      playback_updated_at: new Date().toISOString(),
      is_active: true,
    });

    if (error) {
      return NextResponse.json({ success: true, dbReady: false });
    }

    return NextResponse.json({ success: true, dbReady: true, data: { id } });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to create room" },
      { status: 500 }
    );
  }
}
