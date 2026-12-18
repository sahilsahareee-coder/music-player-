export interface YouTubeVideoItem {
  id: string;
  title: string;
  channelName: string;
  channelId?: string;
  thumbnail: string;
  durationText: string;
  durationSeconds: number;
  viewCountText?: string;
  publishedText?: string;
}

export interface YouTubeSearchOptions {
  query: string;
  pageToken?: string;
  musicOnly?: boolean;
}

export interface YouTubeSearchResult {
  items: YouTubeVideoItem[];
  nextPageToken?: string;
  hasMore: boolean;
  provider: string;
  query: string;
}

export type YouTubeProviderErrorCode =
  | "QUOTA_EXCEEDED"
  | "RATE_LIMITED"
  | "NETWORK_ERROR"
  | "PROVIDER_UNAVAILABLE"
  | "INVALID_QUERY";

export class YouTubeProviderError extends Error {
  code: YouTubeProviderErrorCode;
  provider: string;
  status: number;

  constructor(
    message: string,
    code: YouTubeProviderErrorCode,
    provider: string,
    status = 502
  ) {
    super(message);
    this.name = "YouTubeProviderError";
    this.code = code;
    this.provider = provider;
    this.status = status;
  }
}

export interface YouTubeSearchProvider {
  readonly name: string;
  isAvailable(): boolean;
  search(options: YouTubeSearchOptions): Promise<YouTubeSearchResult>;
}
