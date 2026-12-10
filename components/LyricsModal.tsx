"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { Song, api, getImage, formatTime } from "@/lib/api";
import { usePlayer } from "@/context/PlayerContext";
import { useLibrary } from "@/context/LibraryContext";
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
  const { resolvedTheme } = useLibrary();
  const isLight = resolvedTheme === "light";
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
      className={`fixed inset-0 z-[120] backdrop-blur-xl flex items-center justify-center animate-fade-in ${
        isLight ? "bg-slate-900/45" : "bg-black/85"
      } ${fullscreen ? "p-0" : "p-0 sm:p-5 md:p-8"}`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full flex flex-col overflow-hidden shadow-2xl transition-all duration-300 ${
          isLight
            ? "bg-white text-[#101828] border-[#EAECF0]"
            : "bg-[#0B0F19] text-[#F9FAFB] border-[#374151]"
        } ${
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
            className={`w-full h-full object-cover scale-125 blur-3xl transition-all duration-700 ${
              isLight ? "opacity-10" : "opacity-25"
            }`}
          />
          <div
            className={`absolute inset-0 ${
              isLight
                ? "bg-gradient-to-b from-[#F7F9FC]/92 via-white/95 to-white"
                : "bg-gradient-to-b from-[#111827]/85 via-[#0B0F19]/92 to-[#0B0F19]/98"
            }`}
          />
        </div>

        {/* Top Header */}
        <header
          className={`relative z-10 flex items-center justify-between gap-3 px-4 sm:px-7 pt-safe py-4 border-b backdrop-blur-md shrink-0 ${
            isLight
              ? "border-[#EAECF0] bg-white/85"
              : "border-[#374151]/75 bg-[#111827]/60"
          }`}
        >
          <div className="flex items-center gap-3.5 min-w-0 flex-1">
            <img
              src={artwork}
              alt={songTitle}
              className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl object-cover shadow-md shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 min-w-0">
                <h2
                  className={`font-display font-bold text-base sm:text-xl truncate ${
                    isLight ? "text-[#101828]" : "text-[#F9FAFB]"
                  }`}
                >
                  {songTitle}
                </h2>
                {status === "ok" && (
                  <span
                    className={`shrink-0 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                      isSynced
                        ? isLight
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-emerald-500/15 text-emerald-300 border-emerald-400/25"
                        : isLight
                        ? "bg-[#F2F4F7] text-[#475467] border-[#EAECF0]"
                        : "bg-[#1F2937] text-[#D1D5DB] border-[#374151]"
                    }`}
                  >
                    {isSynced ? "Synced" : "Lyrics"}
                  </span>
                )}
              </div>
              <p
                className={`text-xs sm:text-sm truncate mt-0.5 ${
                  isLight ? "text-[#475467]" : "text-[#9CA3AF]"
                }`}
              >
                {artistName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setFullscreen((f) => !f)}
              className={`hidden sm:grid w-9 h-9 place-items-center rounded-full transition ${
                isLight
                  ? "bg-[#F2F4F7] text-[#475467] hover:text-[#101828] hover:bg-[#E4E7EC]"
                  : "text-[#D1D5DB] hover:text-white hover:bg-white/10"
              }`}
              title={fullscreen ? "Exit fullscreen" : "Fullscreen lyrics"}
              aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen lyrics"}
            >
              <Icon name={fullscreen ? "compress" : "expand"} size={17} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className={`w-9 h-9 grid place-items-center rounded-full transition ${
                isLight
                  ? "bg-[#F2F4F7] text-[#475467] hover:text-[#101828] hover:bg-[#E4E7EC]"
                  : "text-[#D1D5DB] hover:text-white hover:bg-white/10"
              }`}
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
                  className={`h-7 sm:h-9 rounded-lg animate-pulse ${
                    isLight ? "bg-[#EAECF0]" : "bg-[#1F2937]"
                  }`}
                  style={{ width: `${w}%`, animationDelay: `${i * 80}ms` }}
                />
              ))}
            </div>
          )}

          {status === "error" && (
            <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center px-4">
              <div
                className={`w-14 h-14 rounded-full border grid place-items-center mb-4 ${
                  isLight
                    ? "bg-[#F2F4F7] border-[#EAECF0] text-[#475467]"
                    : "bg-[#111827] border-[#374151] text-[#9CA3AF]"
                }`}
              >
                <Icon name="lyrics" size={24} />
              </div>
              <p
                className={`text-base sm:text-lg font-semibold ${
                  isLight ? "text-[#101828]" : "text-[#F9FAFB]"
                }`}
              >
                Couldn&apos;t load lyrics
              </p>
              <p className={`text-sm mt-1 max-w-sm ${isLight ? "text-[#667085]" : "text-[#9CA3AF]"}`}>
                There was a problem connecting to the lyrics service.
              </p>
              <button
                type="button"
                onClick={() => {
                  lyricsCache.delete(activeSong.id);
                  setRetryNonce((n) => n + 1);
                }}
                className={`mt-5 px-5 py-2 rounded-full text-sm font-semibold transition ${
                  isLight
                    ? "bg-[#F2F4F7] hover:bg-[#E4E7EC] text-[#101828]"
                    : "bg-[#1F2937] hover:bg-[#273449] text-white"
                }`}
              >
                Try Again
              </button>
            </div>
          )}

          {status === "none" && (
            <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center px-4">
              <div
                className={`w-14 h-14 rounded-full border grid place-items-center mb-4 ${
                  isLight
                    ? "bg-[#F2F4F7] border-[#EAECF0] text-[#475467]"
                    : "bg-[#111827] border-[#374151] text-[#9CA3AF]"
                }`}
              >
                <Icon name="lyrics" size={24} />
              </div>
              <p
                className={`text-base sm:text-lg font-semibold ${
                  isLight ? "text-[#101828]" : "text-[#F9FAFB]"
                }`}
              >
                Lyrics unavailable
              </p>
              <p className={`text-sm mt-1 max-w-sm ${isLight ? "text-[#667085]" : "text-[#9CA3AF]"}`}>
                We couldn&apos;t find lyrics for &ldquo;{songTitle}&rdquo;.
              </p>
            </div>
          )}

          {status === "ok" && lyricsData?.instrumental && !isSynced && !plainLines.length && (
            <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center px-4">
              <div
                className={`w-16 h-16 rounded-full border grid place-items-center mb-4 text-accent ${
                  isLight ? "bg-[#F2F4F7] border-[#EAECF0]" : "bg-[#111827] border-[#374151]"
                }`}
              >
                <Icon name="album" size={28} />
              </div>
              <p
                className={`text-xl sm:text-2xl font-display font-bold ${
                  isLight ? "text-[#101828]" : "text-[#F9FAFB]"
                }`}
              >
                Instrumental
              </p>
              <p className={`text-sm mt-1 ${isLight ? "text-[#667085]" : "text-[#9CA3AF]"}`}>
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
                    className={`group w-full text-left flex items-baseline gap-3 sm:gap-4 rounded-2xl px-3.5 py-2.5 -mx-3.5 transition-all duration-300 ease-out cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                      isActive
                        ? isLight
                          ? "bg-[#EFF6FF] text-[#155EEF] opacity-100 scale-[1.01] origin-left shadow-sm"
                          : "bg-slate-800 text-white opacity-100 scale-[1.01] origin-left shadow-md"
                        : isPast
                        ? isLight
                          ? "text-[#98A2B3] hover:text-[#475467] hover:bg-[#F2F4F7]"
                          : "text-[#6B7280] hover:text-[#D1D5DB] hover:bg-white/[.04]"
                        : isLight
                        ? "text-[#667085] hover:text-[#101828] hover:bg-[#F2F4F7]"
                        : "text-[#D1D5DB] hover:text-white hover:bg-white/[.04]"
                    }`}
                  >
                    <span
                      className={`hidden sm:inline-block w-11 shrink-0 text-xs font-mono tabular-nums transition-opacity ${
                        isActive
                          ? isLight
                            ? "opacity-90 text-[#155EEF]"
                            : "opacity-90 text-accent2"
                          : isLight
                          ? "opacity-0 group-hover:opacity-70 text-[#475467]"
                          : "opacity-0 group-hover:opacity-70 text-[#9CA3AF]"
                      }`}
                    >
                      {formatTime(line.time)}
                    </span>
                    <span
                      className={`font-display font-bold leading-snug tracking-tight transition-all duration-300 ${
                        fullscreen
                          ? "text-2xl sm:text-4xl md:text-[2.5rem]"
                          : "text-xl sm:text-3xl"
                      }`}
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
                    className={`font-display font-semibold leading-snug ${
                      isLight ? "text-[#101828]" : "text-[#F9FAFB]"
                    } ${fullscreen ? "text-xl sm:text-3xl" : "text-lg sm:text-2xl"}`}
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
              className={`pointer-events-auto flex items-center gap-2 px-4 py-2 rounded-full font-semibold text-xs sm:text-sm shadow-xl hover:scale-105 active:scale-95 transition ${
                isLight ? "bg-[#101828] text-white" : "bg-white text-[#0B0F19]"
              }`}
            >
              <span>Sync to current line</span>
            </button>
          </div>
        )}

        {/* Integrated Mini Playback & Seek Controls */}
        <footer
          className={`relative z-10 px-4 sm:px-8 py-3.5 pb-safe border-t backdrop-blur-md shrink-0 ${
            isLight
              ? "border-[#EAECF0] bg-[#F7F9FC]/95 text-[#101828]"
              : "border-[#374151]/75 bg-[#111827]/85 text-[#F9FAFB]"
          }`}
        >
          <div className="max-w-2xl mx-auto">
            {/* Seek Bar */}
            <div
              className={`flex items-center gap-3 text-xs font-medium tabular-nums mb-2.5 ${
                isLight ? "text-[#475467]" : "text-[#D1D5DB]"
              }`}
            >
              <span className="w-9 text-right">{formatTime(player.progress)}</span>
              <div className="relative flex-1 group py-1.5 flex items-center">
                <div
                  className={`h-1.5 w-full rounded-full overflow-hidden ${
                    isLight ? "bg-[#D0D5DD]" : "bg-[#374151]"
                  }`}
                >
                  <div
                    className={`h-full rounded-full transition-[width] duration-150 ${
                      isLight ? "bg-[#155EEF]" : "accent-bg"
                    }`}
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <span
                  className={`pointer-events-none absolute w-3 h-3 rounded-full shadow transition-transform group-hover:scale-125 ${
                    isLight ? "bg-[#155EEF]" : "bg-white"
                  }`}
                  style={{ left: `calc(${progressPercent}% - 6px)` }}
                />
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
                className={`w-9 h-9 grid place-items-center transition active:scale-95 rounded-full focus-visible:ring-2 focus-visible:ring-accent ${
                  isLight
                    ? "bg-[#F2F4F7] hover:bg-[#E4E7EC] text-[#344054] hover:text-[#101828]"
                    : "text-[#D1D5DB] hover:text-white hover:bg-white/10"
                }`}
                title="Previous"
                aria-label="Previous track"
              >
                <Icon name="prev" size={20} fill="currentColor" />
              </button>

              <button
                type="button"
                onClick={player.togglePlay}
                className={`w-11 h-11 rounded-full grid place-items-center hover:scale-105 active:scale-95 transition shadow-md focus-visible:ring-2 focus-visible:ring-accent ${
                  isLight
                    ? "bg-[#F2F4F7] hover:bg-[#E4E7EC] text-[#101828] border border-[#EAECF0]"
                    : "bg-white hover:bg-[#F9FAFB] text-[#0B0F19]"
                }`}
                title={player.buffering ? "Buffering…" : player.playing ? "Pause" : "Play"}
                aria-label={player.playing ? "Pause" : "Play"}
              >
                {player.buffering ? (
                  <span
                    className={`w-4 h-4 border-2 rounded-full animate-spin ${
                      isLight
                        ? "border-[#101828]/25 border-t-[#101828]"
                        : "border-[#0B0F19]/30 border-t-[#0B0F19]"
                    }`}
                  />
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
                className={`w-9 h-9 grid place-items-center transition active:scale-95 rounded-full focus-visible:ring-2 focus-visible:ring-accent ${
                  isLight
                    ? "bg-[#F2F4F7] hover:bg-[#E4E7EC] text-[#344054] hover:text-[#101828]"
                    : "text-[#D1D5DB] hover:text-white hover:bg-white/10"
                }`}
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
