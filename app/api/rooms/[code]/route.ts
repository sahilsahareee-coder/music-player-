import { NextRequest, NextResponse } from "next/server";
import { getServerSupabase, verifyRoomPassword } from "@/lib/supabase-server";

export async function GET(
  _req: NextRequest,
  { params }: { params: { code: string } }
) {
  const code = (params.code || "").trim().toUpperCase();
  if (!code) {
    return NextResponse.json({ success: false, message: "Invalid room code" }, { status: 400 });
  }

  const supabase = getServerSupabase();
  if (!supabase) {
    return NextResponse.json({ success: true, data: null, dbReady: false });
  }

  try {
    const { data, error } = await supabase
      .from("rooms")
      .select(
        "id, name, description, host_id, host_name, visibility, password_hash, control_mode, allow_member_queue, current_track, playback_status, playback_position, playback_updated_at, repeat_mode, shuffle, is_active, created_at"
      )
      .eq("id", code)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ success: true, data: null, dbReady: false });
    }

    if (!data || !data.is_active) {
      return NextResponse.json(
        { success: false, message: "Room not found or has ended", dbReady: true },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      dbReady: true,
      data: {
        id: data.id,
        name: data.name,
        description: data.description || "",
        hostId: data.host_id,
        hostName: data.host_name,
        visibility: data.visibility,
        hasPassword: Boolean(data.password_hash),
        controlMode: data.control_mode,
        allowMemberQueue: data.allow_member_queue,
        currentTrack: data.current_track,
        playbackStatus: data.playback_status,
        playbackPosition: data.playback_position,
        playbackUpdatedAt: data.playback_updated_at,
        repeat: data.repeat_mode,
        shuffle: data.shuffle,
      },
    });
  } catch {
    return NextResponse.json({ success: true, data: null, dbReady: false });
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: { code: string } }
) {
  const code = (params.code || "").trim().toUpperCase();
  const supabase = getServerSupabase();
  if (!supabase || !code) {
    return NextResponse.json({ success: true, authorized: true, dbReady: false });
  }

  try {
    const body = await req.json();
    const action = body?.action || "verify";

    const { data: room, error } = await supabase
      .from("rooms")
      .select("id, host_id, password_hash, control_mode, is_active")
      .eq("id", code)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ success: true, authorized: true, dbReady: false });
    }

    if (!room || !room.is_active) {
      return NextResponse.json(
        { success: false, message: "Room not found or has ended", dbReady: true },
        { status: 404 }
      );
    }

    if (action === "verify") {
      const ok = verifyRoomPassword(body?.password, room.password_hash);
      if (!ok) {
        return NextResponse.json(
          { success: false, message: "Incorrect room password", dbReady: true },
          { status: 403 }
        );
      }
      return NextResponse.json({ success: true, authorized: true, dbReady: true });
    }

    const actorId = String(body?.actorId || "");
    const isHost = actorId && actorId === room.host_id;

    if (action === "end") {
      if (!isHost) {
        return NextResponse.json(
          { success: false, message: "Only the host can end the room" },
          { status: 403 }
        );
      }
      await supabase.from("rooms").update({ is_active: false }).eq("id", code);
      return NextResponse.json({ success: true, dbReady: true });
    }

    if (action === "permissions") {
      if (!isHost) {
        return NextResponse.json(
          { success: false, message: "Only the host can update permissions" },
          { status: 403 }
        );
      }
      await supabase
        .from("rooms")
        .update({
          control_mode: body?.controlMode === "everyone" ? "everyone" : "host-only",
          allow_member_queue: body?.allowMemberQueue !== false,
        })
        .eq("id", code);
      return NextResponse.json({ success: true, dbReady: true });
    }

    if (action === "transfer") {
      if (!isHost || !body?.newHostId) {
        return NextResponse.json(
          { success: false, message: "Unauthorized host transfer" },
          { status: 403 }
        );
      }
      await supabase
        .from("rooms")
        .update({
          host_id: String(body.newHostId),
          host_name: String(body.newHostName || "Host"),
        })
        .eq("id", code);
      return NextResponse.json({ success: true, dbReady: true });
    }

    if (action === "sync") {
      if (!isHost && room.control_mode !== "everyone") {
        return NextResponse.json(
          { success: false, message: "Host-only playback control" },
          { status: 403 }
        );
      }
      await supabase
        .from("rooms")
        .update({
          current_track: body?.song || null,
          current_track_id: body?.song?.id || null,
          playback_status: body?.isPlaying ? "playing" : "paused",
          playback_position: Number(body?.position || 0),
          playback_updated_at: new Date().toISOString(),
          repeat_mode: body?.repeat || "off",
          shuffle: Boolean(body?.shuffle),
        })
        .eq("id", code);
      return NextResponse.json({ success: true, dbReady: true });
    }

    return NextResponse.json({ success: true, dbReady: true });
  } catch {
    return NextResponse.json({ success: false, message: "Room action failed" }, { status: 500 });
  }
}
