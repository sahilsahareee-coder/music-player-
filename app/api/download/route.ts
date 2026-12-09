import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const ALLOWED_HOSTS = ["saavncdn.com", "jiosaavn.com"];

function isAllowedHost(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr);
    return ALLOWED_HOSTS.some((h) => parsed.hostname.endsWith(h));
  } catch {
    return false;
  }
}

function sanitizeFilename(filename: string): string {
  return filename
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 150);
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const targetUrl = searchParams.get("url");
  const rawName = searchParams.get("name") || "song.m4a";

  if (!targetUrl) {
    return NextResponse.json(
      { success: false, message: "Missing url parameter" },
      { status: 400 }
    );
  }

  if (!isAllowedHost(targetUrl)) {
    return NextResponse.json(
      { success: false, message: "Download source not authorized" },
      { status: 403 }
    );
  }

  try {
    const upstreamRes = await fetch(targetUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
        Accept: "*/*",
      },
    });

    if (!upstreamRes.ok || !upstreamRes.body) {
      return NextResponse.json(
        { success: false, message: `Upstream error (${upstreamRes.status})` },
        { status: upstreamRes.status }
      );
    }

    const contentType = upstreamRes.headers.get("content-type") || "audio/mp4";
    const contentLength = upstreamRes.headers.get("content-length");
    const safeName = sanitizeFilename(rawName) || "song.m4a";

    const headers: Record<string, string> = {
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${encodeURIComponent(safeName)}"`,
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "public, max-age=86400",
    };

    if (contentLength) {
      headers["Content-Length"] = contentLength;
    }

    return new Response(upstreamRes.body as any, {
      status: 200,
      headers,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err?.message || "Failed to download audio file" },
      { status: 500 }
    );
  }
}
