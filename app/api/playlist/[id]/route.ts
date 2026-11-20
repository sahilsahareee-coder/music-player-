import { NextRequest } from "next/server";
import { fetchUpstream } from "@/lib/backend-jiosaavn";

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  return fetchUpstream(`/playlist/${params.id}`);
}
