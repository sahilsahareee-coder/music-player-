"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { api, Song, getImage } from "@/lib/api";
import { decodePlaylist } from "@/lib/hash";
import { useLibrary } from "@/context/LibraryContext";
import { usePlayer } from "@/context/PlayerContext";
import Icon from "@/lib/icons";
import SongRow from "@/components/SongRow";
import LoadingScreen from "@/components/LoadingScreen";
import ErrorState from "@/components/ErrorState";
import EmptyState from "@/components/EmptyState";

export default function SharedPlaylistPage() {
  const router = useRouter();
  const library = useLibrary();
  const player = usePlayer();

  const [playlist, setPlaylist] = useState<{ name: string; songs: Song[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const hash = decodeURIComponent(window.location.hash.slice(1));
    const decoded = decodePlaylist(hash);

    if (!decoded || !decoded.ids.length) {
      setError("The shared link looks invalid or expired.");
      return;
    }

    Promise.all(decoded.ids.map((id) => api.song(id).catch(() => null)))
      .then((songs) => {
        const validSongs = songs.flat().filter((s): s is Song => !!(s && s.id));
        setPlaylist({
          name: decoded.name,
          songs: validSongs,
        });
      })
      .catch((err) => setError(err.message || "Failed to load shared playlist"));
  }, []);

  if (error) {
    return (
      <ErrorState
        title="Can’t open this playlist"
        message={error}
        showHome={true}
      />
    );
  }

  if (!playlist) {
    return <LoadingScreen fullscreen={false} label="Loading shared playlist…" />;
  }

  const songs = playlist.songs;
  const firstSong = songs[0];

  const handleSaveToLibrary = () => {
    const newId = library.createPlaylist(playlist.name);
    songs.forEach((s) => library.addToPlaylist(newId, s));
    setSaved(true);
    setTimeout(() => {
      router.push(`/playlists/${newId}`);
    }, 600);
  };

  if (!songs.length) {
    return (
      <EmptyState
        icon="playlist"
        title="Nothing to play"
        message="This shared playlist has no playable songs."
      />
    );
  }

  return (
    <div className="animate-enter">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row gap-6 items-center sm:items-end pt-4 pb-7">
        <div className="w-44 h-44 sm:w-52 sm:h-52 shrink-0 shadow-2xl rounded-2xl overflow-hidden bg-gradient-to-br from-accent to-pink-500 grid place-items-center text-white">
          {firstSong ? (
            <img
              src={getImage(firstSong, "500x500")}
              alt=""
              className="w-full h-full object-cover"
            />
          ) : (
            <Icon name="playlist" size={64} strokeWidth={1.6} />
          )}
        </div>

        <div className="flex flex-col gap-2 text-center sm:text-left">
          <span className="text-xs font-bold uppercase tracking-widest text-white/50">
            Shared Playlist
          </span>
          <h1 className="font-display font-extrabold text-3xl sm:text-5xl leading-tight text-white">
            {playlist.name}
          </h1>
          <p className="text-white/45 text-sm">
            {songs.length === 1 ? "1 song" : `${songs.length} songs`}
          </p>

          <div className="flex flex-wrap gap-2.5 sm:gap-3 mt-3 justify-center sm:justify-start">
            <button
              onClick={() => player.playList(songs, 0)}
              className="accent-bg text-white font-bold px-7 py-3 rounded-full flex items-center gap-2 hover:scale-105 transition shadow-lg shadow-accent/30"
            >
              <Icon name="play" size={18} fill="currentColor" /> Play
            </button>
            <button
              onClick={handleSaveToLibrary}
              disabled={saved}
              className="bg-white/10 hover:bg-white/20 font-bold px-5 py-3 rounded-full flex items-center gap-2 transition disabled:opacity-60"
            >
              <Icon name={saved ? "check" : "plus"} size={16} />
              {saved ? "Saved to Library!" : "Save to Library"}
            </button>
          </div>
        </div>
      </div>

      {/* Song List */}
      <div className="flex flex-col">
        {songs.map((song, i) => (
          <SongRow key={song.id || i} song={song} index={i} queue={songs} />
        ))}
      </div>
    </div>
  );
}
