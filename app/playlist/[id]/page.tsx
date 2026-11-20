"use client";

import React, { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { api, Playlist, getImage } from "@/lib/api";
import { usePlayer } from "@/context/PlayerContext";
import Icon from "@/lib/icons";
import SongRow from "@/components/SongRow";
import LoadingScreen from "@/components/LoadingScreen";
import ErrorState from "@/components/ErrorState";

export default function PublicPlaylistDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const player = usePlayer();

  const [playlist, setPlaylist] = useState<Playlist | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    setPlaylist(null);
    setError(null);
    api
      .playlist(id)
      .then(setPlaylist)
      .catch((err) => setError(err.message || "Failed to load playlist"));
  }, [id, retryKey]);

  if (error) {
    return (
      <ErrorState
        title="Couldn’t load playlist"
        message={error}
        onRetry={() => setRetryKey((k) => k + 1)}
      />
    );
  }

  if (!playlist) {
    return <LoadingScreen fullscreen={false} />;
  }

  const songs = playlist.songs || [];

  return (
    <div className="animate-enter">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row gap-6 items-center sm:items-end pt-4 pb-7">
        <div className="w-44 h-44 sm:w-52 sm:h-52 shrink-0 shadow-2xl rounded-2xl overflow-hidden bg-white/5">
          <img
            src={getImage(playlist, "500x500")}
            alt={playlist.name}
            className="w-full h-full object-cover"
          />
        </div>

        <div className="flex flex-col gap-2 text-center sm:text-left">
          <span className="text-xs font-bold uppercase tracking-widest text-white/50">
            Playlist
          </span>
          <h1 className="font-display font-extrabold text-3xl sm:text-5xl leading-tight text-white">
            {playlist.name}
          </h1>
          {playlist.subtitle && (
            <p className="font-semibold text-white/80">{playlist.subtitle}</p>
          )}
          <p className="text-white/45 text-sm">
            {songs.length === 1 ? "1 song" : `${songs.length} songs`}
          </p>

          <div className="flex flex-wrap gap-2.5 sm:gap-3 mt-3 justify-center sm:justify-start">
            <button
              onClick={() => songs.length && player.playList(songs, 0)}
              disabled={!songs.length}
              className="accent-bg text-white font-bold px-7 py-3 rounded-full flex items-center gap-2 hover:scale-105 transition shadow-lg shadow-accent/30 disabled:opacity-40"
            >
              <Icon name="play" size={18} fill="currentColor" /> Play
            </button>
          </div>
        </div>
      </div>

      {/* Songs list */}
      <div className="flex flex-col">
        {songs.map((song, i) => (
          <SongRow key={song.id || i} song={song} index={i} queue={songs} />
        ))}
      </div>
    </div>
  );
}
