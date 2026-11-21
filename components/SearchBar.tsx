"use client";

import React, { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { api, getImage, Song, Album, Artist } from "@/lib/api";
import { usePlayer } from "@/context/PlayerContext";
import { useDownload } from "@/context/DownloadContext";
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
}

export const SearchBar: React.FC<SearchBarProps> = ({
  initialQuery = "",
  placeholder = "Search songs, albums, artists…",
  autoFocus = false,
  className = "",
  isHeader = false,
  onSearchSubmit,
}) => {
  const router = useRouter();
  const player = usePlayer();
  const { offlineSongs } = useDownload();

  const [query, setQuery] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery);
  const [results, setResults] = useState<SearchResults>({ songs: [], artists: [], albums: [] });
  const [loading, setLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [isMobileExpanded, setIsMobileExpanded] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Sync initial query if it changes from props
  useEffect(() => {
    if (initialQuery !== undefined) {
      setQuery(initialQuery);
    }
  }, [initialQuery]);

  // Debounce query changes (250ms for snappy response)
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 250);
    return () => clearTimeout(handler);
  }, [query]);

  // Fetch live autocomplete suggestions
  useEffect(() => {
    if (!debouncedQuery) {
      setResults({ songs: [], artists: [], albums: [] });
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);

    // Fetch songs with full downloadUrls and general artist/album metadata simultaneously
    Promise.allSettled([
      api.searchSongs(debouncedQuery, 1, 6),
      api.search(debouncedQuery),
    ])
      .then(([songsSettled, searchSettled]: any) => {
        if (!active) return;

        const songResults =
          songsSettled.status === "fulfilled" && songsSettled.value?.results
            ? songsSettled.value.results
            : [];

        const searchData =
          searchSettled.status === "fulfilled" ? searchSettled.value : null;

        const fallbackSongs = (searchData?.songs || []).slice(0, 5);
        const combinedSongs = songResults.length > 0 ? songResults.slice(0, 6) : fallbackSongs;

        // Also check if any offline saved song matches
        const offlineMatches = offlineSongs
          .map((r) => r.song)
          .filter((s) =>
            s.name.toLowerCase().includes(debouncedQuery.toLowerCase()) ||
            (s.primaryArtists && s.primaryArtists.toLowerCase().includes(debouncedQuery.toLowerCase()))
          );

        // Deduplicate offline matches with online results
        const finalSongs = [
          ...offlineMatches,
          ...combinedSongs.filter((s) => !offlineMatches.some((off) => off.id === s.id)),
        ].slice(0, 6);

        setResults({
          songs: finalSongs,
          artists: (searchData?.artists || []).slice(0, 3),
          albums: (searchData?.albums || []).slice(0, 3),
        });
        setIsOpen(true);
      })
      .catch(() => {
        if (!active) return;
        setResults({ songs: [], artists: [], albums: [] });
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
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
  ];

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanQ = query.trim();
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
    setResults({ songs: [], artists: [], albums: [] });
    setIsOpen(false);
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
      } else {
        handleSubmit();
      }
    }
  };

  // Highlight matching characters safely
  const highlightMatch = (text: string) => {
    if (!query.trim() || !text) return text;
    try {
      const escaped = query.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(`(${escaped})`, "gi");
      const parts = text.split(regex);
      return parts.map((part, i) =>
        regex.test(part) ? (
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
    results.songs.length > 0 || results.artists.length > 0 || results.albums.length > 0;

  return (
    <div
      ref={containerRef}
      className={`relative w-full ${className} ${
        isMobileExpanded && isHeader
          ? "fixed inset-x-0 top-0 z-50 bg-[#08080c]/98 backdrop-blur-2xl px-4 pt-safe pb-3 border-b border-white/10 shadow-2xl flex flex-col justify-center min-h-[64px]"
          : ""
      }`}
    >
      <form onSubmit={handleSubmit} className="relative flex items-center w-full">
        {/* Mobile expanded back button */}
        {isMobileExpanded && isHeader && (
          <button
            type="button"
            onClick={() => {
              setIsMobileExpanded(false);
              setIsOpen(false);
            }}
            className="md:hidden min-w-[44px] min-h-[44px] -ml-2 grid place-items-center text-white/70 hover:text-white transition active:scale-95"
            aria-label="Back"
          >
            <Icon name="back" size={22} strokeWidth={2.4} />
          </button>
        )}

        {/* Search Icon Container */}
        <div className="absolute left-1 sm:left-2 inset-y-0 min-w-[44px] min-h-[44px] flex items-center justify-center text-white/45 pointer-events-none z-10">
          {loading ? (
            <div className="w-5 h-5 border-2 border-white/20 border-t-accent rounded-full animate-spin" />
          ) : (
            <Icon name="search" size={20} strokeWidth={2.2} />
          )}
        </div>

        {/* Search Input Field */}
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
            setQuery(e.target.value);
            setIsOpen(true);
            setSelectedIndex(-1);
          }}
          onFocus={() => {
            setIsOpen(true);
            if (isHeader) setIsMobileExpanded(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="w-full min-h-[46px] sm:min-h-[44px] bg-white/[.07] hover:bg-white/[.1] focus:bg-[#12121a] border border-white/15 focus:border-accent rounded-full pl-11 sm:pl-12 pr-12 text-[16px] text-white placeholder-white/40 outline-none transition-all duration-200 shadow-inner focus:shadow-lg focus:shadow-accent/20"
        />

        {/* Clear (X) Button */}
        {query.length > 0 && (
          <button
            type="button"
            onClick={handleClear}
            className="absolute right-1 sm:right-2 inset-y-0 min-w-[44px] min-h-[44px] flex items-center justify-center text-white/50 hover:text-white transition active:scale-95 z-10"
            title="Clear search"
            aria-label="Clear search"
          >
            <div className="w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 grid place-items-center">
              <Icon name="close" size={14} strokeWidth={2.5} />
            </div>
          </button>
        )}
      </form>

      {/* Autocomplete Suggestions Dropdown */}
      {isOpen && debouncedQuery && (
        <div className="absolute top-full left-0 right-0 mt-2 z-50 bg-[#12121a]/95 backdrop-blur-2xl border border-white/15 rounded-2xl shadow-2xl overflow-hidden animate-slideUp">
          <div className="max-h-[65vh] sm:max-h-[420px] overflow-y-auto no-scrollbar divide-y divide-white/[.06]">
            {loading && !hasSuggestions && (
              <div className="p-4 text-center text-white/50 text-sm flex items-center justify-center gap-2 min-h-[56px]">
                <div className="w-4 h-4 border-2 border-accent border-t-transparent rounded-full animate-spin" />
                Searching for “{debouncedQuery}”…
              </div>
            )}

            {!loading && !hasSuggestions && (
              <div
                onClick={() => handleSubmit()}
                className="p-4 text-center text-white/60 text-sm hover:bg-white/[.06] cursor-pointer min-h-[56px] flex items-center justify-center gap-2"
              >
                <Icon name="search" size={16} className="text-accent2" />
                Press Enter to search for “{debouncedQuery}”
              </div>
            )}

            {/* Song Suggestions */}
            {results.songs.length > 0 && (
              <div className="p-2">
                <div className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-white/40">
                  Songs
                </div>
                {results.songs.map((song, i) => {
                  const isSelected = selectedIndex === i;
                  return (
                    <div
                      key={`song-${song.id}-${i}`}
                      onClick={() => handleSelectSong(song)}
                      className={`flex items-center gap-3 p-2 px-3 rounded-xl min-h-[48px] cursor-pointer transition ${
                        isSelected
                          ? "bg-accent/25 text-white"
                          : "hover:bg-white/[.07] text-white/90"
                      }`}
                    >
                      <img
                        src={getImage(song, "150x150")}
                        alt=""
                        className="w-10 h-10 rounded-lg object-cover bg-white/5 shrink-0 shadow"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold truncate leading-tight">
                          {highlightMatch(song.name)}
                        </div>
                        <div className="text-xs text-white/45 truncate mt-0.5">
                          {song.primaryArtists || song.album?.name || "Single"}
                        </div>
                      </div>
                      <div className="w-8 h-8 rounded-full bg-accent/20 text-accent2 grid place-items-center shrink-0 hover:scale-105 transition">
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
                <div className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-white/40">
                  Artists
                </div>
                {results.artists.map((artist, i) => {
                  const globalIdx = results.songs.length + i;
                  const isSelected = selectedIndex === globalIdx;
                  return (
                    <div
                      key={`artist-${artist.id}-${i}`}
                      onClick={() => handleSelectArtist(artist)}
                      className={`flex items-center gap-3 p-2 px-3 rounded-xl min-h-[48px] cursor-pointer transition ${
                        isSelected
                          ? "bg-accent/25 text-white"
                          : "hover:bg-white/[.07] text-white/90"
                      }`}
                    >
                      <img
                        src={getImage(artist, "150x150")}
                        alt=""
                        className="w-10 h-10 rounded-full object-cover bg-white/5 shrink-0 shadow"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold truncate leading-tight">
                          {highlightMatch(artist.name)}
                        </div>
                        <div className="text-xs text-white/45 truncate mt-0.5">Artist</div>
                      </div>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-white/10 text-white/60">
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
                <div className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-white/40">
                  Albums
                </div>
                {results.albums.map((album, i) => {
                  const globalIdx = results.songs.length + results.artists.length + i;
                  const isSelected = selectedIndex === globalIdx;
                  return (
                    <div
                      key={`album-${album.id}-${i}`}
                      onClick={() => handleSelectAlbum(album)}
                      className={`flex items-center gap-3 p-2 px-3 rounded-xl min-h-[48px] cursor-pointer transition ${
                        isSelected
                          ? "bg-accent/25 text-white"
                          : "hover:bg-white/[.07] text-white/90"
                      }`}
                    >
                      <img
                        src={getImage(album, "150x150")}
                        alt=""
                        className="w-10 h-10 rounded-lg object-cover bg-white/5 shrink-0 shadow"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold truncate leading-tight">
                          {highlightMatch(album.name)}
                        </div>
                        <div className="text-xs text-white/45 truncate mt-0.5">
                          {album.primaryArtists || (album.year ? `Album • ${album.year}` : "Album")}
                        </div>
                      </div>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-white/10 text-white/60">
                        View
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Bottom Row: Full Search Action */}
            <div
              onClick={() => handleSubmit()}
              className="p-3 px-4 bg-white/[.03] hover:bg-accent/20 cursor-pointer flex items-center justify-between text-sm font-medium text-white/80 hover:text-white transition min-h-[48px]"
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
  );
};

export default SearchBar;
