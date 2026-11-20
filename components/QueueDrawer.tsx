"use client";

import React from "react";
import { createPortal } from "react-dom";
import { usePlayer } from "@/context/PlayerContext";
import { getImage, formatTime } from "@/lib/api";
import Icon from "@/lib/icons";

interface QueueDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

export const QueueDrawer: React.FC<QueueDrawerProps> = ({ isOpen, onClose }) => {
  const { queue, index, current, playing, playList, removeFromQueue, clearQueue } = usePlayer();

  if (!isOpen || typeof document === "undefined") return null;

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[120] flex justify-end bg-black/60 backdrop-blur-sm animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md h-full bg-[#111119] border-l border-white/10 shadow-2xl flex flex-col p-5 animate-slide-up sm:animate-none"
      >
        <div className="flex items-center justify-between pb-4 border-b border-white/5">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-accent/20 text-accent2 grid place-items-center">
              <Icon name="playlist" size={17} />
            </span>
            <div>
              <h3 className="font-display font-bold text-lg text-white">Queue</h3>
              <p className="text-xs text-white/45">{queue.length} songs</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {queue.length > 0 && (
              <button
                onClick={clearQueue}
                className="text-xs text-white/45 hover:text-white px-2.5 py-1 rounded-lg hover:bg-white/10 transition"
              >
                Clear
              </button>
            )}
            <button
              onClick={onClose}
              className="w-8 h-8 grid place-items-center rounded-full bg-white/[.06] text-white/60 hover:text-white"
            >
              <Icon name="close" size={16} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto py-3 space-y-1">
          {queue.length === 0 ? (
            <div className="h-60 grid place-items-center text-center text-white/40 text-sm">
              Your queue is empty
            </div>
          ) : (
            queue.map((song, i) => {
              const isCurrent = i === index;
              return (
                <div
                  key={`${song.id}-${i}`}
                  onClick={() => playList(queue, i)}
                  className={`group flex items-center gap-3 p-2 rounded-xl cursor-pointer transition ${
                    isCurrent ? "bg-accent/20 text-white" : "hover:bg-white/[.06] text-white/80"
                  }`}
                >
                  <div className="w-6 text-center text-xs text-white/40 shrink-0">
                    {isCurrent && playing ? (
                      <span className="inline-flex gap-[2px] h-3 items-end justify-center">
                        <i className="eqbar animate-eq" />
                        <i className="eqbar animate-eq [animation-delay:.2s]" />
                        <i className="eqbar animate-eq [animation-delay:.4s]" />
                      </span>
                    ) : (
                      i + 1
                    )}
                  </div>
                  <img
                    src={getImage(song, "150x150")}
                    alt=""
                    className="w-10 h-10 rounded-lg object-cover shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className={`font-semibold text-sm truncate ${isCurrent ? "text-accent2" : "text-white"}`}>
                      {song.name}
                    </div>
                    <div className="text-xs text-white/50 truncate">
                      {song.primaryArtists || song.album?.name || "Single"}
                    </div>
                  </div>
                  <div className="text-xs text-white/40 tabular-nums">
                    {formatTime(song.duration)}
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      removeFromQueue(i);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1 text-white/40 hover:text-red-400 transition"
                    title="Remove"
                  >
                    <Icon name="close" size={14} />
                  </button>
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

export default QueueDrawer;
