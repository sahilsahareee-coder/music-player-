"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { Song, api, getImage, formatTime } from "@/lib/api";
import { usePlayer } from "@/context/PlayerContext";
import { LyricsData, LyricLine, parseLrc, getActiveLyricIndex } from "@/lib/lyrics";
import { decodeHtmlEntities, extractArtistNames } from "@/lib/search";
import Icon from "@/lib/icons";

interface LyricsModalProps {
  song?: Song | null;
  isOpen: boolean;
  onClose: () => void;
}

const lyricsCache = new Map<string, LyricsData>();

export const LyricsModal: React.FC<LyricsModalProps> = ({ song, isOpen, onClose }) => {
  const player = usePlayer();
  const activeSong = player.current || song || null;

  const [lyricsData, setLyricsData] = useState<LyricsData | null>(null);
  const [status, setStatus] = useState<"loading" | "ok" | "none" | "error">("loading");
  const [fullscreen, setFullscreen] = useState(false);
  const [userScrolled, setUserScrolled] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const lineRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const userScrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Fetch lyrics whenever the modal is open and activeSong changes
  useEffect(() => {
    if (!isOpen || !activeSong?.id) return;

    const cached = lyricsCache.get(activeSong.id);
    if (cached) {
      setLyricsData(cached);
      setStatus(
        cached.syncedLyrics || cached.plainLyrics || cached.instrumental ? "ok" : "none"
      );
      return;
    }

    const controller = new AbortController();
    let mounted = true;
    setStatus("loading");
    setLyricsData(null);

    api
      .songLyrics(activeSong, controller.signal)
      .then((data) => {
        if (!mounted) return;
        lyricsCache.set(activeSong.id, data);
        setLyricsData(data);
        if (data.syncedLyrics || data.plainLyrics || data.instrumental) {
          setStatus("ok");
        } else {
          setStatus("none");
        }
      })
      .catch((err) => {
        if (!mounted || err?.name === "AbortError") return;
        setStatus("error");
      });

    return () => {
      mounted = false;
      controller.abort();
    };
  }, [isOpen, activeSong?.id, retryNonce]);

  // Reset scroll state on song change
  useEffect(() => {
    setUserScrolled(false);
    lineRefs.current = [];
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: "auto" });
    }
  }, [activeSong?.id]);

  // Keyboard shortcuts (Escape to exit fullscreen or close)
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (fullscreen) {
          setFullscreen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, fullscreen, onClose]);

  // Cleanup user scroll timer
  useEffect(() => {
    return () => {
      if (userScrollTimerRef.current) clearTimeout(userScrollTimerRef.current);
    };
  }, []);

  const syncedLines: LyricLine[] = useMemo(() => {
    if (!lyricsData?.syncedLyrics) return [];
    return parseLrc(lyricsData.syncedLyrics);
  }, [lyricsData?.syncedLyrics]);

  const isSynced = syncedLines.length > 0;

  const plainLines: string[] = useMemo(() => {
    if (!lyricsData?.plainLyrics) return [];
    return lyricsData.plainLyrics.split(/\r?\n/);
  }, [lyricsData?.plainLyrics]);

  const activeIndex = useMemo(() => {
    if (!isSynced) return -1;
    return getActiveLyricIndex(syncedLines, player.progress);
  }, [isSynced, syncedLines, player.progress]);

  const scrollToActiveLine = useCallback(
    (behavior: ScrollBehavior = "smooth") => {
      const container = scrollContainerRef.current;
      if (!container || activeIndex < 0) return;
      const el = lineRefs.current[activeIndex];
      if (!el) return;

      const containerHeight = container.clientHeight;
      const targetTop =
        el.offsetTop - containerHeight / 2 + el.clientHeight / 2;

      container.scrollTo({
        top: Math.max(0, targetTop),
        behavior,
      });
    },
    [activeIndex]
  );

  // Auto-scroll when activeIndex changes (unless user manually scrolled recently)
  useEffect(() => {
    if (!isOpen || !isSynced || userScrolled || activeIndex < 0) return;
    scrollToActiveLine("smooth");
  }, [isOpen, isSynced, userScrolled, activeIndex, scrollToActiveLine]);

  const handleUserScrollIntent = useCallback(() => {
    if (!isSynced) return;

    setUserScrolled(true);
    if (userScrollTimerRef.current) clearTimeout(userScrollTimerRef.current);
    userScrollTimerRef.current = setTimeout(() => {
      setUserScrolled(false);
    }, 4500);
  }, [isSynced]);

  const handleResync = () => {
    if (userScrollTimerRef.current) clearTimeout(userScrollTimerRef.current);
    setUserScrolled(false);
    scrollToActiveLine("smooth");
  };

  const handleLineClick = (time: number) => {
    player.seek(time);
    if (userScrollTimerRef.current) clearTimeout(userScrollTimerRef.current);
    setUserScrolled(false);
  };

  if (!isOpen || !activeSong || typeof document === "undefined") return null;

  const songTitle = decodeHtmlEntities(activeSong.name);
  const artistName =
    extractArtistNames(activeSong) ||
    decodeHtmlEntities(activeSong.album?.name || "Unknown Artist");
  const artwork = getImage(activeSong, "500x500");
  const progressPercent = player.duration
    ? Math.min(100, Math.max(0, (player.progress / player.duration) * 100))
    : 0;

  return createPortal(
    <div
      onClick={fullscreen ? undefined : onClose}
      className={`fixed inset-0 z-[120] bg-black/85 backdrop-blur-xl flex items-center justify-center animate-fade-in ${
        fullscreen ? "p-0" : "p-0 sm:p-5 md:p-8"
      }`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full flex flex-col overflow-hidden bg-[#0c0c14] text-white shadow-2xl border-white/10 transition-all duration-300 ${
          fullscreen
            ? "h-[100dvh] max-w-none rounded-none border-0"
            : "h-[100dvh] sm:h-[88vh] sm:max-w-3xl sm:rounded-3xl sm:border animate-slide-up"
        }`}
      >
        {/* Ambient blurred album artwork backdrop */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <img
            src={artwork}
            alt=""
            className="w-full h-full object-cover scale-125 blur-3xl opacity-25 transition-all duration-700"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#131122]/85 via-[#0c0c14]/92 to-[#08080c]/98" />
        </div>

        {/* Top Header */}
        <header className="relative z-10 flex items-center justify-between gap-3 px-4 sm:px-7 pt-safe py-4 border-b border-white/[.08] bg-black/20 backdrop-blur-md shrink-0">
          <div className="flex items-center gap-3.5 min-w-0 flex-1">
            <img
              src={artwork}
              alt={songTitle}
              className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl object-cover shadow-lg shadow-black/50 shrink-0 bg-white/5"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="font-display font-bold text-base sm:text-xl truncate text-white">
                  {songTitle}
                </h2>
                {status === "ok" && (
                  <span
                    className={`shrink-0 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                      isSynced
                        ? "bg-emerald-500/15 text-emerald-300 border-emerald-400/25"
                        : "bg-white/10 text-white/60 border-white/15"
                    }`}
                  >
                    {isSynced ? "Synced" : "Lyrics"}
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm text-white/60 truncate mt-0.5">
                {artistName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setFullscreen((f) => !f)}
              className="hidden sm:grid w-9 h-9 place-items-center rounded-full text-white/65 hover:text-white hover:bg-white/10 transition"
              title={fullscreen ? "Exit fullscreen" : "Fullscreen lyrics"}
              aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen lyrics"}
            >
              <Icon name={fullscreen ? "compress" : "expand"} size={17} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 grid place-items-center rounded-full text-white/65 hover:text-white hover:bg-white/10 transition"
              title="Close lyrics"
              aria-label="Close lyrics"
            >
              <Icon name="close" size={19} />
            </button>
          </div>
        </header>

        {/* Scrollable Lyrics Viewport */}
        <div
          ref={scrollContainerRef}
          onWheel={handleUserScrollIntent}
          onTouchMove={handleUserScrollIntent}
          className="relative z-10 flex-1 overflow-y-auto px-5 sm:px-10 md:px-14 py-8 sm:py-12 scroll-smooth"
        >
          {status === "loading" && (
            <div className="max-w-2xl mx-auto space-y-6 py-8">
              {[75, 90, 60, 85, 70, 55, 80].map((w, i) => (
                <div
                  key={i}
                  className="h-7 sm:h-9 rounded-lg bg-white/[.07] animate-pulse"
                  style={{ width: `${w}%`, animationDelay: `${i * 80}ms` }}
                />
              ))}
            </div>
          )}

          {status === "error" && (
            <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center px-4">
              <div className="w-14 h-14 rounded-full bg-white/5 border border-white/10 grid place-items-center mb-4 text-white/45">
                <Icon name="lyrics" size={24} />
              </div>
              <p className="text-base sm:text-lg font-semibold text-white/85">
                Couldn&apos;t load lyrics
              </p>
              <p className="text-sm text-white/45 mt-1 max-w-sm">
                There was a problem connecting to the lyrics service.
              </p>
              <button
                type="button"
                onClick={() => {
                  lyricsCache.delete(activeSong.id);
                  setRetryNonce((n) => n + 1);
                }}
                className="mt-5 px-5 py-2 rounded-full bg-white/10 hover:bg-white/20 text-sm font-semibold text-white transition"
              >
                Try Again
              </button>
            </div>
          )}

          {status === "none" && (
            <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center px-4">
              <div className="w-14 h-14 rounded-full bg-white/5 border border-white/10 grid place-items-center mb-4 text-white/45">
                <Icon name="lyrics" size={24} />
              </div>
              <p className="text-base sm:text-lg font-semibold text-white/85">
                Lyrics unavailable
              </p>
              <p className="text-sm text-white/45 mt-1 max-w-sm">
                We couldn&apos;t find lyrics for &ldquo;{songTitle}&rdquo;.
              </p>
            </div>
          )}

          {status === "ok" && lyricsData?.instrumental && !isSynced && !plainLines.length && (
            <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center px-4">
              <div className="w-16 h-16 rounded-full bg-white/5 border border-white/10 grid place-items-center mb-4 text-accent2">
                <Icon name="album" size={28} />
              </div>
              <p className="text-xl sm:text-2xl font-display font-bold text-white">
                Instrumental
              </p>
              <p className="text-sm text-white/50 mt-1">
                Enjoy the music — this track has no vocals.
              </p>
            </div>
          )}

          {/* Synchronized LRC Lyrics */}
          {status === "ok" && isSynced && (
            <div className="max-w-2xl mx-auto space-y-4 sm:space-y-5 py-[22vh]">
              {syncedLines.map((line, idx) => {
                const isActive = idx === activeIndex;
                const isPast = activeIndex >= 0 && idx < activeIndex;

                return (
                  <button
                    key={`${idx}-${line.time}`}
                    ref={(el) => {
                      lineRefs.current[idx] = el;
                    }}
                    type="button"
                    onClick={() => handleLineClick(line.time)}
                    className={`group w-full text-left flex items-baseline gap-3 sm:gap-4 rounded-xl px-2 py-1.5 -mx-2 transition-all duration-300 ease-out cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 ${
                      isActive
                        ? "text-white opacity-100 scale-[1.02] origin-left"
                        : isPast
                        ? "text-white/35 hover:text-white/75"
                        : "text-white/50 hover:text-white/85"
                    }`}
                  >
                    <span
                      className={`hidden sm:inline-block w-11 shrink-0 text-xs font-mono tabular-nums transition-opacity ${
                        isActive
                          ? "opacity-75 text-accent2"
                          : "opacity-0 group-hover:opacity-60 text-white/60"
                      }`}
                    >
                      {formatTime(line.time)}
                    </span>
                    <span
                      className={`font-display font-bold leading-snug tracking-tight transition-all duration-300 ${
                        fullscreen
                          ? "text-2xl sm:text-4xl md:text-[2.5rem]"
                          : "text-xl sm:text-3xl"
                      } ${isActive ? "drop-shadow-[0_0_20px_rgba(255,255,255,0.22)]" : ""}`}
                    >
                      {line.text}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Plain (Unsynced) Lyrics Fallback */}
          {status === "ok" && !isSynced && plainLines.length > 0 && (
            <div className="max-w-2xl mx-auto space-y-3 sm:space-y-4 py-4 select-text">
              {plainLines.map((line, idx) =>
                line.trim() ? (
                  <p
                    key={idx}
                    className={`font-display font-semibold leading-snug text-white/85 ${
                      fullscreen ? "text-xl sm:text-3xl" : "text-lg sm:text-2xl"
                    }`}
                  >
                    {line}
                  </p>
                ) : (
                  <div key={idx} className="h-3 sm:h-4" />
                )
              )}
            </div>
          )}
        </div>

        {/* Floating Re-Sync Pill when user manually scrolls */}
        {status === "ok" && isSynced && userScrolled && (
          <div className="relative z-20 flex justify-center -mt-12 mb-3 pointer-events-none">
            <button
              type="button"
              onClick={handleResync}
              className="pointer-events-auto flex items-center gap-2 px-4 py-2 rounded-full bg-white text-black font-semibold text-xs sm:text-sm shadow-xl shadow-black/50 hover:scale-105 active:scale-95 transition"
            >
              <span>Sync to current line</span>
            </button>
          </div>
        )}

        {/* Integrated Mini Playback & Seek Controls */}
        <footer className="relative z-10 px-4 sm:px-8 py-3.5 pb-safe border-t border-white/[.08] bg-black/35 backdrop-blur-md shrink-0">
          <div className="max-w-2xl mx-auto">
            {/* Seek Bar */}
            <div className="flex items-center gap-3 text-xs text-white/55 font-medium tabular-nums mb-2.5">
              <span className="w-9 text-right">{formatTime(player.progress)}</span>
              <div className="relative flex-1 group py-1.5 flex items-center">
                <div className="h-1.5 w-full bg-white/15 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-white rounded-full transition-[width] duration-150"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <input
                  type="range"
                  min="0"
                  max={player.duration || 100}
                  step="0.25"
                  value={player.progress}
                  onChange={(e) => player.seek(Number(e.target.value))}
                  aria-label="Seek audio position"
                  className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                />
              </div>
              <span className="w-9 text-left">{formatTime(player.duration)}</span>
            </div>

            {/* Playback Buttons */}
            <div className="flex items-center justify-center gap-6">
              <button
                type="button"
                onClick={player.prev}
                className="w-9 h-9 grid place-items-center text-white/75 hover:text-white transition active:scale-95 rounded-full hover:bg-white/10"
                title="Previous"
                aria-label="Previous track"
              >
                <Icon name="prev" size={20} fill="currentColor" />
              </button>

              <button
                type="button"
                onClick={player.togglePlay}
                className="w-11 h-11 rounded-full bg-white text-black grid place-items-center hover:scale-105 active:scale-95 transition shadow-lg"
                title={player.buffering ? "Buffering…" : player.playing ? "Pause" : "Play"}
                aria-label={player.playing ? "Pause" : "Play"}
              >
                {player.buffering ? (
                  <span className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                ) : (
                  <Icon
                    name={player.playing ? "pause" : "play"}
                    size={20}
                    fill="currentColor"
                  />
                )}
              </button>

              <button
                type="button"
                onClick={player.next}
                className="w-9 h-9 grid place-items-center text-white/75 hover:text-white transition active:scale-95 rounded-full hover:bg-white/10"
                title="Next"
                aria-label="Next track"
              >
                <Icon name="nextt" size={20} fill="currentColor" />
              </button>
            </div>
          </div>
        </footer>
      </div>
    </div>,
    document.body
  );
};

export default LyricsModal;
