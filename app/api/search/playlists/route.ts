import { NextRequest } from "next/server";
import { fetchUpstream } from "@/lib/backend-jiosaavn";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q") || "";
  const page = searchParams.get("page") || "1";
  const limit = searchParams.get("limit") || "40";
  return fetchUpstream("/search/playlists", { q, page, limit });
}
