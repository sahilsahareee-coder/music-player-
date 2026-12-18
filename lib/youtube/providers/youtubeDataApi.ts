import {
  YouTubeProviderError,
  YouTubeSearchOptions,
  YouTubeSearchProvider,
  YouTubeSearchResult,
  YouTubeVideoItem,
} from "../types";

function parseIsoDuration(iso: string | undefined): { text: string; seconds: number } {
  if (!iso) return { text: "", seconds: 0 };
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return { text: "", seconds: 0 };
  const h = parseInt(match[1] || "0", 10);
  const m = parseInt(match[2] || "0", 10);
  const s = parseInt(match[3] || "0", 10);
  const total = h * 3600 + m * 60 + s;
  if (total <= 0) return { text: "LIVE", seconds: 0 };
  const pad = (n: number) => String(n).padStart(2, "0");
  const text = h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
  return { text, seconds: total };
}

export class YouTubeDataApiProvider implements YouTubeSearchProvider {
  readonly name = "youtube-data-api-v3";

  isAvailable(): boolean {
    return Boolean(process.env.YOUTUBE_API_KEY?.trim());
  }

  async search(options: YouTubeSearchOptions): Promise<YouTubeSearchResult> {
    const apiKey = process.env.YOUTUBE_API_KEY?.trim();
    if (!apiKey) {
      throw new YouTubeProviderError(
        "YOUTUBE_API_KEY is not configured.",
        "PROVIDER_UNAVAILABLE",
        this.name,
        503
      );
    }

    const params = new URLSearchParams({
      part: "snippet",
      type: "video",
      videoEmbeddable: "true",
      maxResults: "20",
      q: options.query,
      key: apiKey,
    });
    if (options.musicOnly) {
      params.set("videoCategoryId", "10");
    }
    if (options.pageToken) {
      params.set("pageToken", options.pageToken);
    }

    const searchUrl = `https://www.googleapis.com/youtube/v3/search?${params.toString()}`;
    const res = await fetch(searchUrl, { cache: "no-store" });
    const data = await res.json().catch(() => null);

    if (!res.ok) {
      const reason = data?.error?.errors?.[0]?.reason || "";
      if (res.status === 403 && /quota|rateLimit/i.test(reason)) {
        throw new YouTubeProviderError(
          "YouTube Data API quota exceeded.",
          "QUOTA_EXCEEDED",
          this.name,
          429
        );
      }
      if (res.status === 429) {
        throw new YouTubeProviderError(
          "YouTube Data API rate limit reached.",
          "RATE_LIMITED",
          this.name,
          429
        );
      }
      throw new YouTubeProviderError(
        data?.error?.message || `YouTube Data API error (${res.status})`,
        "PROVIDER_UNAVAILABLE",
        this.name,
        502
      );
    }

    const rawItems: any[] = Array.isArray(data?.items) ? data.items : [];
    const videoIds = rawItems
      .map((item) => item?.id?.videoId)
      .filter((id): id is string => typeof id === "string" && id.length > 0);

    // Fetch durations and embeddability via videos.list (1 quota unit)
    const detailsMap = new Map<string, { durationText: string; durationSeconds: number; embeddable: boolean }>();
    if (videoIds.length > 0) {
      try {
        const vParams = new URLSearchParams({
          part: "contentDetails,status",
          id: videoIds.join(","),
          key: apiKey,
        });
        const vRes = await fetch(
          `https://www.googleapis.com/youtube/v3/videos?${vParams.toString()}`,
          { cache: "no-store" }
        );
        if (vRes.ok) {
          const vData = await vRes.json();
          for (const v of vData?.items || []) {
            const parsed = parseIsoDuration(v?.contentDetails?.duration);
            detailsMap.set(v.id, {
              durationText: parsed.text,
              durationSeconds: parsed.seconds,
              embeddable: v?.status?.embeddable !== false,
            });
          }
        }
      } catch {
        // Non-fatal: continue with snippet metadata
      }
    }

    const items: YouTubeVideoItem[] = [];
    for (const item of rawItems) {
      const id = item?.id?.videoId;
      if (!id) continue;
      const details = detailsMap.get(id);
      if (details && !details.embeddable) continue;
      const sn = item.snippet || {};
      const thumb =
        sn.thumbnails?.high?.url ||
        sn.thumbnails?.medium?.url ||
        sn.thumbnails?.default?.url ||
        `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

      items.push({
        id,
        title: sn.title || "Untitled Video",
        channelName: sn.channelTitle || "YouTube",
        channelId: sn.channelId,
        thumbnail: thumb,
        durationText: details?.durationText || "",
        durationSeconds: details?.durationSeconds || 0,
        publishedText: sn.publishedAt ? String(sn.publishedAt).slice(0, 10) : undefined,
      });
    }

    return {
      items,
      nextPageToken: data?.nextPageToken || undefined,
      hasMore: Boolean(data?.nextPageToken),
      provider: this.name,
      query: options.query,
    };
  }
}
