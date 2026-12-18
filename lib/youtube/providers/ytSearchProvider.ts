import yts from "yt-search";
import {
  YouTubeProviderError,
  YouTubeSearchOptions,
  YouTubeSearchProvider,
  YouTubeSearchResult,
  YouTubeVideoItem,
} from "../types";

export class YtSearchProvider implements YouTubeSearchProvider {
  readonly name = "yt-search";

  isAvailable(): boolean {
    return true;
  }

  async search(options: YouTubeSearchOptions): Promise<YouTubeSearchResult> {
    try {
      const searchQuery =
        options.musicOnly && !/\b(song|music|audio|official|lyrics|remix)\b/i.test(options.query)
          ? `${options.query} song`
          : options.query;

      const page = options.pageToken ? Math.max(1, parseInt(options.pageToken, 10) || 1) : 1;
      const res = await Promise.race([
        yts({ query: searchQuery, pageStart: page, pageEnd: page }),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error("yt-search timed out")), 10000)
        ),
      ]);

      const videos = Array.isArray(res?.videos) ? res.videos : [];
      const items: YouTubeVideoItem[] = videos
        .filter((v: any) => Boolean(v?.videoId))
        .map((v: any) => ({
          id: v.videoId,
          title: v.title || "Untitled Video",
          channelName: v.author?.name || "YouTube",
          channelId: v.author?.url?.split("/").pop() || undefined,
          thumbnail: v.thumbnail || v.image || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
          durationText: v.timestamp || "",
          durationSeconds: typeof v.seconds === "number" ? v.seconds : 0,
          viewCountText: typeof v.views === "number" ? `${v.views.toLocaleString()} views` : undefined,
          publishedText: v.ago || undefined,
        }));

      return {
        items,
        nextPageToken: items.length >= 10 ? String(page + 1) : undefined,
        hasMore: items.length >= 10 && page < 5,
        provider: this.name,
        query: options.query,
      };
    } catch (err: any) {
      const msg = String(err?.message || err || "Fallback search failed");
      if (/429|rate limit/i.test(msg)) {
        throw new YouTubeProviderError(msg, "RATE_LIMITED", this.name, 429);
      }
      throw new YouTubeProviderError(msg, "PROVIDER_UNAVAILABLE", this.name, 502);
    }
  }
}
