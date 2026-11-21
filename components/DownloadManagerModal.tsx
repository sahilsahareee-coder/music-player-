"use client";

import React, { useState } from "react";
import { createPortal } from "react-dom";
import { useDownload } from "@/context/DownloadContext";
import { usePlayer } from "@/context/PlayerContext";
import { getImage, formatTime } from "@/lib/api";
import Icon from "@/lib/icons";

interface DownloadManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const formatBytes = (bytes?: number) => {
  if (!bytes || bytes === 0) return "0 MB";
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
};

export const DownloadManagerModal: React.FC<DownloadManagerModalProps> = ({ isOpen, onClose }) => {
  const {
    downloads,
    offlineSongs,
    activeCount,
    retryDownload,
    removeDownload,
    clearCompleted,
    deleteOffline,
  } = useDownload();
  const player = usePlayer();

  const [activeTab, setActiveTab] = useState<"offline" | "queue">(
    offlineSongs.length > 0 || activeCount === 0 ? "offline" : "queue"
  );

  if (!isOpen || typeof document === "undefined") return null;

  const totalOfflineBytes = offlineSongs.reduce((sum, r) => sum + (r.size || 0), 0);

  const handlePlayAllOffline = (startIndex = 0) => {
    if (offlineSongs.length === 0) return;
    const songsList = offlineSongs.map((r) => r.song);
    player.playList(songsList, startIndex);
    onClose();
  };

  const handleShuffleOffline = () => {
    if (offlineSongs.length === 0) return;
    const songsList = [...offlineSongs.map((r) => r.song)].sort(() => Math.random() - 0.5);
    player.playList(songsList, 0);
    onClose();
  };

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 backdrop-blur-md p-3 sm:p-4 animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[88vh] flex flex-col bg-[#14141e] border border-white/10 rounded-2xl shadow-2xl p-4 sm:p-6 animate-slide-up"
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-3 sm:pb-4 border-b border-white/[.08]">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-accent/20 text-accent2 grid place-items-center">
              <Icon name="download" size={19} />
            </span>
            <div>
              <h3 className="font-display font-bold text-lg text-white">In-App Downloads</h3>
              <p className="text-xs text-white/50">
                {offlineSongs.length} offline song(s) &bull; {formatBytes(totalOfflineBytes)}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 grid place-items-center rounded-full bg-white/[.06] text-white/60 hover:text-white transition"
          >
            <Icon name="close" size={16} />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="flex gap-2 p-1 bg-white/[.04] rounded-xl mt-3 border border-white/[.06]">
          <button
            onClick={() => setActiveTab("offline")}
            className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
              activeTab === "offline"
                ? "bg-accent text-white shadow-md shadow-accent/30"
                : "text-white/60 hover:text-white"
            }`}
          >
            <Icon name="check" size={13} strokeWidth={2.5} />
            Offline Songs ({offlineSongs.length})
          </button>
          <button
            onClick={() => setActiveTab("queue")}
            className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
              activeTab === "queue"
                ? "bg-accent text-white shadow-md shadow-accent/30"
                : "text-white/60 hover:text-white"
            }`}
          >
            <Icon name="download" size={13} />
            Queue {activeCount > 0 && `(${activeCount})`}
          </button>
        </div>

        {/* Info notice about internal storage */}
        <div className="mt-2.5 px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-[11px] flex items-center gap-2">
          <Icon name="check" size={14} className="shrink-0 text-emerald-400" />
          <span>Saved privately inside the app. No gallery or device folder mess. Runs 100% offline!</span>
        </div>

        {/* Content Section */}
        {activeTab === "offline" ? (
          <div className="flex-1 overflow-y-auto py-2 space-y-2 mt-1">
            {offlineSongs.length === 0 ? (
              <div className="py-14 text-center text-white/40 text-sm">
                <div className="w-12 h-12 rounded-2xl bg-white/[.05] grid place-items-center mx-auto mb-3 text-white/30">
                  <Icon name="download" size={24} />
                </div>
                No offline songs yet.
                <p className="text-xs text-white/30 mt-1">
                  Tap the download icon on any song to save it for offline listening.
                </p>
              </div>
            ) : (
              <>
                {/* Action buttons: Play All & Shuffle */}
                <div className="flex gap-2 pt-1 pb-2">
                  <button
                    onClick={() => handlePlayAllOffline(0)}
                    className="flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-xl accent-bg text-white text-xs font-bold hover:scale-[1.02] active:scale-95 transition shadow-lg shadow-accent/25"
                  >
                    <Icon name="play" size={14} fill="currentColor" /> Play All Offline
                  </button>
                  <button
                    onClick={handleShuffleOffline}
                    className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-white/[.06] hover:bg-white/[.12] text-white text-xs font-semibold active:scale-95 transition"
                  >
                    <Icon name="shuffle" size={14} /> Shuffle
                  </button>
                </div>

                {offlineSongs.map((record, idx) => {
                  const { song, size, id } = record;
                  const isCurrent = player.current?.id === song.id;

                  return (
                    <div
                      key={id}
                      onClick={() => handlePlayAllOffline(idx)}
                      className={`p-2.5 rounded-xl border flex items-center gap-3 cursor-pointer transition select-none ${
                        isCurrent
                          ? "bg-accent/20 border-accent/40"
                          : "bg-white/[.03] border-white/[.06] hover:bg-white/[.06]"
                      }`}
                    >
                      {/* Play State / Number */}
                      <div className="w-5 text-center text-xs text-white/45">
                        {isCurrent && player.playing ? (
                          <span className="inline-flex gap-[2px] h-3 items-end justify-center">
                            <i className="eqbar animate-eq" />
                            <i className="eqbar animate-eq [animation-delay:.2s]" />
                            <i className="eqbar animate-eq [animation-delay:.4s]" />
                          </span>
                        ) : (
                          idx + 1
                        )}
                      </div>

                      <img
                        src={getImage(song, "150x150")}
                        alt=""
                        className="w-10 h-10 rounded-lg object-cover bg-white/5 shrink-0"
                      />

                      <div className="flex-1 min-w-0">
                        <div
                          className={`font-semibold text-sm truncate ${
                            isCurrent ? "text-accent2" : "text-white"
                          }`}
                        >
                          {song.name}
                        </div>
                        <div className="text-[11px] text-white/50 truncate flex items-center gap-1.5">
                          <span className="truncate">
                            {song.primaryArtists || song.album?.name || "Single"}
                          </span>
                          <span>&bull;</span>
                          <span className="shrink-0">{formatBytes(size)}</span>
                        </div>
                      </div>

                      <div className="text-xs text-white/40 tabular-nums shrink-0">
                        {formatTime(song.duration)}
                      </div>

                      {/* Remove Button */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteOffline(id);
                        }}
                        className="w-7 h-7 rounded-full text-white/40 hover:text-rose-400 hover:bg-rose-500/10 grid place-items-center transition shrink-0"
                        title="Delete offline file"
                      >
                        <Icon name="trash" size={14} />
                      </button>
                    </div>
                  );
                })}
              </>
            )}
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto py-2 space-y-2 mt-1">
            {downloads.length === 0 ? (
              <div className="py-14 text-center text-white/40 text-sm">
                No active downloads in queue.
              </div>
            ) : (
              <>
                {downloads.some((d) => d.status === "completed") && (
                  <div className="flex justify-end pb-1">
                    <button
                      onClick={clearCompleted}
                      className="text-xs font-semibold text-white/45 hover:text-white px-2.5 py-1 rounded-lg hover:bg-white/10 transition"
                    >
                      Clear completed
                    </button>
                  </div>
                )}

                {downloads.map((item) => {
                  const { id, song, status, progress, loadedBytes, totalBytes, error } = item;

                  return (
                    <div
                      key={id}
                      className="p-3 rounded-xl bg-white/[.03] border border-white/[.06] flex items-center gap-3.5"
                    >
                      <img
                        src={getImage(song, "150x150")}
                        alt=""
                        className="w-11 h-11 rounded-lg object-cover bg-white/5 shrink-0"
                      />

                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-sm truncate text-white">{song.name}</div>
                        <div className="text-xs text-white/45 truncate">
                          {song.primaryArtists || song.album?.name || "Single"}
                        </div>

                        {/* Progress bar */}
                        {status === "downloading" && (
                          <div className="mt-2">
                            <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                              <div
                                className="h-full accent-bg transition-all duration-200 rounded-full"
                                style={{ width: `${progress}%` }}
                              />
                            </div>
                            <div className="flex justify-between text-[11px] text-white/50 mt-1 tabular-nums font-medium">
                              <span>
                                {formatBytes(loadedBytes)} / {formatBytes(totalBytes)}
                              </span>
                              <span className="text-accent2">{progress}%</span>
                            </div>
                          </div>
                        )}

                        {status === "completed" && (
                          <div className="text-[11px] text-emerald-400 font-medium flex items-center gap-1 mt-1">
                            <Icon name="check" size={12} strokeWidth={3} /> Saved in app (Offline
                            Ready)
                          </div>
                        )}

                        {status === "error" && (
                          <div className="text-[11px] text-rose-400 font-medium mt-1">
                            {error || "Failed to download"}
                          </div>
                        )}
                      </div>

                      {/* Action buttons */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        {status === "error" && (
                          <button
                            onClick={() => retryDownload(id)}
                            className="px-2.5 py-1 rounded-lg accent-bg text-white text-xs font-bold hover:scale-105 transition shadow-sm"
                            title="Retry"
                          >
                            Retry
                          </button>
                        )}

                        <button
                          onClick={() => removeDownload(id)}
                          className="w-7 h-7 rounded-full text-white/40 hover:text-white hover:bg-white/10 grid place-items-center transition"
                          title="Remove from queue"
                        >
                          <Icon name="close" size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};

export default DownloadManagerModal;
