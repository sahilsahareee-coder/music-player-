"use client";

import React, { useState, useCallback, useRef, useEffect } from "react";
import { useYouTube } from "@/context/YouTubeContext";
import { usePlayer } from "@/context/PlayerContext";
import { useToast } from "@/context/ToastContext";
import { Song } from "@/lib/api";
import { YouTubeVideoItem } from "@/lib/youtube/types";
import Icon from "@/lib/icons";

type TabType = "search" | "recent" | "favorites";

interface CachedSearchEntry {
  items: YouTubeVideoItem[];
  nextPageToken?: string;
  hasMore: boolean;
  provider: string;
}

interface SuggestionRow {
  text: string;
  subtitle?: string;
  kind: "query" | "video" | "recent";
}

export default function YouTubePage() {
  const yt = useYouTube();
  const player = usePlayer();
  const toast = useToast();

  const [tab, setTab] = useState<TabType>("search");
  const [query, setQuery] = useState("");
  const [musicOnly, setMusicOnly] = useState(true);
  const [results, setResults] = useState<YouTubeVideoItem[]>([]);
  const [nextPageToken, setNextPageToken] = useState<string | undefined>(undefined);
  const [hasMore, setHasMore] = useState(false);
  const [providerUsed, setProviderUsed] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [resolvedSources, setResolvedSources] = useState<Record<string, "audio" | "unsupported">>({});
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  // Live autocomplete state
  const [suggestions, setSuggestions] = useState<SuggestionRow[]>([]);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [suggestionsError, setSuggestionsError] = useState<string | null>(null);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(-1);

  const searchCacheRef = useRef<Map<string, CachedSearchEntry>>(new Map());
  const resolveCacheRef = useRef<Map<string, { matched: boolean; song?: Song }>>(new Map());
  const suggestionsCacheRef = useRef<Map<string, SuggestionRow[]>>(new Map());

  const searchBoxRef = useRef<HTMLDivElement>(null);
  const searchSeqRef = useRef(0);
  const searchAbortRef = useRef<AbortController | null>(null);
  const suggestSeqRef = useRef(0);
  const skipNextSuggestRef = useRef(false);

  // Close suggestions when clicking/tapping outside
  useEffect(() => {
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSuggestionsOpen(false);
        setActiveSuggestionIdx(-1);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
    };
  }, []);

  // Debounced live autocomplete suggestions (350ms)
  useEffect(() => {
    const clean = query.trim();
    if (skipNextSuggestRef.current) {
      skipNextSuggestRef.current = false;
      return;
    }

    if (clean.length < 2) {
      setSuggestions([]);
      setSuggestionsLoading(false);
      setSuggestionsError(null);
      setActiveSuggestionIdx(-1);
      return;
    }

    const recentMatches: SuggestionRow[] = yt.searchHistory
      .filter((h) => h.toLowerCase().includes(clean.toLowerCase()))
      .slice(0, 3)
      .map((text) => ({ text, kind: "recent" }));

    const cacheKey = clean.toLowerCase();
    if (suggestionsCacheRef.current.has(cacheKey)) {
      const cached = suggestionsCacheRef.current.get(cacheKey)!;
      const merged = [
        ...recentMatches,
        ...cached.filter(
          (c) => !recentMatches.some((r) => r.text.toLowerCase() === c.text.toLowerCase())
        ),
      ];
      setSuggestions(merged);
      setSuggestionsLoading(false);
      setSuggestionsError(null);
      setActiveSuggestionIdx(-1);
      return;
    }

    const seq = ++suggestSeqRef.current;
    const controller = new AbortController();
    setSuggestionsLoading(true);
    setSuggestionsError(null);

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/youtube/suggestions?q=${encodeURIComponent(clean)}`,
          { signal: controller.signal, headers: { Accept: "application/json" } }
        );
        const json = await res.json().catch(() => null);
        if (seq !== suggestSeqRef.current || controller.signal.aborted) return;

        if (!res.ok || !json?.success) {
          setSuggestions(recentMatches);
          setSuggestionsError(json?.message || "Could not load suggestions.");
          return;
        }

        const remote: SuggestionRow[] = Array.isArray(json.suggestions)
          ? json.suggestions.map((s: any) => ({
              text: String(s.text || ""),
              subtitle: s.subtitle ? String(s.subtitle) : undefined,
              kind: s.kind === "video" ? "video" : "query",
            }))
          : [];

        suggestionsCacheRef.current.set(cacheKey, remote);

        const merged = [
          ...recentMatches,
          ...remote.filter(
            (r) => !recentMatches.some((m) => m.text.toLowerCase() === r.text.toLowerCase())
          ),
        ];
        setSuggestions(merged);
        setActiveSuggestionIdx(-1);
      } catch (err: any) {
        if (err?.name === "AbortError" || seq !== suggestSeqRef.current) return;
        setSuggestions(recentMatches);
        setSuggestionsError("Unable to load suggestions right now.");
      } finally {
        if (seq === suggestSeqRef.current) {
          setSuggestionsLoading(false);
        }
      }
    }, 350);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, yt.searchHistory]);

  const runSearch = useCallback(
    async (searchText: string, token?: string, append = false) => {
      const clean = searchText.trim();
      if (!clean) return;

      setSuggestionsOpen(false);
      setActiveSuggestionIdx(-1);

      const cacheKey = `${clean.toLowerCase()}::${musicOnly ? "music" : "all"}`;
      if (!append && !token && searchCacheRef.current.has(cacheKey)) {
        const cached = searchCacheRef.current.get(cacheKey)!;
        setResults(cached.items);
        setNextPageToken(cached.nextPageToken);
        setHasMore(cached.hasMore);
        setProviderUsed(cached.provider);
        setTab("search");
        setHasSearched(true);
        setError(null);
        yt.addSearchHistory(clean);
        return;
      }

      if (!append) {
        searchAbortRef.current?.abort();
      }
      const seq = ++searchSeqRef.current;
      const controller = new AbortController();
      if (!append) {
        searchAbortRef.current = controller;
      }

      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
        setError(null);
        setTab("search");
        setHasSearched(true);
        yt.addSearchHistory(clean);
      }

      const timeoutId = setTimeout(() => controller.abort(), 15000);
      try {
        const params = new URLSearchParams({
          q: clean,
          filter: musicOnly ? "music" : "all",
        });
        if (token) params.set("pageToken", token);

        const res = await fetch(`/api/youtube/search?${params.toString()}`, {
          signal: controller.signal,
          headers: { Accept: "application/json" },
        });
        const json = await res.json().catch(() => null);

        if (seq !== searchSeqRef.current || controller.signal.aborted) return;

        if (!res.ok || !json?.success) {
          throw new Error(json?.message || `YouTube search failed (HTTP ${res.status})`);
        }

        const data = json.data;
        const incoming: YouTubeVideoItem[] = Array.isArray(data?.items) ? data.items : [];

        setResults((prev) => {
          const merged = append
            ? [
                ...prev,
                ...incoming.filter((v) => !prev.some((existing) => existing.id === v.id)),
              ]
            : incoming;

          if (!append) {
            searchCacheRef.current.set(cacheKey, {
              items: merged,
              nextPageToken: data?.nextPageToken || undefined,
              hasMore: Boolean(data?.hasMore && data?.nextPageToken),
              provider: data?.provider || "",
            });
          }
          return merged;
        });
        setNextPageToken(data?.nextPageToken || undefined);
        setHasMore(Boolean(data?.hasMore && data?.nextPageToken));
        setProviderUsed(data?.provider || "");
      } catch (err: any) {
        if (err?.name === "AbortError" && seq !== searchSeqRef.current) return;
        const isTimeout = err?.name === "AbortError";
        const msg = isTimeout
          ? "Search request timed out. Please try again."
          : err?.message === "Failed to fetch"
          ? "Network error: unable to reach the search server. Please check your connection."
          : err?.message || "Unable to fetch YouTube search results.";
        setError(msg);
      } finally {
        clearTimeout(timeoutId);
        if (seq === searchSeqRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [musicOnly, yt]
  );

  const selectSuggestion = useCallback(
    (text: string) => {
      skipNextSuggestRef.current = true;
      setQuery(text);
      setSuggestionsOpen(false);
      setActiveSuggestionIdx(-1);
      runSearch(text);
    },
    [runSearch]
  );

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      setSuggestionsOpen(false);
      setActiveSuggestionIdx(-1);
      return;
    }

    if (!suggestionsOpen || suggestions.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveSuggestionIdx((prev) => (prev < suggestions.length - 1 ? prev + 1 : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveSuggestionIdx((prev) => (prev > 0 ? prev - 1 : suggestions.length - 1));
    } else if (e.key === "Enter" && activeSuggestionIdx >= 0 && suggestions[activeSuggestionIdx]) {
      e.preventDefault();
      selectSuggestion(suggestions[activeSuggestionIdx].text);
    }
  };

  const resolveTrackAudio = useCallback(
    async (
      video: YouTubeVideoItem
    ): Promise<{ song: Song | null; reason?: string }> => {
      if (resolveCacheRef.current.has(video.id)) {
        const cached = resolveCacheRef.current.get(video.id)!;
        if (cached.matched && cached.song) {
          setResolvedSources((prev) => ({ ...prev, [video.id]: "audio" }));
          return { song: cached.song };
        }
        setResolvedSources((prev) => ({ ...prev, [video.id]: "unsupported" }));
        return { song: null, reason: "Exact licensed audio source unavailable" };
      }

      setResolvingId(video.id);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      try {
        const params = new URLSearchParams({
          title: video.title,
          channel: video.channelName || "",
          duration: String(video.durationSeconds || 0),
        });
        const res = await fetch(`/api/youtube/resolve?${params.toString()}`, {
          signal: controller.signal,
          headers: { Accept: "application/json" },
        });
        const data = await res.json().catch(() => null);

        if (res.ok && data?.success && data?.matched && data?.song) {
          const preservedSong: Song = {
            ...data.song,
            id: `yt:${video.id}`,
            name: video.title,
            primaryArtists: video.channelName || data.song.primaryArtists,
            image: video.thumbnail
              ? [{ quality: "500x500", url: video.thumbnail }]
              : data.song.image,
            duration: video.durationSeconds || data.song.duration,
          };
          resolveCacheRef.current.set(video.id, { matched: true, song: preservedSong });
          setResolvedSources((prev) => ({ ...prev, [video.id]: "audio" }));
          return { song: preservedSong };
        }

        const reason =
          data?.reason ||
          data?.message ||
          (res.status === 504
            ? "Audio provider timeout"
            : !res.ok
            ? "Network/provider error"
            : "Exact licensed audio source unavailable");

        if (res.ok && data?.success) {
          resolveCacheRef.current.set(video.id, { matched: false });
        }
        setResolvedSources((prev) => ({ ...prev, [video.id]: "unsupported" }));
        return { song: null, reason };
      } catch (err: any) {
        const reason =
          err?.name === "AbortError" ? "Audio provider timeout" : "Network/provider error";
        setResolvedSources((prev) => ({ ...prev, [video.id]: "unsupported" }));
        return { song: null, reason };
      } finally {
        clearTimeout(timer);
        setResolvingId(null);
      }
    },
    []
  );

  const handlePlayAudioFirst = useCallback(
    async (video: YouTubeVideoItem) => {
      if (resolvingId === video.id) return;
      const { song, reason } = await resolveTrackAudio(video);
      if (song) {
        yt.addRecently?.(video);
        player.playSong(song);
        toast.showToast(`Playing audio: ${song.name}`);
      } else {
        toast.showToast(
          `${reason || "Exact licensed audio source unavailable"} — playing via official YouTube player.`
        );
        yt.playVideo(video, "full");
      }
    },
    [resolvingId, resolveTrackAudio, player, toast, yt]
  );

  const handleQueueAudio = useCallback(
    async (video: YouTubeVideoItem) => {
      if (resolvingId === video.id) return;
      const { song, reason } = await resolveTrackAudio(video);
      if (song) {
        player.addToQueue(song);
        toast.showToast(`Added to queue: ${song.name}`);
      } else {
        toast.showToast(
          `${reason || "Exact licensed audio source unavailable"} — cannot add to audio queue.`
        );
      }
    },
    [resolvingId, resolveTrackAudio, player, toast]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runSearch(query);
  };

  const renderVideoCard = (video: YouTubeVideoItem) => {
    const isResolving = resolvingId === video.id;
    const fav = yt.isFavorite(video.id);
    const resolvedType = resolvedSources[video.id];
    const cachedSong = resolveCacheRef.current.get(video.id)?.song;
    const isAudioActive = Boolean(cachedSong && player.current?.id === cachedSong.id);

    return (
      <div
        key={video.id}
        className={`group flex flex-col bg-white/[.03] hover:bg-white/[.07] border rounded-2xl overflow-hidden transition ${
          isAudioActive ? "border-accent/60 bg-white/[.08]" : "border-white/[.07]"
        }`}
      >
        <button
          type="button"
          onClick={() => handlePlayAudioFirst(video)}
          disabled={isResolving}
          className="relative aspect-video w-full bg-black overflow-hidden text-left"
        >
          <img
            src={video.thumbnail}
            alt={video.title}
            loading="lazy"
            className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
          />
          <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
            <span className="w-11 h-11 rounded-full accent-bg text-white grid place-items-center shadow-lg">
              <Icon name="play" size={18} fill="currentColor" />
            </span>
          </div>
          {video.durationText && (
            <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-[11px] font-semibold text-white tabular-nums">
              {video.durationText}
            </span>
          )}
          {isResolving && (
            <span className="absolute top-2 left-2 px-2.5 py-0.5 rounded-full bg-black/80 text-[10px] font-bold text-white">
              Finding audio...
            </span>
          )}
          {!isResolving && resolvedType === "audio" && (
            <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-emerald-500/90 text-[10px] font-bold text-white">
              {isAudioActive && player.playing ? "Playing Audio" : "Audio Ready"}
            </span>
          )}
          {!isResolving && resolvedType === "unsupported" && (
            <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-red-500/90 text-[10px] font-bold text-white">
              YouTube Player
            </span>
          )}
        </button>

        <div className="p-3.5 flex flex-col justify-between gap-2 flex-1">
          <div className="flex items-start justify-between gap-2">
            <button
              type="button"
              onClick={() => handlePlayAudioFirst(video)}
              disabled={isResolving}
              className="min-w-0 flex-1 text-left"
            >
              <h3 className="text-sm font-semibold text-white line-clamp-2 group-hover:text-accent2 transition">
                {video.title}
              </h3>
              <p className="text-xs text-white/55 truncate mt-1">{video.channelName}</p>
              {(video.viewCountText || video.publishedText) && (
                <p className="text-[11px] text-white/40 truncate mt-0.5">
                  {[video.viewCountText, video.publishedText].filter(Boolean).join(" • ")}
                </p>
              )}
            </button>

            <button
              type="button"
              onClick={() => yt.toggleFavorite(video)}
              className={`w-8 h-8 rounded-full grid place-items-center shrink-0 transition ${
                fav
                  ? "text-pink-400 bg-pink-500/15"
                  : "text-white/45 hover:text-white hover:bg-white/[.08]"
              }`}
              aria-label={fav ? "Remove from YouTube Favorites" : "Add to YouTube Favorites"}
              title={fav ? "Remove from Favorites" : "Save to Favorites"}
            >
              <Icon name="heart" size={15} fill={fav ? "currentColor" : "none"} />
            </button>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => handlePlayAudioFirst(video)}
              disabled={isResolving}
              className="flex-1 py-1.5 px-3 rounded-lg accent-bg text-white text-xs font-bold flex items-center justify-center gap-1.5 hover:opacity-95 transition disabled:opacity-50"
            >
              <Icon name="play" size={12} fill="currentColor" />
              {isResolving
                ? "Loading..."
                : resolvedType === "unsupported"
                ? "Play YouTube"
                : "Play"}
            </button>
            <button
              type="button"
              onClick={() => handleQueueAudio(video)}
              disabled={isResolving || resolvedType === "unsupported"}
              className="py-1.5 px-2.5 rounded-lg bg-white/[.07] hover:bg-white/[.14] text-white/80 text-xs font-semibold transition disabled:opacity-50"
              title="Add audio track to queue"
            >
              + Queue
            </button>
          </div>
        </div>
      </div>
    );
  };

  const showDropdown = suggestionsOpen && query.trim().length >= 2;

  return (
    <div className="max-w-6xl mx-auto py-6 sm:py-8 space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl bg-red-500/15 text-red-400 grid place-items-center shrink-0">
            <Icon name="youtube" size={22} />
          </span>
          <div>
            <h1 className="font-display font-bold text-2xl sm:text-3xl text-white">
              YouTube Music &amp; Discovery
            </h1>
            <p className="text-xs sm:text-sm text-white/55">
              Search songs on YouTube — plays exact licensed audio when available, or official YouTube player
            </p>
          </div>
        </div>

        {yt.currentVideo && (
          <button
            type="button"
            onClick={() => yt.setPlayerMode("full")}
            className="self-start sm:self-auto px-4 py-2 rounded-xl accent-bg text-white text-xs font-bold flex items-center gap-2 shadow-md"
          >
            <Icon name="play" size={14} fill="currentColor" />
            Now Playing (YT)
          </button>
        )}
      </div>

      {/* Search Bar with Live Autocomplete Dropdown */}
      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
        <div ref={searchBoxRef} className="relative flex-1">
          <Icon
            name="search"
            size={17}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/45 pointer-events-none"
          />
          <input
            type="search"
            role="combobox"
            aria-expanded={showDropdown}
            aria-autocomplete="list"
            aria-controls="youtube-suggestions-list"
            value={query}
            onFocus={() => {
              if (query.trim().length >= 2) setSuggestionsOpen(true);
            }}
            onChange={(e) => {
              setQuery(e.target.value);
              setSuggestionsOpen(e.target.value.trim().length >= 2);
            }}
            onKeyDown={handleInputKeyDown}
            placeholder="Search song title, artist, album, or keywords..."
            className="w-full pl-10 pr-4 py-3 rounded-xl bg-white/[.06] border border-white/10 text-sm text-white placeholder-white/40 focus:outline-none focus:border-accent"
          />

          {/* Autocomplete Dropdown */}
          {showDropdown && (
            <div
              id="youtube-suggestions-list"
              role="listbox"
              className="absolute left-0 right-0 top-full mt-1.5 z-30 bg-[#141420] border border-white/15 rounded-xl shadow-2xl overflow-hidden max-h-80 overflow-y-auto"
            >
              {suggestionsLoading && suggestions.length === 0 ? (
                <div className="px-4 py-3 text-xs text-white/60 flex items-center gap-2">
                  <span className="w-3.5 h-3.5 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                  Loading suggestions...
                </div>
              ) : suggestionsError && suggestions.length === 0 ? (
                <div className="px-4 py-3 text-xs text-red-300">
                  {suggestionsError}
                </div>
              ) : suggestions.length === 0 ? (
                <div className="px-4 py-3 text-xs text-white/50">
                  No suggestions found. Press Enter to search YouTube.
                </div>
              ) : (
                <ul className="py-1">
                  {suggestions.map((item, idx) => {
                    const active = idx === activeSuggestionIdx;
                    return (
                      <li key={`${item.kind}-${item.text}-${idx}`}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={active}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            selectSuggestion(item.text);
                          }}
                          className={`w-full px-3.5 py-2.5 text-left flex items-center gap-3 text-sm transition ${
                            active
                              ? "bg-white/[.12] text-white"
                              : "text-white/85 hover:bg-white/[.07]"
                          }`}
                        >
                          <Icon
                            name={item.kind === "recent" ? "timer" : "search"}
                            size={15}
                            className="text-white/45 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-medium">{item.text}</div>
                            {item.subtitle && (
                              <div className="text-[11px] text-white/45 truncate">
                                {item.subtitle}
                              </div>
                            )}
                          </div>
                          {item.kind === "recent" && (
                            <span className="text-[10px] uppercase tracking-wider text-white/40 shrink-0">
                              Recent
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                  {suggestionsLoading && (
                    <li className="px-3.5 py-1.5 text-[11px] text-white/45 border-t border-white/[.06]">
                      Updating suggestions...
                    </li>
                  )}
                </ul>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMusicOnly((m) => !m)}
            className={`px-3.5 py-3 rounded-xl border text-xs font-semibold transition shrink-0 ${
              musicOnly
                ? "accent-bg border-transparent text-white"
                : "bg-white/[.05] border-white/10 text-white/70 hover:text-white"
            }`}
            title="Toggle music-focused results"
          >
            {musicOnly ? "Music Focus: On" : "All Videos"}
          </button>

          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="px-5 py-3 rounded-xl accent-bg text-white text-sm font-bold disabled:opacity-50 transition shrink-0"
          >
            {loading ? "Searching..." : "Search"}
          </button>
        </div>
      </form>

      {/* Search History Chips */}
      {yt.searchHistory.length > 0 && (
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11px] uppercase tracking-wider text-white/40 font-semibold">
            Recent:
          </span>
          {yt.searchHistory.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => {
                skipNextSuggestRef.current = true;
                setQuery(item);
                runSearch(item);
              }}
              className="px-3 py-1 rounded-full bg-white/[.06] hover:bg-white/[.12] text-xs text-white/80 transition"
            >
              {item}
            </button>
          ))}
          <button
            type="button"
            onClick={yt.clearSearchHistory}
            className="text-[11px] text-white/45 hover:text-white/80 ml-1"
          >
            Clear
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-white/[.08] pb-3">
        {(
          [
            { id: "search", label: `Search Results${results.length ? ` (${results.length})` : ""}` },
            { id: "recent", label: `Recently Played (${yt.recently.length})` },
            { id: "favorites", label: `Favorites (${yt.favorites.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition ${
              tab === t.id
                ? "accent-bg text-white"
                : "bg-white/[.05] text-white/65 hover:text-white"
            }`}
          >
            {t.label}
          </button>
        ))}
        {tab === "search" && providerUsed && (
          <span className="ml-auto text-[11px] text-white/40 hidden sm:inline">
            Provider: {providerUsed}
          </span>
        )}
      </div>

      {/* Tab Content */}
      {tab === "search" && (
        <>
          {error && (
            <div className="rounded-2xl bg-red-500/10 border border-red-500/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-sm text-red-200">{error}</p>
              <button
                type="button"
                onClick={() => runSearch(query)}
                className="self-start sm:self-auto px-4 py-1.5 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-xs font-bold text-white"
              >
                Retry
              </button>
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl bg-white/[.04] border border-white/[.06] overflow-hidden animate-pulse"
                >
                  <div className="aspect-video bg-white/[.08]" />
                  <div className="p-3.5 space-y-2">
                    <div className="h-4 bg-white/[.08] rounded w-4/5" />
                    <div className="h-3 bg-white/[.06] rounded w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : results.length > 0 ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {results.map(renderVideoCard)}
              </div>

              {hasMore && nextPageToken && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    disabled={loadingMore}
                    onClick={() => runSearch(query, nextPageToken, true)}
                    className="px-6 py-2.5 rounded-xl bg-white/[.08] hover:bg-white/[.14] text-sm font-semibold text-white disabled:opacity-50 transition"
                  >
                    {loadingMore ? "Loading more..." : "Load More Results"}
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="rounded-2xl bg-white/[.03] border border-white/[.07] p-8 text-center">
              <p className="text-sm text-white/60">
                {hasSearched
                  ? "No YouTube videos matched your search. Try another query."
                  : "Search for any song, artist, or album on YouTube to play it in audio-only mode."}
              </p>
            </div>
          )}
        </>
      )}

      {tab === "recent" && (
        <>
          {yt.recently.length > 0 ? (
            <div className="space-y-4">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={yt.clearRecently}
                  className="text-xs text-white/50 hover:text-white"
                >
                  Clear Recently Played
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {yt.recently.map(renderVideoCard)}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-white/[.03] border border-white/[.07] p-8 text-center text-sm text-white/55">
              No recently played YouTube videos yet.
            </div>
          )}
        </>
      )}

      {tab === "favorites" && (
        <>
          {yt.favorites.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {yt.favorites.map(renderVideoCard)}
            </div>
          ) : (
            <div className="rounded-2xl bg-white/[.03] border border-white/[.07] p-8 text-center text-sm text-white/55">
              Tap the heart icon on any YouTube video to save it to your Favorites.
            </div>
          )}
        </>
      )}
    </div>
  );
}
