"use client";

import React, { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { api, getImage, Song, Album, Artist, Playlist } from "@/lib/api";
import {
  normalizeQuery,
  extractArray,
  normalizeSong,
  normalizeArtist,
  normalizeAlbum,
  normalizePlaylist,
  dedupeById,
  rankSongs,
  filterOfflineSongs,
} from "@/lib/search";
import { usePlayer } from "@/context/PlayerContext";
import { useDownload } from "@/context/DownloadContext";
import { useNetworkStatus } from "@/lib/useNetworkStatus";
import Icon from "@/lib/icons";

interface SearchBarProps {
  initialQuery?: string;
  placeholder?: string;
  autoFocus?: boolean;
  className?: string;
  isHeader?: boolean;
  onSearchSubmit?: (query: string) => void;
}

interface SearchResults {
  songs: Song[];
  artists: Artist[];
  albums: Album[];
  playlists: Playlist[];
}

const EMPTY_RESULTS: SearchResults = {
  songs: [],
  artists: [],
  albums: [],
  playlists: [],
};

export const SearchBar: React.FC<SearchBarProps> = ({
  initialQuery = "",
  placeholder = "Search songs, artists, or albums...",
  autoFocus = false,
  className = "",
  isHeader = false,
  onSearchSubmit,
}) => {
  const router = useRouter();
  const player = usePlayer();
  const { offlineSongs } = useDownload();
  const { isOffline } = useNetworkStatus();

  const [query, setQuery] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(normalizeQuery(initialQuery));
  const [results, setResults] = useState<SearchResults>(EMPTY_RESULTS);
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isMobileExpanded, setIsMobileExpanded] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [mounted, setMounted] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Sync initial query if it changes from props
  useEffect(() => {
    if (initialQuery !== undefined) {
      setQuery(initialQuery);
      setDebouncedQuery(normalizeQuery(initialQuery));
    }
  }, [initialQuery]);

  // Debounce query changes (250ms)
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedQuery(normalizeQuery(query));
    }, 250);
    return () => clearTimeout(handler);
  }, [query]);

  // Fetch live autocomplete suggestions with AbortController to prevent stale overwrites
  useEffect(() => {
    if (!debouncedQuery) {
      setResults(EMPTY_RESULTS);
      setLoading(false);
      setSearchError(null);
      return;
    }

    const controller = new AbortController();
    let active = true;
    setLoading(true);
    setSearchError(null);

    Promise.allSettled([
      isOffline ? Promise.reject(new Error("Offline")) : api.searchSongs(debouncedQuery, 1, 12, controller.signal),
      isOffline ? Promise.reject(new Error("Offline")) : api.search(debouncedQuery, controller.signal),
    ])
      .then(([songsSettled, searchSettled]) => {
        if (!active || controller.signal.aborted) return;

        const songsOk = songsSettled.status === "fulfilled";
        const searchOk = searchSettled.status === "fulfilled";

        const rawSongList = songsOk ? extractArray(songsSettled.value) : [];
        const searchData = searchOk ? searchSettled.value : null;
        const fallbackSongs = extractArray(searchData, "songs");

        const onlineSongs = [...rawSongList, ...fallbackSongs]
          .map(normalizeSong)
          .filter((s): s is Song => s !== null);

        const offlineMatches = filterOfflineSongs(offlineSongs, debouncedQuery);
        const rankedSongs = rankSongs([...offlineMatches, ...onlineSongs], debouncedQuery);

        const rawArtists = extractArray(searchData, "artists")
          .map(normalizeArtist)
          .filter((a): a is Artist => a !== null);

        const rawAlbums = extractArray(searchData, "albums")
          .map(normalizeAlbum)
          .filter((a): a is Album => a !== null);

        const rawPlaylists = extractArray(searchData, "playlists")
          .map(normalizePlaylist)
          .filter((p): p is Playlist => p !== null);

        if (!songsOk && !searchOk && offlineMatches.length === 0) {
          const reason = isOffline
            ? "Offline — no matching downloaded songs"
            : (songsSettled.status === "rejected" && songsSettled.reason?.message) ||
              (searchSettled.status === "rejected" && searchSettled.reason?.message) ||
              "Search failed. Check your connection.";
          setSearchError(reason);
        }

        setResults({
          songs: rankedSongs.slice(0, 6),
          artists: dedupeById(rawArtists).slice(0, 3),
          albums: dedupeById(rawAlbums).slice(0, 3),
          playlists: dedupeById(rawPlaylists).slice(0, 2),
        });
        setSelectedIndex(-1);
      })
      .catch((err: any) => {
        if (!active || err?.name === "AbortError") return;
        setResults(EMPTY_RESULTS);
        setSearchError(err?.message || "Failed to search");
      })
      .finally(() => {
        if (active && !controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [debouncedQuery, offlineSongs]);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        if (isMobileExpanded && !query.trim()) {
          setIsMobileExpanded(false);
        }
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
    };
  }, [isMobileExpanded, query]);

  // Flattened items for keyboard navigation
  const allItems = [
    ...results.songs.map((s) => ({ type: "song" as const, data: s })),
    ...results.artists.map((a) => ({ type: "artist" as const, data: a })),
    ...results.albums.map((al) => ({ type: "album" as const, data: al })),
    ...results.playlists.map((pl) => ({ type: "playlist" as const, data: pl })),
  ];

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanQ = normalizeQuery(query);
    if (!cleanQ) return;

    setIsOpen(false);
    setIsMobileExpanded(false);
    inputRef.current?.blur();

    if (onSearchSubmit) {
      onSearchSubmit(cleanQ);
    } else {
      router.push(`/search?q=${encodeURIComponent(cleanQ)}`);
    }
  };

  const handleClear = () => {
    setQuery("");
    setDebouncedQuery("");
    setResults(EMPTY_RESULTS);
    setSearchError(null);
    setSelectedIndex(-1);
    setIsOpen(false);
    if (onSearchSubmit) {
      onSearchSubmit("");
    }
    inputRef.current?.focus();
  };

  const handleSelectSong = (song: Song) => {
    setIsOpen(false);
    setIsMobileExpanded(false);
    inputRef.current?.blur();
    player.playSong(song);
  };

  const handleSelectArtist = (artist: Artist) => {
    setIsOpen(false);
    setIsMobileExpanded(false);
    inputRef.current?.blur();
    router.push(`/artist/${artist.id}`);
  };

  const handleSelectAlbum = (album: Album) => {
    setIsOpen(false);
    setIsMobileExpanded(false);
    inputRef.current?.blur();
    router.push(`/album/${album.id}`);
  };

  const handleSelectPlaylist = (playlist: Playlist) => {
    setIsOpen(false);
    setIsMobileExpanded(false);
    inputRef.current?.blur();
    router.push(`/playlist/${playlist.id}`);
  };

  // Keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      setIsOpen(false);
      setIsMobileExpanded(false);
      inputRef.current?.blur();
      return;
    }

    if (!isOpen || allItems.length === 0) {
      if (e.key === "Enter") handleSubmit();
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev < allItems.length - 1 ? prev + 1 : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev > 0 ? prev - 1 : allItems.length - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (selectedIndex >= 0 && selectedIndex < allItems.length) {
        const item = allItems[selectedIndex];
        if (item.type === "song") handleSelectSong(item.data as Song);
        else if (item.type === "artist") handleSelectArtist(item.data as Artist);
        else if (item.type === "album") handleSelectAlbum(item.data as Album);
        else if (item.type === "playlist") handleSelectPlaylist(item.data as Playlist);
      } else {
        handleSubmit();
      }
    }
  };

  // Highlight matching words safely without stateful /g regex bug
  const highlightMatch = (text: string) => {
    const cleanQ = normalizeQuery(query);
    if (!cleanQ || !text) return text;
    try {
      const tokens = Array.from(
        new Set(
          cleanQ
            .split(" ")
            .map((t) => t.trim())
            .filter((t) => t.length >= 2)
        )
      ).sort((a, b) => b.length - a.length);

      const patternTerms = tokens.length > 0 ? tokens : [cleanQ];
      const escaped = patternTerms
        .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
        .join("|");
      const splitRegex = new RegExp(`(${escaped})`, "gi");
      const checkRegex = new RegExp(`^(?:${escaped})$`, "i");
      const parts = text.split(splitRegex);
      return parts.map((part, i) =>
        checkRegex.test(part) ? (
          <span key={i} className="text-accent2 font-bold">
            {part}
          </span>
        ) : (
          part
        )
      );
    } catch {
      return text;
    }
  };

  const hasSuggestions =
    results.songs.length > 0 ||
    results.artists.length > 0 ||
    results.albums.length > 0 ||
    results.playlists.length > 0;

  const dropdownVisible = isOpen && Boolean(debouncedQuery);

  return (
    <>
      {/* Translucent backdrop behind search bar & suggestions dropdown */}
      {mounted &&
        dropdownVisible &&
        createPortal(
          <div
            aria-hidden="true"
            onMouseDown={(e) => {
              e.preventDefault();
              setIsOpen(false);
              setIsMobileExpanded(false);
              inputRef.current?.blur();
            }}
            onClick={() => {
              setIsOpen(false);
              setIsMobileExpanded(false);
              inputRef.current?.blur();
            }}
            className="fixed inset-0 z-[35] bg-black/60 backdrop-blur-[2px] animate-fade-in"
          />,
          document.body
        )}

      <div
        ref={containerRef}
        className={`relative w-full ${dropdownVisible || isMobileExpanded ? "z-50" : ""} ${className} ${
          isMobileExpanded && isHeader
            ? "max-md:fixed max-md:inset-x-0 max-md:top-0 max-md:z-50 max-md:bg-[#08080c]/98 max-md:backdrop-blur-2xl max-md:px-3 max-md:pt-safe max-md:pb-2.5 max-md:border-b max-md:border-white/10 max-md:shadow-2xl max-md:flex max-md:flex-col max-md:justify-center max-md:min-h-[64px]"
            : ""
        }`}
      >
      <form onSubmit={handleSubmit} className="relative flex items-center gap-1.5 w-full">
        {/* Mobile expanded back button */}
        {isMobileExpanded && isHeader && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setIsMobileExpanded(false);
              setIsOpen(false);
              inputRef.current?.blur();
            }}
            className="md:hidden min-w-[40px] min-h-[40px] shrink-0 grid place-items-center text-white/80 hover:text-white transition active:scale-95 rounded-full hover:bg-white/10"
            aria-label="Back"
          >
            <Icon name="back" size={20} strokeWidth={2.4} />
          </button>
        )}

        <div className="relative flex-1 min-w-0 flex items-center">
          {/* Search Icon Container */}
          <div className="absolute left-1.5 sm:left-3.5 inset-y-0 min-w-[36px] sm:min-w-[44px] flex items-center justify-center text-white/80 pointer-events-none z-10">
            {loading ? (
              <div className="w-4 h-4 sm:w-5 sm:h-5 border-2 border-white/20 border-t-accent rounded-full animate-spin" />
            ) : (
              <Icon name="search" size={18} strokeWidth={2.5} />
            )}
          </div>

          {/* Search Input Field (16px font prevents iOS Safari auto-zoom) */}
          <input
            ref={inputRef}
            type="search"
            inputMode="search"
            enterKeyHint="search"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            value={query}
            autoFocus={autoFocus}
            onChange={(e) => {
              const val = e.target.value;
              setQuery(val);
              setIsOpen(!!normalizeQuery(val));
              setSelectedIndex(-1);
            }}
            onFocus={() => {
              if (normalizeQuery(query)) {
                setIsOpen(true);
              }
              if (isHeader) setIsMobileExpanded(true);
            }}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            aria-label="Search music"
            className="w-full min-h-[44px] sm:min-h-[50px] bg-[#14141f] hover:bg-[#1a1a27] focus:bg-[#0f0f18] border border-white/20 focus:border-accent rounded-full pl-10 sm:pl-14 pr-10 sm:pr-12 text-[16px] text-white font-medium placeholder:text-zinc-400 placeholder:text-[14px] sm:placeholder:text-[15px] placeholder:font-normal outline-none transition-all duration-200 shadow-md focus:shadow-xl focus:shadow-accent/25"
          />

          {/* Clear (X) Button */}
          {query.length > 0 && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleClear}
              className="absolute right-0.5 sm:right-2 inset-y-0 min-w-[40px] sm:min-w-[44px] flex items-center justify-center text-white/70 hover:text-white transition active:scale-95 z-10"
              title="Clear search"
              aria-label="Clear search"
            >
              <div className="w-6 h-6 rounded-full bg-white/15 hover:bg-white/25 grid place-items-center">
                <Icon name="close" size={13} strokeWidth={2.6} />
              </div>
            </button>
          )}
        </div>
      </form>

      {/* Autocomplete Suggestions Dropdown */}
      {dropdownVisible && (
        <div
          className={`absolute top-full left-0 right-0 mt-2 z-50 bg-[#12121c]/98 backdrop-blur-2xl border border-white/15 rounded-2xl shadow-2xl overflow-hidden animate-slideUp ${
            isMobileExpanded && isHeader ? "max-md:mx-3" : ""
          }`}
        >
          <div className="max-h-[min(60vh,calc(100dvh-130px))] sm:max-h-[min(450px,calc(100dvh-140px))] overflow-y-auto overscroll-contain no-scrollbar divide-y divide-white/[.06]">
            {loading && !hasSuggestions && (
              <div className="p-4 text-center text-white/60 text-sm flex items-center justify-center gap-2 min-h-[56px]">
                <div className="w-4 h-4 border-2 border-accent border-t-transparent rounded-full animate-spin" />
                Searching for “{debouncedQuery}”…
              </div>
            )}

            {!loading && searchError && !hasSuggestions && (
              <div className="p-4 text-center text-rose-300/90 text-sm flex flex-col items-center gap-2">
                <span>{searchError}</span>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleSubmit()}
                  className="text-xs px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition"
                >
                  Open full search
                </button>
              </div>
            )}

            {!loading && !searchError && !hasSuggestions && (
              <div
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleSubmit()}
                className="p-4 text-center text-white/70 text-sm hover:bg-white/[.06] cursor-pointer min-h-[56px] flex items-center justify-center gap-2"
              >
                <Icon name="search" size={16} className="text-accent2" />
                No quick matches — press Enter to search “{debouncedQuery}”
              </div>
            )}

            {/* Song Suggestions */}
            {results.songs.length > 0 && (
              <div className="p-2">
                <div className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-white/50">
                  Songs
                </div>
                {results.songs.map((song, i) => {
                  const isSelected = selectedIndex === i;
                  return (
                    <div
                      key={`song-${song.id}-${i}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleSelectSong(song)}
                      className={`flex items-center gap-3 p-2.5 px-3 rounded-xl min-h-[50px] cursor-pointer transition select-none ${
                        isSelected
                          ? "bg-accent/30 text-white"
                          : "hover:bg-white/[.08] active:bg-white/[.12] text-white/95"
                      }`}
                    >
                      <img
                        src={getImage(song, "150x150")}
                        alt=""
                        className="w-10 h-10 rounded-lg object-cover bg-white/5 shrink-0 shadow"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold truncate leading-tight text-white">
                          {highlightMatch(song.name)}
                        </div>
                        <div className="text-xs text-white/55 truncate mt-0.5">
                          {highlightMatch(song.primaryArtists || song.album?.name || "Single")}
                        </div>
                      </div>
                      <div className="w-8 h-8 rounded-full bg-accent/20 hover:bg-accent text-accent2 hover:text-white grid place-items-center shrink-0 transition">
                        <Icon name="play" size={13} fill="currentColor" />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Artist Suggestions */}
            {results.artists.length > 0 && (
              <div className="p-2">
                <div className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-white/50">
                  Artists
                </div>
                {results.artists.map((artist, i) => {
                  const globalIdx = results.songs.length + i;
                  const isSelected = selectedIndex === globalIdx;
                  return (
                    <div
                      key={`artist-${artist.id}-${i}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleSelectArtist(artist)}
                      className={`flex items-center gap-3 p-2.5 px-3 rounded-xl min-h-[50px] cursor-pointer transition select-none ${
                        isSelected
                          ? "bg-accent/30 text-white"
                          : "hover:bg-white/[.08] active:bg-white/[.12] text-white/95"
                      }`}
                    >
                      <img
                        src={getImage(artist, "150x150")}
                        alt=""
                        className="w-10 h-10 rounded-full object-cover bg-white/5 shrink-0 shadow"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold truncate leading-tight text-white">
                          {highlightMatch(artist.name)}
                        </div>
                        <div className="text-xs text-white/55 truncate mt-0.5">Artist</div>
                      </div>
                      <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-white/10 text-white/70">
                        View
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Album Suggestions */}
            {results.albums.length > 0 && (
              <div className="p-2">
                <div className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-white/50">
                  Albums
                </div>
                {results.albums.map((album, i) => {
                  const globalIdx = results.songs.length + results.artists.length + i;
                  const isSelected = selectedIndex === globalIdx;
                  return (
                    <div
                      key={`album-${album.id}-${i}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleSelectAlbum(album)}
                      className={`flex items-center gap-3 p-2.5 px-3 rounded-xl min-h-[50px] cursor-pointer transition select-none ${
                        isSelected
                          ? "bg-accent/30 text-white"
                          : "hover:bg-white/[.08] active:bg-white/[.12] text-white/95"
                      }`}
                    >
                      <img
                        src={getImage(album, "150x150")}
                        alt=""
                        className="w-10 h-10 rounded-lg object-cover bg-white/5 shrink-0 shadow"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold truncate leading-tight text-white">
                          {highlightMatch(album.name)}
                        </div>
                        <div className="text-xs text-white/55 truncate mt-0.5">
                          {album.primaryArtists || (album.year ? `Album • ${album.year}` : "Album")}
                        </div>
                      </div>
                      <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-white/10 text-white/70">
                        View
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Playlist Suggestions */}
            {results.playlists.length > 0 && (
              <div className="p-2">
                <div className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-white/50">
                  Playlists
                </div>
                {results.playlists.map((playlist, i) => {
                  const globalIdx =
                    results.songs.length + results.artists.length + results.albums.length + i;
                  const isSelected = selectedIndex === globalIdx;
                  return (
                    <div
                      key={`playlist-${playlist.id}-${i}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleSelectPlaylist(playlist)}
                      className={`flex items-center gap-3 p-2.5 px-3 rounded-xl min-h-[50px] cursor-pointer transition select-none ${
                        isSelected
                          ? "bg-accent/30 text-white"
                          : "hover:bg-white/[.08] active:bg-white/[.12] text-white/95"
                      }`}
                    >
                      <img
                        src={getImage(playlist, "150x150")}
                        alt=""
                        className="w-10 h-10 rounded-lg object-cover bg-white/5 shrink-0 shadow"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold truncate leading-tight text-white">
                          {highlightMatch(playlist.name)}
                        </div>
                        <div className="text-xs text-white/55 truncate mt-0.5">
                          {playlist.subtitle || "Playlist"}
                        </div>
                      </div>
                      <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-white/10 text-white/70">
                        View
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Bottom Row: Full Search Action */}
            <div
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleSubmit()}
              className="p-3.5 px-4 bg-white/[.04] hover:bg-accent/25 cursor-pointer flex items-center justify-between text-sm font-medium text-white/90 hover:text-white transition min-h-[48px]"
            >
              <div className="flex items-center gap-2 truncate">
                <Icon name="search" size={16} className="text-accent2 shrink-0" />
                <span className="truncate">
                  See all results for <strong className="text-white">“{query}”</strong>
                </span>
              </div>
              <span className="text-xs text-white/50 shrink-0 ml-2">↵ Enter</span>
            </div>
          </div>
        </div>
      )}
      </div>
    </>
  );
};

export default SearchBar;
