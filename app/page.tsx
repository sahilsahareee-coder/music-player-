"use client";

import React, { useState, useEffect, useMemo, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api, Song, Album, Playlist, getImage, formatTime } from "@/lib/api";
import {
  normalizeQuery,
  extractArray,
  normalizeSong,
  rankSongs,
  filterOfflineSongs,
} from "@/lib/search";
import { DEFAULT_MODULES } from "@/lib/defaultMusic";
import { usePlayer } from "@/context/PlayerContext";
import { useLibrary } from "@/context/LibraryContext";
import { useDownload } from "@/context/DownloadContext";
import { useNetworkStatus } from "@/lib/useNetworkStatus";
import Icon from "@/lib/icons";
import ItemGrid from "@/components/ItemGrid";
import SongRow from "@/components/SongRow";
import LoadingScreen from "@/components/LoadingScreen";
import ErrorState from "@/components/ErrorState";

const CATEGORIES = [
  { label: "All Music", query: null },
  { label: "Romantic", query: "romantic hindi" },
  { label: "Dance", query: "dance hits" },
  { label: "Sad", query: "sad songs" },
  { label: "Party", query: "party anthems" },
  { label: "Classical", query: "classical indian" },
  { label: "Rock", query: "rock hits" },
  { label: "Pop", query: "pop hits" },
  { label: "Hip Hop", query: "hip hop" },
  { label: "Latest", query: "new hindi songs" },
];

const CURRENT_YEAR = new Date().getFullYear();

const LANGUAGES = [
  { label: "Hindi", q: `bollywood hits ${CURRENT_YEAR}` },
  { label: "English", q: `top english songs ${CURRENT_YEAR}` },
  { label: "Punjabi", q: `punjabi hits ${CURRENT_YEAR}` },
  { label: "Tamil", q: `tamil hits ${CURRENT_YEAR}` },
  { label: "Telugu", q: `telugu hits ${CURRENT_YEAR}` },
  { label: "Bhojpuri", q: `bhojpuri hits ${CURRENT_YEAR}` },
  { label: "Marathi", q: `marathi hits ${CURRENT_YEAR}` },
  { label: "Bengali", q: `bengali hits ${CURRENT_YEAR}` },
];

const SECTIONS = [
  { key: "english", title: "English Hits", icon: "album", q: `top english songs ${CURRENT_YEAR}` },
  { key: "hiphop", title: "Hip Hop", icon: "mic", q: "hip hop" },
  { key: "punjabi", title: "Punjabi Beats", icon: "flame", q: `punjabi ${CURRENT_YEAR}` },
  { key: "romantic", title: "Romantic", icon: "heart", q: "romantic songs" },
  { key: "lofi", title: "Lofi & Chill", icon: "vol", q: "lofi" },
  { key: "party", title: "Party Anthems", icon: "trendup", q: "party songs" },
  { key: "classic", title: "90s Classics", icon: "album", q: "90s hindi hits" },
];

const WAVE_BARS = Array.from({ length: 60 }, (_, i) =>
  Number((12 + 60 * Math.abs(Math.sin(0.5 * i)) + (i % 4) * 4).toFixed(2))
);

const GRADIENT_CARD_COLORS = [
  "from-emerald-500/25",
  "from-rose-500/25",
  "from-sky-500/25",
  "from-fuchsia-500/25",
  "from-amber-500/25",
  "from-violet-500/25",
  "from-teal-500/25",
  "from-pink-500/25",
];

function HomeContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const player = usePlayer();
  const library = useLibrary();
  const { offlineSongs, isDownloaded } = useDownload();
  const { isOnline, isOffline, verifyConnectivity } = useNetworkStatus();

  const urlQ = searchParams.get("q") || "";
  const [searchQuery, setSearchQuery] = useState(urlQ);
  const [searchResults, setSearchResults] = useState<Song[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [modules, setModules] = useState<any>(DEFAULT_MODULES);
  const [sectionData, setSectionData] = useState<Record<string, Song[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState("All Music");
  const [categorySongs, setCategorySongs] = useState<Song[]>([]);
  const [activeLang, setActiveLang] = useState("Hindi");
  const [langSongs, setLangSongs] = useState<Song[]>([]);
  const [recommendedSongs, setRecommendedSongs] = useState<Song[]>([]);
  const [reloadTrigger, setReloadTrigger] = useState(0);
  const [greeting, setGreeting] = useState("Welcome back");

  useEffect(() => {
    const hour = new Date().getHours();
    setGreeting(hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening");
  }, []);

  // Sync search query from URL parameter (?q=...)
  useEffect(() => {
    setSearchQuery(urlQ);
  }, [urlQ]);

  // Execute Search directly on Home Screen when searchQuery exists
  useEffect(() => {
    const cleanQ = normalizeQuery(searchQuery);
    if (!cleanQ) {
      setSearchResults([]);
      setSearchLoading(false);
      setSearchError(null);
      return;
    }

    const controller = new AbortController();
    let active = true;
    setSearchLoading(true);
    setSearchError(null);

    Promise.allSettled([
      api.searchSongs(cleanQ, 1, 35, controller.signal),
      api.search(cleanQ, controller.signal),
    ])
      .then(([songsSettled, searchSettled]) => {
        if (!active || controller.signal.aborted) return;

        const songsOk = songsSettled.status === "fulfilled";
        const searchOk = searchSettled.status === "fulfilled";

        const songResults = songsOk
          ? extractArray(songsSettled.value)
              .map(normalizeSong)
              .filter((s): s is Song => s !== null)
          : [];

        const searchData = searchOk ? searchSettled.value : null;
        const fallbackSongs = extractArray(searchData, "songs")
          .map(normalizeSong)
          .filter((s): s is Song => s !== null);

        const offlineMatches = filterOfflineSongs(offlineSongs, cleanQ);
        const list = rankSongs([...offlineMatches, ...songResults, ...fallbackSongs], cleanQ);

        if (!songsOk && !searchOk && offlineMatches.length === 0) {
          setSearchError("Could not connect to search server. Check your connection.");
        }

        setSearchResults(list);
      })
      .catch((err: any) => {
        if (!active || err?.name === "AbortError") return;
        setSearchResults([]);
        setSearchError(err?.message || "Failed to search");
      })
      .finally(() => {
        if (active && !controller.signal.aborted) setSearchLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [searchQuery, offlineSongs]);

  const handleClearSearch = () => {
    setSearchQuery("");
    setSearchResults([]);
    router.replace("/");
  };

  // Fetch Homepage Modules (trending, charts, playlists, releases) when online
  useEffect(() => {
    if (!isOnline) return;
    setError(null);
    api
      .modules()
      .then(setModules)
      .catch((err) => setError(err.message));
  }, [reloadTrigger, isOnline]);

  // Fetch Curated Genre Sections when online
  useEffect(() => {
    if (!isOnline) return;
    SECTIONS.forEach((sec) => {
      api
        .searchSongs(sec.q, 1, 15)
        .then((res: any) => {
          if (res?.results) {
            setSectionData((prev) => ({ ...prev, [sec.key]: res.results }));
          }
        })
        .catch(() => {});
    });
  }, [isOnline, reloadTrigger]);

  // Fetch Trending language tracks when online
  useEffect(() => {
    if (!isOnline) return;
    const item = LANGUAGES.find((l) => l.label === activeLang) || LANGUAGES[0];
    api
      .searchSongs(item.q, 1, 18)
      .then((res: any) => {
        if (res?.results) setLangSongs(res.results);
      })
      .catch(() => {});
  }, [activeLang, isOnline, reloadTrigger]);

  // Derive favorite artist from library history & favorites
  const topArtist = useMemo(() => {
    const counts: Record<string, number> = {};
    [...library.favorites, ...library.recently].forEach((song) => {
      (song.primaryArtists || "")
        .split(",")
        .map((a) => a.trim())
        .filter(Boolean)
        .forEach((a) => {
          counts[a] = (counts[a] || 0) + 1;
        });
    });
    const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    return sorted.length > 0 ? sorted[0][0] : null;
  }, [library.favorites, library.recently]);

  useEffect(() => {
    if (topArtist && isOnline) {
      api
        .searchSongs(topArtist, 1, 12)
        .then((res: any) => {
          if (res?.results) setRecommendedSongs(res.results);
        })
        .catch(() => {});
    }
  }, [topArtist, isOnline, reloadTrigger]);

  // If offline or error, only show full-screen error if we have no offline songs or recent items
  if (error && !modules && !offlineSongs.length && !library.recently.length) {
    return (
      <ErrorState
        title="Couldn’t load Home"
        message={error}
        onRetry={() => setReloadTrigger((n) => n + 1)}
        showHome={false}
      />
    );
  }

  if (!modules && !error && !offlineSongs.length && !library.recently.length) {
    return <LoadingScreen fullscreen={false} />;
  }

  const downloadedSongList = offlineSongs.map((r) => r.song);
  const trendingList = langSongs.length
    ? langSongs
    : ((modules?.trending || []) as any[]).filter((item) => item.type === "song");
  const quickQueue = isOffline
    ? downloadedSongList
    : library.recently.length
    ? library.recently
    : trendingList.length
    ? trendingList
    : downloadedSongList;
  const visibleRecently = isOffline
    ? library.recently.filter((s) => isDownloaded(s.id))
    : library.recently;
  const chartsPlaylists = modules ? [...(modules.playlists || []), ...(modules.charts || [])] : [];

  const languagesDesc = library.recently.length
    ? Array.from(new Set(library.recently.map((s) => s.language).filter(Boolean))).slice(0, 2).join(" · ")
    : "hindi · english · pop";

  return (
    <div className="pt-2 pb-16 space-y-7">
      {/* Subtle offline connection indicator with quick link to Downloads */}
      {isOffline && (
        <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-200 text-xs flex items-center justify-between gap-3 shadow-lg flex-wrap">
          <div className="flex items-center gap-2.5">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0" />
            <span>Offline mode &bull; Cached app shell active</span>
          </div>
          <div className="flex items-center gap-2">
            {downloadedSongList.length > 0 && (
              <button
                onClick={() => router.push("/downloads")}
                className="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 font-semibold transition shrink-0"
              >
                Downloads ({downloadedSongList.length})
              </button>
            )}
            <button
              onClick={async () => {
                const ok = await verifyConnectivity();
                if (ok) setReloadTrigger((n) => n + 1);
              }}
              className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-white font-semibold transition shrink-0"
            >
              Retry connection
            </button>
          </div>
        </div>
      )}

      {/* ACTIVE SEARCH RESULTS ON HOME SCREEN (Prominently displayed when user searches) */}
      {searchQuery && (
        <section className="rounded-3xl bg-[#12121c]/95 border border-white/15 p-4 sm:p-6 shadow-2xl backdrop-blur-2xl animate-fade-in">
          <div className="flex items-center justify-between flex-wrap gap-3 pb-3.5 border-b border-white/[.08]">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-accent/20 text-accent2 grid place-items-center shadow-md">
                <Icon name="search" size={20} strokeWidth={2.4} />
              </span>
              <div>
                <h2 className="font-display font-extrabold text-lg sm:text-2xl text-white">
                  Search Results for “{searchQuery}”
                </h2>
                <p className="text-xs text-white/55 mt-0.5">
                  {searchLoading
                    ? "Searching song database…"
                    : `${searchResults.length} matching songs found &bull; Tap to play immediately`}
                </p>
              </div>
            </div>

            <button
              onClick={handleClearSearch}
              className="px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 text-white text-xs font-semibold transition flex items-center gap-1.5 border border-white/10"
            >
              <Icon name="close" size={14} strokeWidth={2.6} /> Clear Search
            </button>
          </div>

          {searchLoading ? (
            <div className="py-12 text-center text-white/60 text-sm flex items-center justify-center gap-3 min-h-[140px]">
              <div className="w-5 h-5 border-2 border-accent border-t-transparent rounded-full animate-spin" />
              Searching for “{searchQuery}”…
            </div>
          ) : searchError ? (
            <div className="py-10 text-center text-rose-300/90 text-sm">
              {searchError}
            </div>
          ) : searchResults.length > 0 ? (
            <div className="flex flex-col mt-2 divide-y divide-white/[.04]">
              {searchResults.map((song, i) => (
                <SongRow key={song.id || i} song={song} index={i} queue={searchResults} />
              ))}
            </div>
          ) : (
            <div className="py-10 text-center text-white/50 text-sm">
              No matching songs found for “{searchQuery}”. Check spelling or try another title.
            </div>
          )}
        </section>
      )}

      {/* DISTINCT HERO GREETING CARD (Clearly framed, elevated, never merged with songs) */}
      <div className="hero-card relative rounded-3xl overflow-hidden p-6 sm:p-10 bg-gradient-to-br from-[#1d1633] via-[#141224] to-[#0c0b16] border border-white/15 shadow-2xl">
        {/* Waveform graphic on right side */}
        <div className="pointer-events-none absolute inset-y-0 right-0 w-1/2 sm:w-2/3 flex items-center justify-end gap-[3px] pr-4 sm:pr-8 opacity-60 sm:opacity-80 [mask-image:linear-gradient(to_right,transparent,black_40%)]">
          {WAVE_BARS.map((height, i) => (
            <div
              key={i}
              style={{ height: `${height}%` }}
              className="w-1 sm:w-1.5 rounded-full bg-gradient-to-t from-accent/30 to-accent2/90"
            />
          ))}
        </div>

        <div className="relative max-w-lg z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-accent/15 border border-accent/25 text-accent text-xs font-bold mb-3 shadow-inner">
            <span className="w-2 h-2 rounded-full bg-accent animate-ping" />
            Chill Music Player
          </div>

          <h1 className="font-display font-extrabold text-2xl sm:text-5xl leading-tight text-white tracking-tight">
            {greeting}, {library.profile.name}
          </h1>

          <p className="text-white/65 text-xs sm:text-base mt-1.5 sm:mt-2.5">
            {isOffline
              ? downloadedSongList.length > 0
                ? `${downloadedSongList.length} offline songs ready to play anytime`
                : "You’re offline • Connect to the internet to stream music"
              : `Your personalized mix of ${languagesDesc} is ready`}
          </p>

          <div className="flex flex-wrap gap-2.5 sm:gap-3.5 mt-4 sm:mt-7">
            <button
              onClick={() => quickQueue.length && player.playList(quickQueue, 0)}
              disabled={isOffline && downloadedSongList.length === 0}
              className="accent-bg text-white font-bold text-sm sm:text-base px-5 sm:px-7 py-2.5 sm:py-3.5 rounded-full flex items-center gap-2 hover:scale-105 active:scale-95 transition shadow-xl shadow-accent/40 disabled:opacity-40"
            >
              <Icon name="play" size={17} fill="currentColor" />
              <span>{isOffline ? "Play Offline Songs" : "Start Listening"}</span>
            </button>
            {isOnline && trendingList.length > 0 && (
              <button
                onClick={() => trendingList.length && player.playList(trendingList, 0)}
                className="bg-white/10 hover:bg-white/20 active:scale-95 font-bold text-sm sm:text-base px-4 sm:px-6 py-2.5 sm:py-3.5 rounded-full flex items-center gap-2 transition border border-white/15"
              >
                <Icon name="trendup" size={17} />
                <span>Explore Trending</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ONLINE MODE ONLY: Trending Now Card */}
      {isOnline && (
      <section className="rounded-3xl bg-[#11111a]/85 border border-white/10 p-4 sm:p-6 shadow-xl backdrop-blur-md">
        <div className="flex items-center justify-between flex-wrap gap-3 pb-3.5 border-b border-white/[.08] mb-3">
          <h2 className="font-display font-bold text-lg sm:text-2xl flex items-center gap-2.5 text-white">
            <span className="w-8 h-8 rounded-xl bg-orange-500/20 text-orange-400 grid place-items-center shadow">
              <Icon name="flame" size={18} />
            </span>
            Trending Now
          </h2>
          <div className="flex gap-2 flex-wrap">
            {LANGUAGES.map((lang) => (
              <button
                key={lang.label}
                onClick={() => setActiveLang(lang.label)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold transition active:scale-95 ${
                  activeLang === lang.label
                    ? "accent-bg text-white shadow-md shadow-accent/25"
                    : "bg-white/[.06] text-white/70 hover:bg-white/[.12]"
                }`}
              >
                {lang.label}
              </button>
            ))}
          </div>
        </div>

        {trendingList.length > 0 ? (
          <div className="flex flex-col divide-y divide-white/[.04]">
            {trendingList.slice(0, 10).map((song, i) => (
              <SongRow key={song.id || i} song={song} index={i} queue={trendingList} />
            ))}
          </div>
        ) : (
          <div className="h-36 flex items-center justify-center text-white/40 animate-pulse text-sm">
            Loading trending tracks…
          </div>
        )}
      </section>
      )}

      {/* ONLINE MODE ONLY: Category Filter Pills & Songs Card */}
      {isOnline && (
      <section className="rounded-3xl bg-[#11111a]/85 border border-white/10 p-4 sm:p-6 shadow-xl backdrop-blur-md">
        <div className="pb-3 border-b border-white/[.08] mb-4">
          <h2 className="font-display font-bold text-lg sm:text-2xl text-white mb-3">
            Explore Genres & Moods
          </h2>
          <div className="flex flex-wrap gap-2 sm:gap-2.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.label}
                onClick={() => {
                  setActiveCategory(cat.label);
                  if (!cat.query) {
                    setCategorySongs([]);
                    return;
                  }
                  api
                    .searchSongs(cat.query, 1, 20)
                    .then((res: any) => {
                      if (res?.results) setCategorySongs(res.results);
                    })
                    .catch(() => {});
                }}
                className={`px-3.5 sm:px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition active:scale-95 ${
                  activeCategory === cat.label
                    ? "accent-bg text-white shadow-md shadow-accent/30"
                    : "bg-white/[.06] text-white/70 hover:bg-white/[.12]"
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {activeCategory !== "All Music" && (
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display font-bold text-lg text-accent2">{activeCategory} Songs</h3>
              {categorySongs.length > 0 && (
                <button
                  onClick={() => player.playList(categorySongs, 0)}
                  className="text-xs font-bold text-white/70 hover:text-white bg-white/10 px-3 py-1.5 rounded-full"
                >
                  Play All
                </button>
              )}
            </div>
            {categorySongs.length > 0 ? (
              <div className="flex flex-col divide-y divide-white/[.04]">
                {categorySongs.map((song, i) => (
                  <SongRow key={song.id || i} song={song} index={i} queue={categorySongs} />
                ))}
              </div>
            ) : (
              <div className="h-32 flex items-center justify-center text-white/40 animate-pulse text-sm">
                Loading {activeCategory}…
              </div>
            )}
          </div>
        )}
      </section>
      )}

      {/* DISTINCT SECTION 4: Recently Played Card */}
      {visibleRecently.length > 0 && (
        <section className="rounded-3xl bg-[#11111a]/85 border border-white/10 p-4 sm:p-6 shadow-xl backdrop-blur-md">
          <div className="pb-3 border-b border-white/[.08] mb-4">
            <h2 className="font-display font-bold text-lg sm:text-2xl text-white">
              Recently Played
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {visibleRecently.slice(0, 6).map((song, i) => {
              const isCurrent = player.current?.id === song.id;
              return (
                <button
                  key={song.id}
                  onClick={() => player.playList(visibleRecently, i)}
                  className={`group flex items-center gap-3 rounded-xl overflow-hidden text-left transition pr-3 ${
                    isCurrent ? "bg-accent/25 border border-accent/30" : "bg-white/[.05] hover:bg-white/[.1] border border-white/[.06]"
                  }`}
                >
                  <img
                    src={getImage(song, "150x150")}
                    alt=""
                    loading="lazy"
                    className="w-12 h-12 sm:w-14 sm:h-14 object-cover shrink-0"
                  />
                  <div className="min-w-0 flex-1 py-1">
                    <div className={`text-sm font-semibold truncate ${isCurrent ? "text-accent2" : "text-white"}`}>
                      {song.name}
                    </div>
                    <div className="text-xs text-white/50 truncate mt-0.5">
                      {song.primaryArtists || song.album?.name}
                    </div>
                  </div>
                  {isCurrent && player.playing ? (
                    <span className="inline-flex gap-[2px] h-3.5 items-end justify-center shrink-0">
                      <i className="eqbar animate-eq" />
                      <i className="eqbar animate-eq [animation-delay:.2s]" />
                      <i className="eqbar animate-eq [animation-delay:.45s]" />
                    </span>
                  ) : (
                    <span className="opacity-0 group-hover:opacity-100 w-8 h-8 rounded-full accent-bg text-white grid place-items-center shrink-0 transition">
                      <Icon name="play" size={15} fill="currentColor" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* ONLINE MODE ONLY: Curated Sections Cards */}
      {isOnline &&
        SECTIONS.map((sec) => {
        const list = sectionData[sec.key];
        if (!list || !list.length) return null;

        return (
          <section key={sec.key} className="rounded-3xl bg-[#11111a]/85 border border-white/10 p-4 sm:p-6 shadow-xl backdrop-blur-md">
            <div className="flex items-center justify-between pb-3.5 border-b border-white/[.08] mb-3">
              <h2 className="font-display font-bold text-lg sm:text-2xl flex items-center gap-2.5 text-white">
                <span className="w-8 h-8 rounded-xl bg-violet-500/20 text-violet-400 grid place-items-center shadow">
                  <Icon name={sec.icon} size={18} />
                </span>
                {sec.title}
              </h2>
              <button
                onClick={() => player.playList(list, 0)}
                className="text-xs font-bold text-white/70 hover:text-white bg-white/10 hover:bg-white/20 px-3.5 py-1.5 rounded-full transition"
              >
                Play All
              </button>
            </div>
            <div className="flex flex-col divide-y divide-white/[.04]">
              {list.slice(0, 6).map((song, i) => (
                <SongRow key={song.id || i} song={song} index={i} queue={list} />
              ))}
            </div>
          </section>
        );
      })}

      {/* ONLINE MODE ONLY: Personalized Recommendations Card */}
      {isOnline && topArtist && recommendedSongs.length > 0 && (
        <section className="rounded-3xl bg-[#11111a]/85 border border-white/10 p-4 sm:p-6 shadow-xl backdrop-blur-md">
          <div className="flex items-center justify-between pb-3.5 border-b border-white/[.08] mb-3">
            <h2 className="font-display font-bold text-lg sm:text-2xl text-white flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-pink-500/20 text-pink-400 grid place-items-center shadow">
                <Icon name="heart" size={17} />
              </span>
              Because you love {topArtist}
            </h2>
            <button
              onClick={() => player.playList(recommendedSongs, 0)}
              className="text-xs font-bold text-white/70 hover:text-white bg-white/10 hover:bg-white/20 px-3.5 py-1.5 rounded-full transition"
            >
              Play All
            </button>
          </div>
          <div className="flex flex-col divide-y divide-white/[.04]">
            {recommendedSongs.map((song, i) => (
              <SongRow key={song.id || i} song={song} index={i} queue={recommendedSongs} />
            ))}
          </div>
        </section>
      )}

      {/* ONLINE MODE ONLY: Charts & Playlists Card */}
      {isOnline && chartsPlaylists.length > 0 && (
        <section className="rounded-3xl bg-[#11111a]/85 border border-white/10 p-4 sm:p-6 shadow-xl backdrop-blur-md">
          <div className="pb-3 border-b border-white/[.08] mb-4">
            <h2 className="font-display font-bold text-lg sm:text-2xl text-white">
              Charts & Featured Playlists
            </h2>
          </div>
          <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-1">
            {chartsPlaylists.map((item, idx) => {
              const link = item.type === "album" ? `/album/${item.id}` : `/playlist/${item.id}`;
              const gradientClass = GRADIENT_CARD_COLORS[idx % GRADIENT_CARD_COLORS.length];

              return (
                <button
                  key={`${item.type}-${item.id || idx}`}
                  onClick={() => router.push(link)}
                  className={`flex items-center gap-3.5 rounded-2xl p-3 pr-5 min-w-[220px] bg-gradient-to-br ${gradientClass} to-[#161622] border border-white/10 hover:border-white/25 active:scale-95 transition shadow-lg text-left`}
                >
                  <img
                    src={getImage(item, "150x150")}
                    alt=""
                    loading="lazy"
                    className="w-13 h-13 rounded-xl object-cover shrink-0 shadow"
                  />
                  <div className="min-w-0">
                    <div className="font-semibold text-sm truncate text-white">{item.name}</div>
                    <div className="text-xs text-white/55 truncate mt-0.5">
                      {item.subtitle || (item.songCount ? `${item.songCount} songs` : "Playlist")}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* ONLINE MODE ONLY: New Releases Card */}
      {isOnline && modules?.albums && modules.albums.length > 0 && (
        <section className="rounded-3xl bg-[#11111a]/85 border border-white/10 p-4 sm:p-6 shadow-xl backdrop-blur-md">
          <div className="pb-3 border-b border-white/[.08] mb-4">
            <h2 className="font-display font-bold text-lg sm:text-2xl text-white">New Releases</h2>
          </div>
          <ItemGrid items={modules.albums} />
        </section>
      )}
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<LoadingScreen fullscreen={false} />}>
      <HomeContent />
    </Suspense>
  );
}
