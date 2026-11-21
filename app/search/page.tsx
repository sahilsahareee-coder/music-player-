"use client";

import React, { useState, useEffect, Suspense, useMemo } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { api, Song } from "@/lib/api";
import { useDownload } from "@/context/DownloadContext";
import SearchBar from "@/components/SearchBar";
import SongRow from "@/components/SongRow";
import ItemGrid from "@/components/ItemGrid";
import LoadingScreen from "@/components/LoadingScreen";
import ErrorState from "@/components/ErrorState";
import Icon from "@/lib/icons";

const QUICK_SEARCHES = [
  "Arijit Singh",
  "Lofi",
  "Punjabi Hits",
  "90s Hindi Hits",
  "Pritam",
  "Romantic Songs",
  "Sidhu Moose Wala",
  "Bollywood Hits",
  "Atif Aslam",
  "Shreya Ghoshal",
];

function SearchContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { offlineSongs } = useDownload();

  const urlQ = searchParams.get("q") || "";
  const [query, setQuery] = useState(urlQ);
  const [globalData, setGlobalData] = useState<any>(null);
  const [songs, setSongs] = useState<Song[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  // Sync with URL param if it changes
  useEffect(() => {
    setQuery(urlQ);
  }, [urlQ]);

  const handleSearchSubmit = (newTerm: string) => {
    const trimmed = newTerm.trim();
    setQuery(trimmed);
    router.replace(`/search?q=${encodeURIComponent(trimmed)}`);
  };

  // Perform search query whenever `query` or `retryKey` changes
  useEffect(() => {
    const cleanQ = query.trim();
    if (!cleanQ) {
      setGlobalData(null);
      setSongs([]);
      setLoading(false);
      setError(null);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);

    Promise.allSettled([api.search(cleanQ), api.searchSongs(cleanQ, 1, 40)])
      .then(([searchSettled, songsSettled]: any) => {
        if (!active) return;

        const globalInfo =
          searchSettled.status === "fulfilled" ? searchSettled.value : null;
        const songsInfo =
          songsSettled.status === "fulfilled" ? songsSettled.value : null;

        const returnedSongs = songsInfo?.results || globalInfo?.songs || [];
        setGlobalData(globalInfo);
        setSongs(returnedSongs);

        if (!globalInfo && !songsInfo) {
          setError("Could not connect to search server. Check internet.");
        }
      })
      .catch((err) => {
        if (active) setError(err?.message || "Failed to search");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [query, retryKey]);

  // Find any matching offline downloaded songs
  const offlineMatches = useMemo(() => {
    const cleanQ = query.trim().toLowerCase();
    if (!cleanQ) return [];
    return offlineSongs
      .map((r) => r.song)
      .filter(
        (s) =>
          s.name.toLowerCase().includes(cleanQ) ||
          (s.primaryArtists && s.primaryArtists.toLowerCase().includes(cleanQ)) ||
          (s.album?.name && s.album.name.toLowerCase().includes(cleanQ))
      );
  }, [query, offlineSongs]);

  const artists = globalData?.artists || [];
  const albums = globalData?.albums || [];
  const playlists = globalData?.playlists || [];

  const hasAnyResults =
    songs.length > 0 ||
    artists.length > 0 ||
    albums.length > 0 ||
    playlists.length > 0 ||
    offlineMatches.length > 0;

  return (
    <div className="space-y-6 pt-3 sm:pt-5 pb-16">
      {/* Search Input Bar (Prominent on all screen sizes) */}
      <div className="max-w-2xl mx-auto mb-4">
        <SearchBar
          initialQuery={query}
          placeholder="Search songs, artists, albums…"
          onSearchSubmit={handleSearchSubmit}
        />
      </div>

      {/* Quick Suggestions Chips when query is empty */}
      {!query.trim() && (
        <div className="pt-2 max-w-2xl mx-auto">
          <h2 className="font-display font-bold text-lg sm:text-xl mb-4 text-white/90 flex items-center gap-2">
            <Icon name="trendup" size={18} className="text-accent2" />
            Popular Searches
          </h2>
          <div className="flex flex-wrap gap-2.5 sm:gap-3">
            {QUICK_SEARCHES.map((term) => (
              <button
                key={term}
                onClick={() => handleSearchSubmit(term)}
                className="bg-white/[.07] hover:bg-accent active:scale-95 text-white/90 hover:text-white px-4 sm:px-5 py-2.5 sm:py-3 rounded-full text-sm sm:text-base font-semibold transition shadow-sm"
              >
                {term}
              </button>
            ))}
          </div>

          {/* If there are downloaded songs, show a shortcut to offline downloads */}
          {offlineSongs.length > 0 && (
            <div className="mt-8 p-4 rounded-2xl bg-white/[.03] border border-white/[.08] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 grid place-items-center">
                  <Icon name="download" size={20} strokeWidth={2.4} />
                </span>
                <div>
                  <div className="font-semibold text-sm text-white">Your Offline Library</div>
                  <div className="text-xs text-white/45">{offlineSongs.length} downloaded song(s)</div>
                </div>
              </div>
              <button
                onClick={() => router.push("/downloads")}
                className="px-4 py-2 rounded-full accent-bg text-white text-xs font-bold hover:scale-105 transition"
              >
                View
              </button>
            </div>
          )}
        </div>
      )}

      {loading && <LoadingScreen fullscreen={false} label={`Searching “${query}”…`} />}

      {/* Show Error only if no offline matches exist */}
      {error && !loading && offlineMatches.length === 0 && (
        <ErrorState
          title="Search couldn't reach server"
          message={error}
          onRetry={() => setRetryKey((k) => k + 1)}
          retryLabel="Retry search"
        />
      )}

      {/* Results View */}
      {!loading && query.trim() && (
        <>
          {!hasAnyResults && !error ? (
            <div className="min-h-[45vh] grid place-items-center text-center animate-fade-in">
              <div className="px-6 max-w-sm">
                <div className="w-14 h-14 rounded-full bg-white/[.04] grid place-items-center mx-auto mb-3 text-white/30">
                  <Icon name="search" size={24} />
                </div>
                <h1 className="font-display font-bold text-xl sm:text-2xl text-white">
                  No results for “{query}”
                </h1>
                <p className="text-white/50 mt-2 text-xs sm:text-sm">
                  Try checking the spelling or searching for a different song, artist, or album.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-8 animate-fade-in">
              <div className="flex items-center justify-between">
                <h1 className="font-display font-bold text-xl sm:text-2xl text-white">
                  Results for “{query}”
                </h1>
                <button
                  onClick={() => handleSearchSubmit("")}
                  className="text-xs text-white/50 hover:text-white transition"
                >
                  Clear search
                </button>
              </div>

              {/* Offline Matches first if available */}
              {offlineMatches.length > 0 && (
                <section className="p-3 sm:p-4 rounded-2xl bg-emerald-500/[.06] border border-emerald-500/20">
                  <h2 className="font-display font-bold text-lg mb-3 text-emerald-400 flex items-center gap-2">
                    <Icon name="check" size={16} strokeWidth={2.8} />
                    Downloaded in App ({offlineMatches.length})
                  </h2>
                  <div className="flex flex-col">
                    {offlineMatches.map((song, i) => (
                      <SongRow key={`off-${song.id || i}`} song={song} index={i} queue={offlineMatches} />
                    ))}
                  </div>
                </section>
              )}

              {/* Artists */}
              {artists.length > 0 && (
                <section>
                  <h2 className="font-display font-bold text-xl mb-4 text-white">Artists</h2>
                  <ItemGrid items={artists} isArtist={true} />
                </section>
              )}

              {/* Songs */}
              {songs.length > 0 && (
                <section>
                  <h2 className="font-display font-bold text-xl mb-4 text-white">Songs</h2>
                  <div className="flex flex-col">
                    {songs.map((song, i) => (
                      <SongRow key={song.id || i} song={song} index={i} queue={songs} />
                    ))}
                  </div>
                </section>
              )}

              {/* Albums */}
              {albums.length > 0 && (
                <section>
                  <h2 className="font-display font-bold text-xl mb-4 text-white">Albums</h2>
                  <ItemGrid items={albums} />
                </section>
              )}

              {/* Playlists */}
              {playlists.length > 0 && (
                <section>
                  <h2 className="font-display font-bold text-xl mb-4 text-white">Playlists</h2>
                  <ItemGrid items={playlists} />
                </section>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<LoadingScreen fullscreen={false} />}>
      <SearchContent />
    </Suspense>
  );
}
