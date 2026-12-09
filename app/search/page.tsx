"use client";

import React, { useState, useEffect, Suspense, useMemo } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { api, Song, Artist, Album, Playlist } from "@/lib/api";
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
  scoreMatch,
} from "@/lib/search";
import { getCachedEntitiesByType } from "@/lib/offlineStorage";
import { useNetworkStatus } from "@/lib/useNetworkStatus";
import { useDownload } from "@/context/DownloadContext";
import SearchBar from "@/components/SearchBar";
import SongRow from "@/components/SongRow";
import ItemGrid from "@/components/ItemGrid";
import LoadingScreen from "@/components/LoadingScreen";
import ErrorState from "@/components/ErrorState";
import Icon from "@/lib/icons";

const QUICK_SEARCHES = [
  "Arijit Singh",
  "Believer",
  "Lofi",
  "Punjabi Hits",
  "90s Hindi Hits",
  "Pritam",
  "Romantic Songs",
  "Sidhu Moose Wala",
  "Atif Aslam",
  "Shreya Ghoshal",
];

const MUSIC_CATEGORIES = [
  { label: "Romantic", query: "romantic hindi" },
  { label: "Party", query: "party anthems" },
  { label: "Sad", query: "sad songs" },
  { label: "Hip Hop", query: "hip hop" },
  { label: "Rock", query: "rock hits" },
  { label: "Pop", query: "pop hits" },
  { label: "Classical", query: "classical indian" },
  { label: "Bollywood", query: "bollywood hits" },
];

type SearchTab = "all" | "songs" | "artists" | "albums" | "playlists";

const PAGE_SIZE = 25;

function SearchContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { offlineSongs } = useDownload();
  const { isOffline } = useNetworkStatus();

  const urlQ = searchParams.get("q") || "";
  const [query, setQuery] = useState(urlQ);
  const [activeTab, setActiveTab] = useState<SearchTab>("all");

  const [songs, setSongs] = useState<Song[]>([]);
  const [artists, setArtists] = useState<Artist[]>([]);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);

  const [songPage, setSongPage] = useState(1);
  const [hasMoreSongs, setHasMoreSongs] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  // Sync with URL param if it changes
  useEffect(() => {
    setQuery(urlQ);
    setActiveTab("all");
  }, [urlQ]);

  const handleSearchSubmit = (newTerm: string) => {
    const cleaned = normalizeQuery(newTerm);
    setQuery(cleaned);
    setActiveTab("all");
    if (cleaned) {
      router.replace(`/search?q=${encodeURIComponent(cleaned)}`);
    } else {
      router.replace("/search");
    }
  };

  // Perform search query whenever `query` or `retryKey` changes
  useEffect(() => {
    const cleanQ = normalizeQuery(query);
    if (!cleanQ) {
      setSongs([]);
      setArtists([]);
      setAlbums([]);
      setPlaylists([]);
      setSongPage(1);
      setHasMoreSongs(false);
      setLoading(false);
      setError(null);
      return;
    }

    const controller = new AbortController();
    let active = true;
    setLoading(true);
    setError(null);
    setSongPage(1);
    setHasMoreSongs(false);

    Promise.allSettled([
      isOffline ? Promise.reject(new Error("Offline")) : api.search(cleanQ, controller.signal),
      isOffline ? Promise.reject(new Error("Offline")) : api.searchSongs(cleanQ, 1, PAGE_SIZE, controller.signal),
      isOffline ? Promise.reject(new Error("Offline")) : api.searchArtists(cleanQ, 1, 12, controller.signal),
      isOffline ? Promise.reject(new Error("Offline")) : api.searchAlbums(cleanQ, 1, 12, controller.signal),
      isOffline ? Promise.reject(new Error("Offline")) : api.searchPlaylists(cleanQ, 1, 12, controller.signal),
    ])
      .then(async ([globalSettled, songsSettled, artistsSettled, albumsSettled, playlistsSettled]) => {
        if (!active || controller.signal.aborted) return;

        const anySucceeded = [
          globalSettled,
          songsSettled,
          artistsSettled,
          albumsSettled,
          playlistsSettled,
        ].some((r) => r.status === "fulfilled");

        if (!anySucceeded) {
          // Offline fallback: search locally cached artists, albums, playlists in IndexedDB
          const [cachedArtistsRaw, cachedAlbumsRaw, cachedPlaylistsRaw] = await Promise.all([
            getCachedEntitiesByType<any>("artist"),
            getCachedEntitiesByType<any>("album"),
            getCachedEntitiesByType<any>("playlist"),
          ]);
          if (!active || controller.signal.aborted) return;

          const matchedArtists = dedupeById(
            cachedArtistsRaw
              .map(normalizeArtist)
              .filter((a): a is Artist => a !== null && scoreMatch(a.name, cleanQ) > 0)
          );
          const matchedAlbums = dedupeById(
            cachedAlbumsRaw
              .map(normalizeAlbum)
              .filter(
                (a): a is Album =>
                  a !== null &&
                  (scoreMatch(a.name, cleanQ) > 0 || scoreMatch(a.primaryArtists || "", cleanQ) > 0)
              )
          );
          const matchedPlaylists = dedupeById(
            cachedPlaylistsRaw
              .map(normalizePlaylist)
              .filter((p): p is Playlist => p !== null && scoreMatch(p.name, cleanQ) > 0)
          );

          setSongs([]);
          setArtists(matchedArtists);
          setAlbums(matchedAlbums);
          setPlaylists(matchedPlaylists);
          setHasMoreSongs(false);
          setError(
            isOffline
              ? "You are offline — showing downloaded songs and cached library items."
              : "Could not connect to search server. Showing offline & cached matches."
          );
          return;
        }

        const globalInfo = globalSettled.status === "fulfilled" ? globalSettled.value : null;
        const songsInfo = songsSettled.status === "fulfilled" ? songsSettled.value : null;
        const artistsInfo = artistsSettled.status === "fulfilled" ? artistsSettled.value : null;
        const albumsInfo = albumsSettled.status === "fulfilled" ? albumsSettled.value : null;
        const playlistsInfo = playlistsSettled.status === "fulfilled" ? playlistsSettled.value : null;

        const directSongs = extractArray(songsInfo)
          .map(normalizeSong)
          .filter((s): s is Song => s !== null);
        const globalSongs = extractArray(globalInfo, "songs")
          .map(normalizeSong)
          .filter((s): s is Song => s !== null);
        const mergedSongs = rankSongs([...directSongs, ...globalSongs], cleanQ);

        const directArtists = extractArray(artistsInfo)
          .map(normalizeArtist)
          .filter((a): a is Artist => a !== null);
        const globalArtists = extractArray(globalInfo, "artists")
          .map(normalizeArtist)
          .filter((a): a is Artist => a !== null);
        const mergedArtists = dedupeById([...globalArtists, ...directArtists]);

        const directAlbums = extractArray(albumsInfo)
          .map(normalizeAlbum)
          .filter((a): a is Album => a !== null);
        const globalAlbums = extractArray(globalInfo, "albums")
          .map(normalizeAlbum)
          .filter((a): a is Album => a !== null);
        const mergedAlbums = dedupeById([...globalAlbums, ...directAlbums]);

        const directPlaylists = extractArray(playlistsInfo)
          .map(normalizePlaylist)
          .filter((p): p is Playlist => p !== null);
        const globalPlaylists = extractArray(globalInfo, "playlists")
          .map(normalizePlaylist)
          .filter((p): p is Playlist => p !== null);
        const mergedPlaylists = dedupeById([...globalPlaylists, ...directPlaylists]);

        setSongs(mergedSongs);
        setArtists(mergedArtists);
        setAlbums(mergedAlbums);
        setPlaylists(mergedPlaylists);
        setHasMoreSongs(directSongs.length >= PAGE_SIZE);

        if (!anySucceeded) {
          setError("Could not connect to search server. Check your internet connection.");
        }
      })
      .catch((err: any) => {
        if (!active || err?.name === "AbortError") return;
        setError(err?.message || "Failed to search");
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
  }, [query, retryKey, isOffline]);

  const handleLoadMoreSongs = async () => {
    const cleanQ = normalizeQuery(query);
    if (!cleanQ || loadingMore || !hasMoreSongs) return;

    const nextPage = songPage + 1;
    setLoadingMore(true);
    try {
      const res = await api.searchSongs(cleanQ, nextPage, PAGE_SIZE);
      const nextSongs = extractArray(res)
        .map(normalizeSong)
        .filter((s): s is Song => s !== null);

      setSongs((prev) => dedupeById([...prev, ...nextSongs]));
      setSongPage(nextPage);
      setHasMoreSongs(nextSongs.length >= PAGE_SIZE);
    } catch {
      setHasMoreSongs(false);
    } finally {
      setLoadingMore(false);
    }
  };

  // Find any matching offline downloaded songs
  const offlineMatches = useMemo(() => {
    return filterOfflineSongs(offlineSongs, query);
  }, [query, offlineSongs]);

  const cleanQuery = normalizeQuery(query);
  const hasAnyResults =
    songs.length > 0 ||
    artists.length > 0 ||
    albums.length > 0 ||
    playlists.length > 0 ||
    offlineMatches.length > 0;

  const tabs: Array<{ id: SearchTab; label: string; count: number }> = [
    {
      id: "all",
      label: "All",
      count: songs.length + artists.length + albums.length + playlists.length,
    },
    { id: "songs", label: "Songs", count: songs.length },
    { id: "artists", label: "Artists", count: artists.length },
    { id: "albums", label: "Albums", count: albums.length },
    { id: "playlists", label: "Playlists", count: playlists.length },
  ];

  return (
    <div className="space-y-6 pt-3 sm:pt-5 pb-16">
      {/* Search Input Bar */}
      <div className="max-w-2xl mx-auto mb-4">
        <SearchBar
          initialQuery={query}
          placeholder="Search songs, artists, albums, playlists…"
          onSearchSubmit={handleSearchSubmit}
        />
      </div>

      {/* Quick Suggestions & Categories when query is empty */}
      {!cleanQuery && (
        <div className="pt-2 max-w-2xl mx-auto space-y-8">
          <div>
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
          </div>

          <div>
            <h2 className="font-display font-bold text-lg sm:text-xl mb-4 text-white/90 flex items-center gap-2">
              <Icon name="album" size={18} className="text-accent2" />
              Browse Categories
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {MUSIC_CATEGORIES.map((cat) => (
                <button
                  key={cat.label}
                  onClick={() => handleSearchSubmit(cat.query)}
                  className="p-3.5 rounded-2xl bg-white/[.05] hover:bg-white/[.12] border border-white/[.08] text-left font-semibold text-sm text-white/90 hover:text-white transition active:scale-95"
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {/* Shortcut to offline downloads */}
          {offlineSongs.length > 0 && (
            <div className="p-4 rounded-2xl bg-white/[.03] border border-white/[.08] flex items-center justify-between gap-3">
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

      {loading && <LoadingScreen fullscreen={false} label={`Searching “${cleanQuery}”…`} />}

      {/* Show Full Error only if no offline/cached matches exist */}
      {error && !loading && !hasAnyResults && (
        <ErrorState
          title="Search couldn't reach server"
          message={error}
          onRetry={() => setRetryKey((k) => k + 1)}
          retryLabel="Retry search"
        />
      )}

      {/* Results View */}
      {!loading && cleanQuery && (
        <>
          {!hasAnyResults && !error ? (
            <div className="min-h-[45vh] grid place-items-center text-center animate-fade-in">
              <div className="px-6 max-w-sm">
                <div className="w-14 h-14 rounded-full bg-white/[.04] grid place-items-center mx-auto mb-3 text-white/30">
                  <Icon name="search" size={24} />
                </div>
                <h1 className="font-display font-bold text-xl sm:text-2xl text-white">
                  No results for “{cleanQuery}”
                </h1>
                <p className="text-white/50 mt-2 text-xs sm:text-sm">
                  Try checking the spelling or searching for a different song, artist, album, or playlist.
                </p>
                <button
                  onClick={() => handleSearchSubmit("")}
                  className="mt-5 px-5 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition"
                >
                  Clear search
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-7 animate-fade-in">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <h1 className="font-display font-bold text-xl sm:text-2xl text-white">
                  Results for “{cleanQuery}”
                </h1>
                <button
                  onClick={() => handleSearchSubmit("")}
                  className="px-3.5 py-1.5 rounded-full bg-white/[.07] hover:bg-white/[.15] text-xs font-semibold text-white/75 hover:text-white transition flex items-center gap-1.5"
                >
                  <Icon name="close" size={13} strokeWidth={2.5} />
                  Clear search
                </button>
              </div>

              {/* Partial offline warning if online search failed */}
              {error && hasAnyResults && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-200 text-xs flex items-center justify-between gap-3">
                  <span>{error}</span>
                  <button
                    onClick={() => setRetryKey((k) => k + 1)}
                    className="px-3 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-white font-semibold shrink-0"
                  >
                    Retry
                  </button>
                </div>
              )}

              {/* Category Filter Tabs */}
              <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                {tabs.map((tab) => {
                  const isActive = activeTab === tab.id;
                  if (tab.id !== "all" && tab.count === 0) return null;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id)}
                      className={`px-4 py-2 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap transition active:scale-95 ${
                        isActive
                          ? "accent-bg text-white shadow-md shadow-accent/25"
                          : "bg-white/[.06] text-white/70 hover:bg-white/[.12] hover:text-white"
                      }`}
                    >
                      {tab.label}
                      {tab.count > 0 && (
                        <span className="ml-1.5 opacity-75 text-[11px]">({tab.count})</span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Offline Matches */}
              {offlineMatches.length > 0 && (activeTab === "all" || activeTab === "songs") && (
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
              {artists.length > 0 && (activeTab === "all" || activeTab === "artists") && (
                <section>
                  <h2 className="font-display font-bold text-xl mb-4 text-white">Artists</h2>
                  <ItemGrid items={activeTab === "all" ? artists.slice(0, 6) : artists} isArtist={true} />
                </section>
              )}

              {/* Songs */}
              {songs.length > 0 && (activeTab === "all" || activeTab === "songs") && (
                <section>
                  <h2 className="font-display font-bold text-xl mb-4 text-white">Songs</h2>
                  <div className="flex flex-col">
                    {songs.map((song, i) => (
                      <SongRow key={`song-${song.id || i}`} song={song} index={i} queue={songs} />
                    ))}
                  </div>

                  {hasMoreSongs && (
                    <div className="mt-5 flex justify-center">
                      <button
                        onClick={handleLoadMoreSongs}
                        disabled={loadingMore}
                        className="px-6 py-2.5 rounded-full bg-white/[.08] hover:bg-white/[.15] text-white text-sm font-semibold transition disabled:opacity-50 flex items-center gap-2"
                      >
                        {loadingMore ? (
                          <>
                            <span className="w-4 h-4 border-2 border-accent border-t-transparent rounded-full animate-spin" />
                            Loading more…
                          </>
                        ) : (
                          "Load more songs"
                        )}
                      </button>
                    </div>
                  )}
                </section>
              )}

              {/* Albums */}
              {albums.length > 0 && (activeTab === "all" || activeTab === "albums") && (
                <section>
                  <h2 className="font-display font-bold text-xl mb-4 text-white">Albums</h2>
                  <ItemGrid items={activeTab === "all" ? albums.slice(0, 8) : albums} />
                </section>
              )}

              {/* Playlists */}
              {playlists.length > 0 && (activeTab === "all" || activeTab === "playlists") && (
                <section>
                  <h2 className="font-display font-bold text-xl mb-4 text-white">Playlists</h2>
                  <ItemGrid items={activeTab === "all" ? playlists.slice(0, 8) : playlists} />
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
