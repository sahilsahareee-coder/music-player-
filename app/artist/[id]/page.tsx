"use client";

import React, { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { api, Artist, getImage } from "@/lib/api";
import { usePlayer } from "@/context/PlayerContext";
import Icon from "@/lib/icons";
import SongRow from "@/components/SongRow";
import ItemGrid from "@/components/ItemGrid";
import LoadingScreen from "@/components/LoadingScreen";
import ErrorState from "@/components/ErrorState";

export default function ArtistDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const player = usePlayer();

  const [artist, setArtist] = useState<Artist | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    setArtist(null);
    setError(null);
    api
      .artist(id)
      .then(setArtist)
      .catch((err) => setError(err.message || "Failed to load artist"));
  }, [id, retryKey]);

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
    return <LoadingScreen fullscreen={false} />;
  }

  const topSongs = artist.topSongs || [];
  const topAlbums = artist.topAlbums || [];

  return (
    <div className="animate-enter">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row gap-6 items-center sm:items-end pt-4 pb-7">
        <div className="w-44 h-44 sm:w-52 sm:h-52 shrink-0 shadow-2xl rounded-full overflow-hidden bg-white/5">
          <img
            src={getImage(artist, "500x500")}
            alt={artist.name}
            className="w-full h-full object-cover"
          />
        </div>

        <div className="flex flex-col gap-2 text-center sm:text-left">
          <span className="text-xs font-bold uppercase tracking-widest text-white/50">
            Artist
          </span>
          <h1 className="font-display font-extrabold text-3xl sm:text-5xl leading-tight text-white">
            {artist.name}
          </h1>
          {artist.followerCount ? (
            <p className="text-white/45 text-sm">
              {artist.followerCount.toLocaleString()} followers
            </p>
          ) : null}

          <div className="flex flex-wrap gap-2.5 sm:gap-3 mt-3 justify-center sm:justify-start">
            <button
              onClick={() => topSongs.length && player.playList(topSongs, 0)}
              disabled={!topSongs.length}
              className="accent-bg text-white font-bold px-7 py-3 rounded-full flex items-center gap-2 hover:scale-105 transition shadow-lg shadow-accent/30 disabled:opacity-40"
            >
              <Icon name="play" size={18} fill="currentColor" /> Play
            </button>
          </div>
        </div>
      </div>

      {/* Top Songs */}
      {topSongs.length > 0 && (
        <section className="mt-6">
          <h2 className="font-display font-bold text-xl mb-4 text-white">Top Songs</h2>
          <div className="flex flex-col">
            {topSongs.map((song, i) => (
              <SongRow key={song.id || i} song={song} index={i} queue={topSongs} />
            ))}
          </div>
        </section>
      )}

      {/* Albums */}
      {topAlbums.length > 0 && (
        <section className="mt-9">
          <h2 className="font-display font-bold text-xl mb-4 text-white">Albums</h2>
          <ItemGrid items={topAlbums} />
        </section>
      )}
    </div>
  );
}
