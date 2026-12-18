import { Innertube } from "youtubei.js";
import {
  YouTubeProviderError,
  YouTubeSearchOptions,
  YouTubeSearchProvider,
  YouTubeSearchResult,
  YouTubeVideoItem,
} from "../types";

let innertubePromise: Promise<Innertube> | null = null;

async function getInnertube(): Promise<Innertube> {
  if (!innertubePromise) {
    innertubePromise = Innertube.create({
      retrieve_player: false,
      generate_session_locally: true,
    }).catch((err) => {
      innertubePromise = null;
      throw err;
    });
  }
  return innertubePromise;
}

interface ContinuationEntry {
  searchResult: any;
  query: string;
  createdAt: number;
}

const CONTINUATION_TTL_MS = 10 * 60 * 1000;
const continuationStore = new Map<string, ContinuationEntry>();

function pruneContinuations() {
  const now = Date.now();
  for (const [key, entry] of continuationStore.entries()) {
    if (now - entry.createdAt > CONTINUATION_TTL_MS) {
      continuationStore.delete(key);
    }
  }
  // Cap cache size
  if (continuationStore.size > 100) {
    const oldest = continuationStore.keys().next().value;
    if (oldest) continuationStore.delete(oldest);
  }
}

function mapVideoNodes(results: any[]): YouTubeVideoItem[] {
  const items: YouTubeVideoItem[] = [];
  const seen = new Set<string>();

  for (const node of results || []) {
    if (!node || node.type !== "Video" || !node.id || seen.has(node.id)) continue;
    seen.add(node.id);

    const title = node.title?.toString?.() || "Untitled Video";
    const channelName = node.author?.name || "YouTube";
    const channelId = node.author?.id || undefined;
    const durationText = node.duration?.text || (node.is_live ? "LIVE" : "");
    const durationSeconds =
      typeof node.duration?.seconds === "number" ? node.duration.seconds : 0;
    const thumb =
      node.thumbnails?.[0]?.url ||
      node.best_thumbnail?.url ||
      `https://i.ytimg.com/vi/${node.id}/hqdefault.jpg`;

    items.push({
      id: node.id,
      title,
      channelName,
      channelId,
      thumbnail: thumb,
      durationText,
      durationSeconds,
      viewCountText: node.short_view_count?.toString?.() || node.view_count?.toString?.(),
      publishedText: node.published?.toString?.(),
    });
  }
  return items;
}

export class YoutubeiJsProvider implements YouTubeSearchProvider {
  readonly name = "youtubei.js";

  isAvailable(): boolean {
    return true;
  }

  async search(options: YouTubeSearchOptions): Promise<YouTubeSearchResult> {
    pruneContinuations();

    try {
      let searchRes: any;

      if (options.pageToken && continuationStore.has(options.pageToken)) {
        const entry = continuationStore.get(options.pageToken)!;
        continuationStore.delete(options.pageToken);
        if (typeof entry.searchResult?.getContinuation === "function") {
          searchRes = await entry.searchResult.getContinuation();
        }
      }

      if (!searchRes) {
        const yt = await getInnertube();
        const searchQuery =
          options.musicOnly && !/\b(song|music|audio|official|lyrics|remix)\b/i.test(options.query)
            ? `${options.query} song`
            : options.query;
        searchRes = await Promise.race([
          yt.search(searchQuery, { type: "video" }),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error("youtubei.js search timed out")), 10000)
          ),
        ]);
      }

      const items = mapVideoNodes(searchRes?.results || []);
      let nextPageToken: string | undefined;
      const hasMore = Boolean(searchRes?.has_continuation);

      if (hasMore && typeof searchRes?.getContinuation === "function") {
        nextPageToken = `yti_${Date.now().toString(36)}_${Math.random()
          .toString(36)
          .slice(2, 8)}`;
        continuationStore.set(nextPageToken, {
          searchResult: searchRes,
          query: options.query,
          createdAt: Date.now(),
        });
      }

      return {
        items,
        nextPageToken,
        hasMore,
        provider: this.name,
        query: options.query,
      };
    } catch (err: any) {
      const msg = String(err?.message || err || "YouTube search failed");
      if (/timed out|session|innertube|fetch/i.test(msg)) {
        innertubePromise = null;
      }
      if (/429|rate limit|too many requests/i.test(msg)) {
        throw new YouTubeProviderError(
          "YouTube search is temporarily rate limited.",
          "RATE_LIMITED",
          this.name,
          429
        );
      }
      if (/fetch|network|ENOTFOUND|ECONNREFUSED|ETIMEDOUT/i.test(msg)) {
        throw new YouTubeProviderError(
          "Network error while contacting YouTube.",
          "NETWORK_ERROR",
          this.name,
          503
        );
      }
      throw new YouTubeProviderError(msg, "PROVIDER_UNAVAILABLE", this.name, 502);
    }
  }
}


export async function getYouTubeSearchSuggestions(query: string): Promise<string[]> {
  const clean = query.trim();
  if (clean.length < 2) return [];
  const yt = await getInnertube();
  const res = await Promise.race([
    yt.getSearchSuggestions(clean),
    new Promise<string[]>((_, reject) =>
      setTimeout(() => reject(new Error("Suggestions timed out")), 5000)
    ),
  ]);
  return Array.isArray(res)
    ? res.filter((s): s is string => typeof s === "string" && s.trim().length > 0).slice(0, 8)
    : [];
}
