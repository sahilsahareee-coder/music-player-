"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { api, Song, Album, Playlist, getImage, formatTime } from "@/lib/api";
import { DEFAULT_MODULES } from "@/lib/defaultMusic";
import { usePlayer } from "@/context/PlayerContext";
import { useLibrary } from "@/context/LibraryContext";
import { useDownload } from "@/context/DownloadContext";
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

const WAVE_BARS = Array.from({ length: 60 }, (_, i) => 12 + 60 * Math.abs(Math.sin(0.5 * i)) + (i % 4) * 4);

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

export default function HomePage() {
  const router = useRouter();
  const player = usePlayer();
  const library = useLibrary();
  const { offlineSongs } = useDownload();

  const [modules, setModules] = useState<any>(DEFAULT_MODULES);
  const [sectionData, setSectionData] = useState<Record<string, Song[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState("All Music");
  const [categorySongs, setCategorySongs] = useState<Song[]>([]);
  const [activeLang, setActiveLang] = useState("Hindi");
  const [langSongs, setLangSongs] = useState<Song[]>([]);
  const [recommendedSongs, setRecommendedSongs] = useState<Song[]>([]);
  const [reloadTrigger, setReloadTrigger] = useState(0);

  // Fetch Homepage Modules (trending, charts, playlists, releases)
  useEffect(() => {
    setError(null);
    api
      .modules()
      .then(setModules)
      .catch((err) => setError(err.message));
  }, [reloadTrigger]);

  // Fetch Curated Genre Sections
  useEffect(() => {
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
  }, []);

  // Fetch Trending language tracks
  useEffect(() => {
    const item = LANGUAGES.find((l) => l.label === activeLang) || LANGUAGES[0];
    api
      .searchSongs(item.q, 1, 18)
      .then((res: any) => {
        if (res?.results) setLangSongs(res.results);
      })
      .catch(() => {});
  }, [activeLang]);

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
    if (topArtist) {
      api
        .searchSongs(topArtist, 1, 12)
        .then((res: any) => {
          if (res?.results) setRecommendedSongs(res.results);
        })
        .catch(() => {});
    }
  }, [topArtist]);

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

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const downloadedSongList = offlineSongs.map((r) => r.song);
  const trendingList = langSongs.length
    ? langSongs
    : ((modules?.trending || []) as any[]).filter((item) => item.type === "song");
  const quickQueue = downloadedSongList.length
    ? downloadedSongList
    : library.recently.length
    ? library.recently
    : trendingList;
  const chartsPlaylists = modules ? [...(modules.playlists || []), ...(modules.charts || [])] : [];

  const languagesDesc = library.recently.length
    ? Array.from(new Set(library.recently.map((s) => s.language).filter(Boolean))).slice(0, 2).join(" · ")
    : "hindi · english · pop";

  return (
    <div className="pt-2">
      {/* Offline Alert if network failed but offline content is available */}
      {error && !modules && (
        <div className="mb-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-200 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
            <span>Offline mode &bull; Playing from saved in-app downloads</span>
          </div>
          <button
            onClick={() => setReloadTrigger((n) => n + 1)}
            className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-white font-semibold transition shrink-0"
          >
            Retry connection
          </button>
        </div>
      )}

      {/* Hero Welcome Banner */}
      <div className="relative rounded-2xl overflow-hidden p-4 sm:p-10 bg-gradient-to-br from-violet-700/50 via-violet-900/25 to-zinc-900/40 border border-white/[.06]">
        {/* Waveform graphic on right */}
        <div className="pointer-events-none absolute inset-y-0 right-0 w-1/2 sm:w-2/3 flex items-center justify-end gap-[3px] pr-4 sm:pr-6 opacity-50 sm:opacity-70 [mask-image:linear-gradient(to_right,transparent,black_45%)]">
          {WAVE_BARS.map((height, i) => (
            <div
              key={i}
              style={{ height: `${height}%` }}
              className="w-1 sm:w-1.5 rounded-full bg-gradient-to-t from-accent/30 to-accent2/90"
            />
          ))}
        </div>

        <div className="relative max-w-lg">
          <h1 className="font-display font-extrabold text-xl sm:text-5xl leading-tight">
            {greeting}, {library.profile.name}
          </h1>
          <p className="text-white/60 text-xs sm:text-base mt-1 sm:mt-2.5">
            {downloadedSongList.length > 0
              ? `${downloadedSongList.length} offline songs ready to play`
              : `Your mix of ${languagesDesc} is ready`}
          </p>

          <div className="flex flex-wrap gap-2 sm:gap-3 mt-3 sm:mt-6">
            <button
              onClick={() => quickQueue.length && player.playList(quickQueue, 0)}
              className="accent-bg text-white font-bold text-sm sm:text-base px-4 sm:px-6 py-2 sm:py-3 rounded-full flex items-center gap-2 hover:scale-105 transition shadow-lg shadow-accent/30"
            >
              <Icon name="play" size={16} fill="currentColor" />
              <span>{downloadedSongList.length > 0 ? "Play Offline Songs" : "Start Listening"}</span>
            </button>
            {trendingList.length > 0 && (
              <button
                onClick={() => trendingList.length && player.playList(trendingList, 0)}
                className="bg-white/10 hover:bg-white/20 font-bold text-sm sm:text-base px-4 sm:px-6 py-2 sm:py-3 rounded-full flex items-center gap-2 transition border border-white/10"
              >
                <Icon name="trendup" size={16} />
                <span>Explore Trending</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Offline Saved Songs Shelf */}
      {downloadedSongList.length > 0 && (
        <section className="mt-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display font-bold text-xl sm:text-2xl flex items-center gap-2.5 text-white">
              <span className="w-6 h-6 rounded-lg bg-emerald-500/20 text-emerald-400 grid place-items-center">
                <Icon name="check" size={15} strokeWidth={2.8} />
              </span>
              Offline Downloads ({downloadedSongList.length})
            </h2>
            <button
              onClick={() => player.playList(downloadedSongList, 0)}
              className="text-xs font-bold text-accent2 hover:text-white transition flex items-center gap-1.5 bg-white/[.06] hover:bg-white/[.12] px-3 py-1.5 rounded-full"
            >
              <Icon name="play" size={12} fill="currentColor" /> Play All
            </button>
          </div>
          <div className="flex flex-col">
            {downloadedSongList.slice(0, 8).map((song, i) => (
              <SongRow key={song.id || i} song={song} index={i} queue={downloadedSongList} />
            ))}
          </div>
        </section>
      )}

      {/* Trending Now */}
      <section className="mt-8">
        <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
          <h2 className="font-display font-bold text-2xl flex items-center gap-2.5">
            <Icon name="flame" size={20} className="text-accent2" />
            Trending Now
          </h2>
          <div className="flex gap-2 flex-wrap">
            {LANGUAGES.map((lang) => (
              <button
                key={lang.label}
                onClick={() => setActiveLang(lang.label)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${
                  activeLang === lang.label
                    ? "accent-bg text-white"
                    : "bg-white/[.06] text-white/60 hover:bg-white/[.12]"
                }`}
              >
                {lang.label}
              </button>
            ))}
          </div>
        </div>

        {trendingList.length > 0 ? (
          <div className="flex flex-col">
            {trendingList.slice(0, 10).map((song, i) => (
              <SongRow key={song.id || i} song={song} index={i} queue={trendingList} />
            ))}
          </div>
        ) : (
          <div className="h-40 flex items-center justify-center text-white/40 animate-pulse text-sm">
            Loading trending tracks…
          </div>
        )}
      </section>

      {/* Category Filter Pills */}
      <div className="mt-9">
        <div className="flex flex-wrap gap-2.5">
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
              className={`px-4 py-2 rounded-full text-sm font-semibold transition ${
                activeCategory === cat.label
                  ? "accent-bg text-white shadow-md shadow-accent/20"
                  : "bg-white/[.06] text-white/70 hover:bg-white/[.12]"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Selected Category Songs (if not All Music) */}
      {activeCategory !== "All Music" && (
        <section className="mt-8">
          <h2 className="font-display font-bold text-2xl mb-4">{activeCategory}</h2>
          {categorySongs.length > 0 ? (
            <div className="flex flex-col">
              {categorySongs.map((song, i) => (
                <SongRow key={song.id || i} song={song} index={i} queue={categorySongs} />
              ))}
            </div>
          ) : (
            <div className="h-32 flex items-center justify-center text-white/40 animate-pulse">
              Loading {activeCategory}…
            </div>
          )}
        </section>
      )}

      {/* Recently Played */}
      {library.recently.length > 0 && (
        <section className="mt-9">
          <h2 className="font-display font-bold text-2xl mb-4">Recently played</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {library.recently.slice(0, 6).map((song, i) => {
              const isCurrent = player.current?.id === song.id;
              return (
                <button
                  key={song.id}
                  onClick={() => player.playList(library.recently, i)}
                  className={`group flex items-center gap-3 rounded-lg overflow-hidden text-left transition pr-3 ${
                    isCurrent ? "bg-accent/20" : "bg-white/[.06] hover:bg-white/[.12]"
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
                    <div className="text-xs text-white/50 truncate">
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

      {/* Curated Sections */}
      {SECTIONS.map((sec) => {
        const list = sectionData[sec.key];
        if (!list || !list.length) return null;

        return (
          <section key={sec.key} className="mt-9">
            <h2 className="font-display font-bold text-2xl mb-4 flex items-center gap-2.5">
              <Icon name={sec.icon} size={20} className="text-accent2" />
              {sec.title}
            </h2>
            <div className="flex flex-col">
              {list.slice(0, 6).map((song, i) => (
                <SongRow key={song.id || i} song={song} index={i} queue={list} />
              ))}
            </div>
          </section>
        );
      })}

      {/* Personalized Recommendations */}
      {topArtist && recommendedSongs.length > 0 && (
        <section className="mt-9">
          <h2 className="font-display font-bold text-2xl mb-4">Because you love {topArtist}</h2>
          <div className="flex flex-col">
            {recommendedSongs.map((song, i) => (
              <SongRow key={song.id || i} song={song} index={i} queue={recommendedSongs} />
            ))}
          </div>
        </section>
      )}

      {/* Charts & Playlists */}
      {chartsPlaylists.length > 0 && (
        <section className="mt-9">
          <h2 className="font-display font-bold text-2xl mb-4">Charts & Playlists</h2>
          <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
            {chartsPlaylists.map((item, idx) => {
              const link = item.type === "album" ? `/album/${item.id}` : `/playlist/${item.id}`;
              const gradientClass = GRADIENT_CARD_COLORS[idx % GRADIENT_CARD_COLORS.length];

              return (
                <button
                  key={`${item.type}-${item.id || idx}`}
                  onClick={() => router.push(link)}
                  className={`flex items-center gap-3 rounded-xl p-2.5 pr-4 min-w-[210px] bg-gradient-to-br ${gradientClass} to-white/[.02] border border-white/[.06] hover:border-white/20 transition`}
                >
                  <img
                    src={getImage(item, "150x150")}
                    alt=""
                    loading="lazy"
                    className="w-12 h-12 rounded-lg object-cover shrink-0"
                  />
                  <div className="min-w-0 text-left">
                    <div className="font-semibold text-sm truncate text-white">{item.name}</div>
                    <div className="text-xs text-white/50 truncate">
                      {item.subtitle || (item.songCount ? `${item.songCount} songs` : "Playlist")}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* New Releases */}
      {modules?.albums && modules.albums.length > 0 && (
        <section className="mt-9">
          <h2 className="font-display font-bold text-2xl mb-4">New Releases</h2>
          <ItemGrid items={modules.albums} />
        </section>
      )}
    </div>
  );
}
