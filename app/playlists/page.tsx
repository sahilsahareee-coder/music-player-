"use client";

import React, { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useLibrary } from "@/context/LibraryContext";
import { usePlayer } from "@/context/PlayerContext";
import { useDialog } from "@/context/DialogContext";
import { useToast } from "@/context/ToastContext";
import { getImage } from "@/lib/api";
import {
  downloadPlaylistJsonFile,
  parseAndValidatePlaylistJson,
  sharePlaylistNativeOrCopy,
} from "@/lib/playlistShare";
import Icon from "@/lib/icons";
import EmptyState from "@/components/EmptyState";

export default function PlaylistsPage() {
  const router = useRouter();
  const { playlists, createPlaylist, importPlaylist } = useLibrary();
  const player = usePlayer();
  const dialog = useDialog();
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const res = parseAndValidatePlaylistJson(text);
      if ("error" in res) {
        setImportError(res.error);
        return;
      }
      const newId = importPlaylist(res.name, res.tracks);
      toast.showToast(`Imported "${res.name}" (${res.tracks.length} tracks)`);
      router.push(`/playlists/${newId}`);
    } catch {
      setImportError("Failed to read playlist file.");
    }
  };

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
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        onChange={handleImportFile}
        className="hidden"
      />
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h1 className="font-display font-bold text-2xl">Your Playlists</h1>
          <p className="text-white/45 text-sm mt-0.5">
            {playlists.length === 1 ? "1 playlist" : `${playlists.length} playlists`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="bg-white/[.08] hover:bg-white/[.14] text-white font-semibold text-sm px-3.5 py-2.5 rounded-full flex items-center gap-2 transition"
          >
            <Icon name="download" size={15} /> Import JSON
          </button>
          <button
            onClick={handleCreate}
            className="accent-bg text-white font-bold px-4 py-2.5 rounded-full flex items-center gap-2 hover:scale-105 transition shadow-lg shadow-accent/30"
          >
            <Icon name="plus" size={16} /> New
          </button>
        </div>
      </div>

      {importError && (
        <div className="mb-4 text-xs text-red-400 bg-red-500/10 border border-red-500/20 p-3 rounded-xl">
          {importError}
        </div>
      )}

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
                <div className="theme-keep-dark relative mb-3 aspect-square rounded-xl overflow-hidden bg-gradient-to-br from-accent to-pink-500 grid place-items-center shadow-lg shadow-black/30 text-white/90">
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

                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-sm truncate text-white">{pl.name}</div>
                    <div className="text-xs text-white/45 mt-0.5">
                      {pl.songs.length === 1 ? "1 song" : `${pl.songs.length} songs`}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        downloadPlaylistJsonFile(pl);
                        toast.showToast(`Exported "${pl.name}.chill.json"`);
                      }}
                      title="Export JSON"
                      className="p-1.5 rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition"
                    >
                      <Icon name="download" size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={async (e) => {
                        e.stopPropagation();
                        const res = await sharePlaylistNativeOrCopy(pl);
                        if (res === "shared") toast.showToast("Playlist shared!");
                        else if (res === "copied") toast.showToast("Playlist copied to clipboard!");
                      }}
                      title="Share playlist"
                      className="p-1.5 rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition"
                    >
                      <Icon name="share" size={14} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
