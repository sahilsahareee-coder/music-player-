"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useLibrary } from "@/context/LibraryContext";
import { usePlayer } from "@/context/PlayerContext";
import { useDialog } from "@/context/DialogContext";
import { getImage } from "@/lib/api";
import Icon from "@/lib/icons";
import EmptyState from "@/components/EmptyState";

export default function PlaylistsPage() {
  const router = useRouter();
  const { playlists, createPlaylist } = useLibrary();
  const player = usePlayer();
  const dialog = useDialog();

  const handleCreate = async () => {
    const name = await dialog.prompt("New playlist", {
      placeholder: "Playlist name",
      okLabel: "Create",
    });
    if (name) {
      const id = createPlaylist(name);
      router.push(`/playlists/${id}`);
    }
  };

  return (
    <div className="pt-4">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="font-display font-bold text-2xl">Your Playlists</h1>
          <p className="text-white/45 text-sm mt-0.5">
            {playlists.length === 1 ? "1 playlist" : `${playlists.length} playlists`}
          </p>
        </div>
        <button
          onClick={handleCreate}
          className="accent-bg text-white font-bold px-4 py-2.5 rounded-full flex items-center gap-2 hover:scale-105 transition shadow-lg shadow-accent/30"
        >
          <Icon name="plus" size={16} /> New
        </button>
      </div>

      {playlists.length === 0 ? (
        <EmptyState
          icon="playlist"
          title="No playlists yet"
          message="Create your first playlist and start adding songs you love."
          actionLabel="Create playlist"
          actionIcon="plus"
          onAction={handleCreate}
        />
      ) : (
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(150px,1fr))]">
          {playlists.map((pl) => {
            const firstSong = pl.songs[0];
            return (
              <div
                key={pl.id}
                onClick={() => router.push(`/playlists/${pl.id}`)}
                className="group relative cursor-pointer bg-white/[.03] hover:bg-white/[.08] p-3.5 rounded-2xl transition"
              >
                <div className="relative mb-3 aspect-square rounded-xl overflow-hidden bg-gradient-to-br from-accent to-pink-500 grid place-items-center shadow-lg shadow-black/30 text-white/90">
                  {firstSong ? (
                    <img
                      src={getImage(firstSong, "500x500")}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Icon name="playlist" size={42} strokeWidth={1.6} />
                  )}

                  {pl.songs.length > 0 && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        player.playList(pl.songs, 0);
                      }}
                      title="Play"
                      className="absolute right-2.5 bottom-2.5 w-11 h-11 rounded-full accent-bg text-white grid place-items-center shadow-xl transition opacity-100 translate-y-0 sm:opacity-0 sm:translate-y-2 sm:group-hover:opacity-100 sm:group-hover:translate-y-0 hover:scale-105"
                    >
                      <Icon name="play" size={18} fill="currentColor" />
                    </button>
                  )}
                </div>

                <div className="font-semibold text-sm truncate text-white">{pl.name}</div>
                <div className="text-xs text-white/45 mt-0.5">
                  {pl.songs.length === 1 ? "1 song" : `${pl.songs.length} songs`}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
