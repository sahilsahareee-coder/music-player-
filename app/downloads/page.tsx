"use client";

import React from "react";
import { useDownload } from "@/context/DownloadContext";
import { usePlayer } from "@/context/PlayerContext";
import SongRow from "@/components/SongRow";
import Icon from "@/lib/icons";

const formatBytes = (bytes?: number) => {
  if (!bytes || bytes === 0) return "0 MB";
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
};

export default function DownloadsPage() {
  const { offlineSongs, deleteOffline } = useDownload();
  const player = usePlayer();

  const songsList = offlineSongs.map((r) => r.song);
  const totalBytes = offlineSongs.reduce((sum, r) => sum + (r.size || 0), 0);

  const handlePlayAll = (startIndex = 0) => {
    if (songsList.length === 0) return;
    player.playList(songsList, startIndex);
  };

  const handleShuffle = () => {
    if (songsList.length === 0) return;
    const shuffled = [...songsList].sort(() => Math.random() - 0.5);
    player.playList(shuffled, 0);
  };

  return (
    <div className="space-y-6 pt-3 sm:pt-6 pb-12">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-white/[.08]">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-br from-emerald-500/30 to-teal-700/20 border border-emerald-500/30 grid place-items-center text-emerald-400 shrink-0 shadow-lg shadow-emerald-500/10">
            <Icon name="download" size={32} strokeWidth={2.4} />
          </div>
          <div>
            <div className="text-xs uppercase tracking-wider text-emerald-400 font-bold mb-1">
              Offline Storage
            </div>
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-white">
              Downloaded Songs
            </h1>
            <p className="text-xs sm:text-sm text-white/50 mt-1">
              {offlineSongs.length} song{offlineSongs.length === 1 ? "" : "s"} &bull;{" "}
              {formatBytes(totalBytes)} &bull; Saved inside app
            </p>
          </div>
        </div>

        {songsList.length > 0 && (
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => handlePlayAll(0)}
              className="accent-bg text-white font-bold text-sm px-5 py-2.5 rounded-full flex items-center gap-2 hover:scale-105 active:scale-95 transition shadow-lg shadow-accent/30"
            >
              <Icon name="play" size={16} fill="currentColor" /> Play All
            </button>
            <button
              onClick={handleShuffle}
              className="bg-white/[.06] hover:bg-white/[.12] active:scale-95 text-white font-semibold text-sm px-4 py-2.5 rounded-full flex items-center gap-2 transition border border-white/10"
            >
              <Icon name="shuffle" size={16} /> Shuffle
            </button>
          </div>
        )}
      </div>

      {/* Storage Note */}
      <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs flex items-center gap-2">
        <Icon name="check" size={15} className="shrink-0 text-emerald-400" />
        <span>
          These songs are stored securely inside the app and will play anytime without an internet
          connection.
        </span>
      </div>

      {/* Songs List */}
      {songsList.length === 0 ? (
        <div className="min-h-[40vh] grid place-items-center text-center">
          <div className="max-w-md px-6 py-12">
            <div className="w-16 h-16 rounded-full bg-white/[.04] border border-white/[.08] grid place-items-center mx-auto mb-4 text-white/30">
              <Icon name="download" size={28} />
            </div>
            <h3 className="font-display font-bold text-lg text-white">No downloaded songs yet</h3>
            <p className="text-sm text-white/45 mt-2">
              Browse trending songs or search for your favorite tracks and tap the download icon to save
              them offline in the app.
            </p>
          </div>
        </div>
      ) : (
        <div className="flex flex-col">
          {songsList.map((song, i) => (
            <SongRow
              key={song.id || i}
              song={song}
              index={i}
              queue={songsList}
              onRemove={() => deleteOffline(song.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
