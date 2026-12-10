"use client";

import React, { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useLibrary } from "@/context/LibraryContext";
import { usePlayer } from "@/context/PlayerContext";
import { useDialog } from "@/context/DialogContext";
import { getImage } from "@/lib/api";
import { encodePlaylist } from "@/lib/hash";
import { SITE_CONFIG } from "@/lib/config";
import Icon from "@/lib/icons";
import SongRow from "@/components/SongRow";
import EmptyState from "@/components/EmptyState";

export default function CustomPlaylistDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const dialog = useDialog();
  const player = usePlayer();
  const { playlists, deletePlaylist, removeFromPlaylist } = useLibrary();

  const [copied, setCopied] = useState(false);

  const playlist = playlists.find((p) => p.id === id);

  if (!playlist) {
    return (
      <EmptyState
        icon="playlist"
        title="Playlist not found"
        message="It may have been deleted."
        actionLabel="Your Library"
        actionIcon="library"
        onAction={() => router.push("/playlists")}
      />
    );
  }

  const songs = playlist.songs;
  const firstSong = songs[0];

  const handleDelete = async () => {
    const ok = await dialog.confirm("Delete playlist?", {
      message: `“${playlist.name}” will be removed.`,
      okLabel: "Delete",
      danger: true,
    });
    if (ok) {
      deletePlaylist(playlist.id);
      router.push("/playlists");
    }
  };

  const handleShare = async () => {
    const ids = songs.map((s) => s.id).filter(Boolean);
    if (!ids.length) return;

    const shareUrl = `${window.location.origin}/p#${encodePlaylist(playlist.name, ids)}`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: playlist.name,
          text: `Listen to “${playlist.name}” on ${SITE_CONFIG.name} 🎵`,
          url: shareUrl,
        });
        return;
      } catch (e) {}
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {}
  };

  if (songs.length === 0) {
    return (
      <div>
        <EmptyState
          icon="playlist"
          title={`“${playlist.name}” is empty`}
          message={
            <span>
              Find a song, tap the 3-dots menu, then <strong>Add to playlist</strong>.
            </span>
          }
          actionLabel="Find songs"
          actionIcon="search"
          onAction={() => router.push("/search")}
        />
        <div className="text-center -mt-1">
          <button
            onClick={handleDelete}
            className="text-white/40 hover:text-red-400 text-sm font-medium inline-flex items-center gap-1.5 transition"
          >
            <Icon name="trash" size={14} /> Delete playlist
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="animate-enter">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row gap-6 items-center sm:items-end pt-4 pb-7">
        <div className="theme-keep-dark w-44 h-44 sm:w-52 sm:h-52 shrink-0 shadow-2xl rounded-2xl overflow-hidden bg-gradient-to-br from-accent to-pink-500 grid place-items-center text-white">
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
            Playlist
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
              onClick={handleShare}
              className="bg-white/10 hover:bg-white/20 font-bold px-5 py-3 rounded-full flex items-center gap-2 transition"
            >
              <Icon name={copied ? "check" : "share"} size={16} />
              {copied ? "Link copied!" : "Share"}
            </button>
            <button
              onClick={handleDelete}
              className="bg-white/10 hover:bg-white/20 font-bold px-5 py-3 rounded-full flex items-center gap-2 transition text-red-400 hover:text-red-300"
            >
              <Icon name="trash" size={16} /> Delete
            </button>
          </div>
        </div>
      </div>

      {/* Song list */}
      <div className="flex flex-col">
        {songs.map((song, i) => (
          <SongRow
            key={`${song.id}-${i}`}
            song={song}
            index={i}
            queue={songs}
            onRemove={() => removeFromPlaylist(playlist.id, song.id)}
          />
        ))}
      </div>
    </div>
  );
}
