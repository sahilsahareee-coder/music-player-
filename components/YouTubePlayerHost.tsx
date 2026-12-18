"use client";

import React, { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useYouTube } from "@/context/YouTubeContext";
import { formatTime } from "@/lib/api";
import Icon from "@/lib/icons";

export const YouTubePlayerHost: React.FC = () => {
  const yt = useYouTube();
  const pathname = usePathname();
  const router = useRouter();
  const playerWrapperRef = useRef<HTMLDivElement | null>(null);
  const iframeHostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    yt.bindIframeElement(iframeHostRef.current);
  }, [yt.bindIframeElement, yt.currentVideo?.id]);

  // Automatically switch to mini-player when navigating away from /youtube
  useEffect(() => {
    if (pathname !== "/youtube" && yt.currentVideo && yt.playerMode === "full") {
      yt.setPlayerMode("mini");
    }
  }, [pathname, yt.currentVideo, yt.playerMode, yt.setPlayerMode]);

  const handleFullscreen = () => {
    const el = playerWrapperRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      el.requestFullscreen?.().catch(() => {});
    }
  };

  const handleExpand = () => {
    yt.setPlayerMode("full");
    if (pathname !== "/youtube") {
      router.push("/youtube");
    }
  };

  const handleReturnToSearch = () => {
    yt.setPlayerMode("mini");
    if (pathname !== "/youtube") {
      router.push("/youtube");
    }
  };

  if (!yt.currentVideo) return null;

  const isFull = yt.playerMode === "full" && pathname === "/youtube";
  const fav = yt.isFavorite(yt.currentVideo.id);
  const progressPct =
    yt.duration > 0 ? Math.min(100, (yt.currentTime / yt.duration) * 100) : 0;

  return (
    <div
      ref={playerWrapperRef}
      className={
        isFull
          ? "fixed inset-0 md:left-60 z-40 bg-[#08080c]/95 backdrop-blur-2xl flex flex-col justify-between p-4 sm:p-6 pb-24 md:pb-8 overflow-y-auto animate-fade-in"
          : "fixed bottom-32 md:bottom-24 right-3 sm:right-5 z-40 w-[300px] sm:w-[340px] bg-[#12121c]/95 backdrop-blur-xl border border-white/15 rounded-2xl shadow-2xl overflow-hidden text-white"
      }
    >
      {/* Top Bar (Full Mode) */}
      {isFull && (
        <div className="flex items-center justify-between gap-3 mb-4 max-w-5xl w-full mx-auto">
          <button
            type="button"
            onClick={handleReturnToSearch}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/[.07] hover:bg-white/[.12] text-xs sm:text-sm font-semibold text-white transition"
          >
            <Icon name="back" size={16} />
            Return to Search
          </button>

          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full bg-red-500/15 text-red-300 text-[11px] font-semibold">
              Official YouTube Player
            </span>
            <button
              type="button"
              onClick={() => yt.toggleFavorite(yt.currentVideo!)}
              className={`w-9 h-9 rounded-full grid place-items-center transition ${
                fav
                  ? "bg-pink-500/20 text-pink-400"
                  : "bg-white/[.07] text-white/70 hover:text-white"
              }`}
              title={fav ? "Remove from YouTube Favorites" : "Add to YouTube Favorites"}
              aria-label="Toggle YouTube Favorite"
            >
              <Icon name="heart" size={16} fill={fav ? "currentColor" : "none"} />
            </button>
            <button
              type="button"
              onClick={handleFullscreen}
              className="w-9 h-9 rounded-full bg-white/[.07] hover:bg-white/[.14] text-white/80 hover:text-white grid place-items-center transition"
              title="Fullscreen"
              aria-label="Toggle Fullscreen"
            >
              <Icon name="expand" size={16} />
            </button>
            <button
              type="button"
              onClick={() => yt.setPlayerMode("mini")}
              className="w-9 h-9 rounded-full bg-white/[.07] hover:bg-white/[.14] text-white/80 hover:text-white grid place-items-center transition"
              title="Minimize to Mini-Player"
              aria-label="Minimize player"
            >
              <Icon name="chevdown" size={18} />
            </button>
            <button
              type="button"
              onClick={yt.closePlayer}
              className="w-9 h-9 rounded-full bg-white/[.07] hover:bg-red-500/20 text-white/70 hover:text-red-300 grid place-items-center transition"
              title="Close YouTube Player"
              aria-label="Close YouTube Player"
            >
              <Icon name="close" size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Persistent IFrame Container (NEVER unmounts between full & mini modes) */}
      <div
        className={
          isFull
            ? "max-w-5xl w-full mx-auto flex-1 flex flex-col justify-center"
            : "relative w-full aspect-video bg-black"
        }
      >
        <div
          className={
            isFull
              ? "relative w-full aspect-video rounded-2xl overflow-hidden bg-black border border-white/10 shadow-2xl"
              : "relative w-full h-full bg-black"
          }
        >
          <div ref={iframeHostRef} className="w-full h-full" />

          {/* Error Overlay */}
          {yt.error && (
            <div className="absolute inset-0 bg-[#0b0b12]/95 flex flex-col items-center justify-center p-4 text-center">
              <img
                src={yt.currentVideo.thumbnail}
                alt={yt.currentVideo.title}
                className="w-20 h-12 object-cover rounded-lg opacity-40 mb-3"
              />
              <p className="text-xs sm:text-sm font-semibold text-red-300 max-w-md">
                {yt.error}
              </p>
              {isFull && (
                <button
                  type="button"
                  onClick={handleReturnToSearch}
                  className="mt-3 px-4 py-1.5 rounded-full accent-bg text-white text-xs font-bold"
                >
                  Return to Search
                </button>
              )}
            </div>
          )}
        </div>

        {/* Full Mode Metadata & Custom Controls */}
        {isFull && (
          <div className="mt-5 bg-white/[.04] border border-white/[.08] rounded-2xl p-4 sm:p-5">
            <div className="flex items-start justify-between gap-4 mb-4">
              <div className="min-w-0">
                <h2 className="font-display font-bold text-base sm:text-xl text-white line-clamp-2">
                  {yt.currentVideo.title}
                </h2>
                <p className="text-xs sm:text-sm text-white/60 mt-1">
                  {yt.currentVideo.channelName}
                </p>
              </div>
              {yt.buffering && (
                <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-white/10 text-white/75 shrink-0">
                  Buffering…
                </span>
              )}
            </div>

            {/* Seek Bar */}
            <div className="flex items-center gap-3 text-xs text-white/55 mb-4">
              <span className="w-10 text-right tabular-nums">{formatTime(yt.currentTime)}</span>
              <div className="relative flex-1 h-1.5 bg-white/15 rounded-full overflow-hidden">
                <div
                  className="h-full accent-bg"
                  style={{ width: `${progressPct}%` }}
                />
                <input
                  type="range"
                  aria-label="Seek YouTube video"
                  min={0}
                  max={yt.duration || 100}
                  step={1}
                  value={yt.currentTime}
                  onChange={(e) => yt.seekTo(Number(e.target.value))}
                  className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                />
              </div>
              <span className="w-10 tabular-nums">{formatTime(yt.duration)}</span>
            </div>

            {/* Play/Pause + Volume */}
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={yt.togglePlay}
                  className="px-5 py-2 rounded-full accent-bg text-white text-xs sm:text-sm font-bold flex items-center gap-2 hover:scale-105 active:scale-95 transition"
                >
                  <Icon name={yt.playing ? "pause" : "play"} size={15} fill="currentColor" />
                  {yt.playing ? "Pause" : "Play"}
                </button>
              </div>

              <div className="flex items-center gap-2 w-36 sm:w-44">
                <Icon
                  name={yt.volume === 0 ? "mute" : "vol"}
                  size={16}
                  className="text-white/60 shrink-0"
                />
                <input
                  type="range"
                  aria-label="YouTube volume"
                  min={0}
                  max={100}
                  value={yt.volume}
                  onChange={(e) => yt.setVolume(Number(e.target.value))}
                  className="w-full accent-violet-500 cursor-pointer"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Mini-Player Footer */}
      {!isFull && (
        <div className="p-2.5 flex items-center justify-between gap-2 bg-[#12121c]">
          <div
            onClick={handleExpand}
            className="min-w-0 flex-1 cursor-pointer"
            title="Open YouTube player"
          >
            <div className="text-xs font-semibold text-white truncate">
              {yt.currentVideo.title}
            </div>
            <div className="text-[11px] text-white/50 truncate">
              {yt.currentVideo.channelName}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={yt.togglePlay}
              className="w-8 h-8 rounded-full accent-bg text-white grid place-items-center"
              aria-label={yt.playing ? "Pause YouTube" : "Play YouTube"}
            >
              <Icon name={yt.playing ? "pause" : "play"} size={14} fill="currentColor" />
            </button>
            <button
              type="button"
              onClick={handleExpand}
              className="w-8 h-8 rounded-full bg-white/[.08] hover:bg-white/[.15] text-white/80 grid place-items-center"
              aria-label="Expand YouTube player"
              title="Expand"
            >
              <Icon name="expand" size={14} />
            </button>
            <button
              type="button"
              onClick={yt.closePlayer}
              className="w-8 h-8 rounded-full bg-white/[.08] hover:bg-red-500/20 text-white/70 hover:text-red-300 grid place-items-center"
              aria-label="Close YouTube mini-player"
              title="Close"
            >
              <Icon name="close" size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default YouTubePlayerHost;
