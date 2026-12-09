import { NextRequest } from "next/server";
import { fetchUpstream } from "@/lib/backend-jiosaavn";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const { searchParams } = new URL(req.url);
  const page = searchParams.get("page") || "1";
  return fetchUpstream(`/artist/${params.id}/albums`, { page });
}
