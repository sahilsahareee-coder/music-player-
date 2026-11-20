"use client";

import React from "react";
import { createPortal } from "react-dom";
import { useDownload, DownloadItem } from "@/context/DownloadContext";
import { getImage } from "@/lib/api";
import Icon from "@/lib/icons";

interface DownloadManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const formatBytes = (bytes: number) => {
  if (!bytes || bytes === 0) return "0 MB";
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
};

export const DownloadManagerModal: React.FC<DownloadManagerModalProps> = ({ isOpen, onClose }) => {
  const { downloads, activeCount, retryDownload, removeDownload, clearCompleted } = useDownload();

  if (!isOpen || typeof document === "undefined") return null;

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 backdrop-blur-md p-4 animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[85vh] flex flex-col bg-[#14141e] border border-white/10 rounded-2xl shadow-2xl p-6 animate-slide-up"
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-white/[.08]">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-accent/20 text-accent2 grid place-items-center">
              <Icon name="download" size={17} />
            </span>
            <div>
              <h3 className="font-display font-bold text-lg text-white">Downloads</h3>
              <p className="text-xs text-white/45">
                {activeCount > 0 ? `${activeCount} active download(s)` : `${downloads.length} items`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {downloads.some((d) => d.status === "completed") && (
              <button
                onClick={clearCompleted}
                className="text-xs font-semibold text-white/45 hover:text-white px-2.5 py-1.5 rounded-lg hover:bg-white/10 transition"
              >
                Clear completed
              </button>
            )}
            <button
              onClick={onClose}
              className="w-8 h-8 grid place-items-center rounded-full bg-white/[.06] text-white/60 hover:text-white transition"
            >
              <Icon name="close" size={16} />
            </button>
          </div>
        </div>

        {/* Downloads list */}
        <div className="flex-1 overflow-y-auto py-3 space-y-2 mt-2">
          {downloads.length === 0 ? (
            <div className="py-16 text-center text-white/40 text-sm">
              <div className="w-12 h-12 rounded-2xl bg-white/[.05] grid place-items-center mx-auto mb-3 text-white/30">
                <Icon name="download" size={24} />
              </div>
              No downloads yet. Download any song from its options menu.
            </div>
          ) : (
            downloads.map((item) => {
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

                    {/* Progress bar if downloading */}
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
                        <Icon name="check" size={12} strokeWidth={3} /> Completed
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
                      title="Remove"
                    >
                      <Icon name="close" size={14} />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default DownloadManagerModal;
