import { YouTubeDataApiProvider } from "./providers/youtubeDataApi";
import { YoutubeiJsProvider } from "./providers/youtubeiProvider";
import { YtSearchProvider } from "./providers/ytSearchProvider";
import {
  YouTubeProviderError,
  YouTubeSearchOptions,
  YouTubeSearchProvider,
  YouTubeSearchResult,
} from "./types";

const providers: YouTubeSearchProvider[] = [
  new YouTubeDataApiProvider(),
  new YoutubeiJsProvider(),
  new YtSearchProvider(),
];

export async function searchYouTube(
  options: YouTubeSearchOptions
): Promise<YouTubeSearchResult> {
  const cleanQuery = (options.query || "").trim();
  if (!cleanQuery) {
    throw new YouTubeProviderError(
      "Search query cannot be empty.",
      "INVALID_QUERY",
      "search-service",
      400
    );
  }

  const startMs = Date.now();
  const available = providers.filter((p) => p.isAvailable());
  let lastError: YouTubeProviderError | null = null;
  let emptyFallbackResult: YouTubeSearchResult | null = null;

  for (let i = 0; i < available.length; i++) {
    const provider = available[i];
    const pStart = Date.now();
    try {
      const result = await provider.search({ ...options, query: cleanQuery });
      const elapsed = Date.now() - pStart;

      if (result.items.length > 0) {
        console.info(
          `[YOUTUBE_SEARCH] status=ok provider=${provider.name} durationMs=${elapsed} count=${result.items.length} q="${cleanQuery}"`
        );
        return result;
      }

      emptyFallbackResult = result;
      console.warn(
        `[PROVIDER_FALLBACK] reason=empty_results provider=${provider.name} durationMs=${elapsed} q="${cleanQuery}"`
      );
    } catch (err: any) {
      const elapsed = Date.now() - pStart;
      lastError =
        err instanceof YouTubeProviderError
          ? err
          : new YouTubeProviderError(
              err?.message || "YouTube search failed",
              "PROVIDER_UNAVAILABLE",
              provider.name,
              502
            );
      console.warn(
        `[PROVIDER_FALLBACK] reason=${lastError.code} provider=${provider.name} durationMs=${elapsed} error="${lastError.message.slice(0, 120)}"`
      );
    }
  }

  if (emptyFallbackResult) {
    console.info(
      `[YOUTUBE_SEARCH] status=empty provider=${emptyFallbackResult.provider} durationMs=${Date.now() - startMs} count=0 q="${cleanQuery}"`
    );
    return emptyFallbackResult;
  }

  console.error(
    `[YOUTUBE_SEARCH] status=failed durationMs=${Date.now() - startMs} code=${lastError?.code || "PROVIDER_UNAVAILABLE"} q="${cleanQuery}"`
  );

  throw (
    lastError ||
    new YouTubeProviderError(
      "All YouTube search providers are currently unavailable.",
      "PROVIDER_UNAVAILABLE",
      "search-service",
      503
    )
  );
}
