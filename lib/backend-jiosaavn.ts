import { NextResponse } from "next/server";

const BASE_URL = process.env.UPSTREAM_API || "https://saaz-next.vercel.app/api";

export async function fetchUpstream(path: string, params?: Record<string, string | number | null | undefined>) {
  if (path.startsWith("/search")) {
    const q = String(params?.q ?? "").trim();
    if (!q) {
      return NextResponse.json({ success: true, data: { results: [] } });
    }
  }

  const url = new URL(BASE_URL + path);
  if (params) {
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null) {
        url.searchParams.set(k, String(v).trim());
      }
    });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);

  try {
    const res = await fetch(url.toString(), {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
        Accept: "application/json",
      },
      next: { revalidate: 60 },
    });
    clearTimeout(timer);

    if (!res.ok) {
      return NextResponse.json(
        { success: false, message: `Upstream error: ${res.status}` },
        { status: res.status }
      );
    }

    const data = await res.json();
    return NextResponse.json(data);
  } catch (err: any) {
    clearTimeout(timer);
    const isTimeout = err?.name === "AbortError";
    return NextResponse.json(
      {
        success: false,
        message: isTimeout
          ? "Upstream music server timed out"
          : err?.message || "Failed to fetch from upstream music server",
      },
      { status: isTimeout ? 504 : 500 }
    );
  }
}
