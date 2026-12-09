"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useParams } from "next/navigation";
import { api, Artist, Song, Album, getImage } from "@/lib/api";
import {
  extractArray,
  normalizeArtist,
  normalizeSong,
  normalizeAlbum,
  dedupeById,
  decodeHtmlEntities,
  songBelongsToArtist,
} from "@/lib/search";
import { usePlayer } from "@/context/PlayerContext";
import Icon from "@/lib/icons";
import SongRow from "@/components/SongRow";
import ItemGrid from "@/components/ItemGrid";
import LoadingScreen from "@/components/LoadingScreen";
import ErrorState from "@/components/ErrorState";

type SortMode = "popular" | "newest" | "title";

export default function ArtistDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const player = usePlayer();

  const [artist, setArtist] = useState<Artist | null>(null);
  const [popularSongs, setPopularSongs] = useState<Song[]>([]);
  const [allSongs, setAllSongs] = useState<Song[]>([]);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [sortMode, setSortMode] = useState<SortMode>("popular");
  const [bioExpanded, setBioExpanded] = useState(false);

  const [songPage, setSongPage] = useState(1);
  const [hasMoreSongs, setHasMoreSongs] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    let active = true;

    setArtist(null);
    setPopularSongs([]);
    setAllSongs([]);
    setAlbums([]);
    setSongPage(1);
    setHasMoreSongs(false);
    setError(null);
    setBioExpanded(false);

    const loadArtistData = async () => {
      try {
        const [artistSettled, artistSongsSettled, artistAlbumsSettled] =
          await Promise.allSettled([
            api.artist(id, controller.signal),
            api.artistSongs(id, 1, "popularity", "desc", controller.signal),
            api.artistAlbums(id, 1, controller.signal),
          ]);

        if (!active || controller.signal.aborted) return;

        if (artistSettled.status !== "fulfilled" || !artistSettled.value) {
          const reason =
            artistSettled.status === "rejected"
              ? artistSettled.reason?.message
              : "Artist not found";
          setError(reason || "Failed to load artist");
          return;
        }

        const rawArtist: any = artistSettled.value;
        const normalizedArtist: Artist = normalizeArtist(rawArtist) || {
          ...(typeof rawArtist === "object" && rawArtist !== null ? rawArtist : {}),
          id: String(rawArtist?.id || id),
          name: decodeHtmlEntities(rawArtist?.name || "Artist"),
        };

        const topSongsList = extractArray(rawArtist, "topSongs")
          .map(normalizeSong)
          .filter((s): s is Song => s !== null);

        const directSongsList =
          artistSongsSettled.status === "fulfilled"
            ? extractArray(artistSongsSettled.value, "songs")
                .map(normalizeSong)
                .filter((s): s is Song => s !== null)
            : [];

        const topAlbumsList = extractArray(rawArtist, "topAlbums")
          .map(normalizeAlbum)
          .filter((a): a is Album => a !== null);

        const directAlbumsList =
          artistAlbumsSettled.status === "fulfilled"
            ? extractArray(artistAlbumsSettled.value, "albums")
                .map(normalizeAlbum)
                .filter((a): a is Album => a !== null)
            : [];

        // Also fetch searchSongs by artist name and filter strictly by artist ID/exact token
        // so collaborations & featured appearances beyond topSongs are included
        let searchMatchedSongs: Song[] = [];
        let searchTotalCount = 0;
        if (normalizedArtist.name) {
          try {
            const searchRes = await api.searchSongs(
              normalizedArtist.name,
              1,
              40,
              controller.signal
            );
            if (!active || controller.signal.aborted) return;
            const rawSearchSongs = extractArray(searchRes);
            searchTotalCount = rawSearchSongs.length;
            searchMatchedSongs = rawSearchSongs
              .filter((raw) => songBelongsToArtist(raw, id, normalizedArtist.name))
              .map(normalizeSong)
              .filter((s): s is Song => s !== null);
          } catch {
            // Non-fatal if search fallback fails
          }
        }

        if (!active || controller.signal.aborted) return;

        const mergedSongs = dedupeById([
          ...topSongsList,
          ...directSongsList,
          ...searchMatchedSongs,
        ]);

        setArtist({
          ...normalizedArtist,
          bio: decodeHtmlEntities(rawArtist.bio || ""),
        });
        setPopularSongs(dedupeById(topSongsList));
        setAllSongs(mergedSongs);
        setAlbums(dedupeById([...topAlbumsList, ...directAlbumsList]));
        setHasMoreSongs(directSongsList.length >= 10 || searchTotalCount >= 40);
      } catch (err: any) {
        if (!active || err?.name === "AbortError") return;
        setError(err?.message || "Failed to load artist");
      }
    };

    loadArtistData();

    return () => {
      active = false;
      controller.abort();
    };
  }, [id, retryKey]);

  const handleLoadMoreSongs = async () => {
    if (!artist || loadingMore || !hasMoreSongs) return;
    const nextPage = songPage + 1;
    setLoadingMore(true);

    try {
      const [artistSongsSettled, searchSongsSettled] = await Promise.allSettled([
        api.artistSongs(id, nextPage, "popularity", "desc"),
        artist.name ? api.searchSongs(artist.name, nextPage, 40) : Promise.resolve(null),
      ]);

      const directNext =
        artistSongsSettled.status === "fulfilled"
          ? extractArray(artistSongsSettled.value, "songs")
              .map(normalizeSong)
              .filter((s): s is Song => s !== null)
          : [];

      const rawSearchNext =
        searchSongsSettled.status === "fulfilled" && searchSongsSettled.value
          ? extractArray(searchSongsSettled.value)
          : [];

      const searchNext = rawSearchNext
        .filter((raw) => songBelongsToArtist(raw, id, artist.name))
        .map(normalizeSong)
        .filter((s): s is Song => s !== null);

      const combinedNext = [...directNext, ...searchNext];
      setAllSongs((prev) => dedupeById([...prev, ...combinedNext]));
      setSongPage(nextPage);
      setHasMoreSongs(directNext.length >= 10 || rawSearchNext.length >= 40);
    } catch {
      setHasMoreSongs(false);
    } finally {
      setLoadingMore(false);
    }
  };

  const sortedSongs = useMemo(() => {
    const copy = [...allSongs];
    if (sortMode === "title") {
      copy.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
    } else if (sortMode === "newest") {
      copy.sort((a, b) => Number(b.year || 0) - Number(a.year || 0));
    }
    return copy;
  }, [allSongs, sortMode]);

  const handleShufflePlay = () => {
    if (!sortedSongs.length) return;
    const randomStart = Math.floor(Math.random() * sortedSongs.length);
    if (!player.shuffle) player.toggleShuffle();
    player.playList(sortedSongs, randomStart);
  };

  if (error) {
    return (
      <ErrorState
        title="Couldn’t load artist"
        message={error}
        onRetry={() => setRetryKey((k) => k + 1)}
      />
    );
  }

  if (!artist) {
    return <LoadingScreen fullscreen={false} label="Loading artist…" />;
  }

  const bioText = artist.bio?.trim() || "";
  const showBioToggle = bioText.length > 180;
  const displayedBio =
    showBioToggle && !bioExpanded ? `${bioText.slice(0, 180).trim()}…` : bioText;

  return (
    <div className="animate-enter pb-16 min-w-0">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row gap-5 sm:gap-7 items-center sm:items-end pt-4 pb-7 border-b border-white/[.08]">
        <div className="w-36 h-36 sm:w-48 sm:h-48 shrink-0 shadow-2xl rounded-full overflow-hidden bg-white/5 ring-2 ring-white/10">
          <img
            src={getImage(artist, "500x500")}
            alt={artist.name}
            className="w-full h-full object-cover"
          />
        </div>

        <div className="flex flex-col gap-2 text-center sm:text-left min-w-0 flex-1">
          <span className="text-xs font-bold uppercase tracking-widest text-accent2">
            Artist
          </span>
          <h1 className="font-display font-extrabold text-3xl sm:text-5xl leading-tight text-white break-words">
            {artist.name}
          </h1>

          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-3 gap-y-1 text-white/55 text-xs sm:text-sm">
            {artist.followerCount ? (
              <span>{artist.followerCount.toLocaleString()} followers</span>
            ) : null}
            {artist.followerCount && allSongs.length > 0 ? <span>&bull;</span> : null}
            <span>
              {allSongs.length === 1 ? "1 song" : `${allSongs.length}${hasMoreSongs ? "+" : ""} songs`}
            </span>
            {albums.length > 0 && (
              <>
                <span>&bull;</span>
                <span>{albums.length === 1 ? "1 album" : `${albums.length} albums`}</span>
              </>
            )}
          </div>

          {bioText && (
            <p className="text-xs sm:text-sm text-white/60 max-w-2xl leading-relaxed mt-1">
              {displayedBio}
              {showBioToggle && (
                <button
                  type="button"
                  onClick={() => setBioExpanded((v) => !v)}
                  className="ml-1.5 text-accent2 font-semibold hover:underline"
                >
                  {bioExpanded ? "Show less" : "Read more"}
                </button>
              )}
            </p>
          )}

          <div className="flex flex-wrap gap-2.5 sm:gap-3 mt-3 justify-center sm:justify-start">
            <button
              onClick={() => sortedSongs.length && player.playList(sortedSongs, 0)}
              disabled={!sortedSongs.length}
              className="accent-bg text-white font-bold px-6 sm:px-7 py-2.5 sm:py-3 rounded-full flex items-center gap-2 hover:scale-105 active:scale-95 transition shadow-lg shadow-accent/30 disabled:opacity-40 text-sm sm:text-base"
            >
              <Icon name="play" size={18} fill="currentColor" /> Play All
            </button>

            <button
              onClick={handleShufflePlay}
              disabled={!sortedSongs.length}
              className="bg-white/10 hover:bg-white/20 text-white font-bold px-5 sm:px-6 py-2.5 sm:py-3 rounded-full flex items-center gap-2 active:scale-95 transition border border-white/15 disabled:opacity-40 text-sm sm:text-base"
            >
              <Icon name="shuffle" size={17} /> Shuffle
            </button>
          </div>
        </div>
      </div>

      {/* Popular Songs */}
      {popularSongs.length > 0 && (
        <section className="mt-7">
          <h2 className="font-display font-bold text-xl mb-3 text-white">Popular Songs</h2>
          <div className="flex flex-col">
            {popularSongs.slice(0, 5).map((song, i) => (
              <SongRow key={`pop-${song.id || i}`} song={song} index={i} queue={popularSongs} />
            ))}
          </div>
        </section>
      )}

      {/* All Songs */}
      <section className="mt-8">
        <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
          <h2 className="font-display font-bold text-xl text-white">
            All Songs ({allSongs.length}
            {hasMoreSongs ? "+" : ""})
          </h2>

          {allSongs.length > 1 && (
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: "popular", label: "Popular" },
                  { id: "newest", label: "Newest" },
                  { id: "title", label: "A–Z" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSortMode(opt.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${
                    sortMode === opt.id
                      ? "accent-bg text-white"
                      : "bg-white/[.06] text-white/65 hover:bg-white/[.12] hover:text-white"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {sortedSongs.length > 0 ? (
          <>
            <div className="flex flex-col">
              {sortedSongs.map((song, i) => (
                <SongRow
                  key={`all-${song.id || i}`}
                  song={song}
                  index={i}
                  queue={sortedSongs}
                />
              ))}
            </div>

            {hasMoreSongs && (
              <div className="mt-6 flex justify-center">
                <button
                  type="button"
                  onClick={handleLoadMoreSongs}
                  disabled={loadingMore}
                  className="px-6 py-2.5 rounded-full bg-white/[.08] hover:bg-white/[.16] text-white text-sm font-semibold transition disabled:opacity-50 flex items-center gap-2"
                >
                  {loadingMore ? (
                    <>
                      <span className="w-4 h-4 border-2 border-accent border-t-transparent rounded-full animate-spin" />
                      Loading more songs…
                    </>
                  ) : (
                    "Load more songs"
                  )}
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="py-12 text-center rounded-2xl bg-white/[.03] border border-white/[.06]">
            <p className="text-white/55 text-sm">No songs available for this artist yet.</p>
          </div>
        )}
      </section>

      {/* Albums */}
      {albums.length > 0 && (
        <section className="mt-10">
          <h2 className="font-display font-bold text-xl mb-4 text-white">
            Albums ({albums.length})
          </h2>
          <ItemGrid items={albums} />
        </section>
      )}
    </div>
  );
}
