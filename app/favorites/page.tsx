"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useLibrary } from "@/context/LibraryContext";
import { usePlayer } from "@/context/PlayerContext";
import Icon from "@/lib/icons";
import SongRow from "@/components/SongRow";
import EmptyState from "@/components/EmptyState";

export default function FavoritesPage() {
  const router = useRouter();
  const { favorites, toggleFav } = useLibrary();
  const player = usePlayer();

  if (favorites.length === 0) {
    return (
      <EmptyState
        icon="heart"
        title="No liked songs yet"
        message="Tap the heart on any song and it’ll show up here."
        actionLabel="Find songs"
        actionIcon="search"
        onAction={() => router.push("/search")}
      />
    );
  }

  return (
    <div className="animate-enter">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row gap-6 items-center sm:items-end pt-4 pb-7">
        <div className="theme-keep-dark w-44 h-44 sm:w-52 sm:h-52 shrink-0 shadow-2xl rounded-2xl overflow-hidden bg-gradient-to-br from-accent to-pink-500 grid place-items-center text-white">
          <Icon name="heart" size={64} fill="#fff" strokeWidth={1.6} />
        </div>

        <div className="flex flex-col gap-2 text-center sm:text-left">
          <span className="text-xs font-bold uppercase tracking-widest text-white/50">
            Collection
          </span>
          <h1 className="font-display font-extrabold text-3xl sm:text-5xl leading-tight text-white">
            Liked Songs
          </h1>
          <p className="text-white/45 text-sm">
            {favorites.length === 1
              ? "1 song you loved"
              : `${favorites.length} songs you loved`}
          </p>

          <div className="flex flex-wrap gap-2.5 sm:gap-3 mt-3 justify-center sm:justify-start">
            <button
              onClick={() => player.playList(favorites, 0)}
              className="accent-bg text-white font-bold px-7 py-3 rounded-full flex items-center gap-2 hover:scale-105 transition shadow-lg shadow-accent/30"
            >
              <Icon name="play" size={18} fill="currentColor" /> Play
            </button>
          </div>
        </div>
      </div>

      {/* Song List */}
      <div className="flex flex-col">
        {favorites.map((song, i) => (
          <SongRow
            key={song.id || i}
            song={song}
            index={i}
            queue={favorites}
            onRemove={() => toggleFav(song)}
          />
        ))}
      </div>
    </div>
  );
}
