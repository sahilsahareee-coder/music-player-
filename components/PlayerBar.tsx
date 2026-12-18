"use client";

import React, { useState, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { usePlayer } from "@/context/PlayerContext";
import { useLibrary } from "@/context/LibraryContext";
import { useDownload } from "@/context/DownloadContext";
import { getImage, formatTime } from "@/lib/api";
import Icon from "@/lib/icons";
import LyricsModal from "./LyricsModal";
import EqualizerModal from "./EqualizerModal";
import SleepTimerModal from "./SleepTimerModal";
import QueueDrawer from "./QueueDrawer";
import AddToPlaylistModal from "./AddToPlaylistModal";

export const PlayerBar: React.FC = () => {
  const player = usePlayer();
  const library = useLibrary();
  const { startDownload, isDownloading, getDownload, isDownloaded, deleteOffline } = useDownload();

  const [expanded, setExpanded] = useState(false);
  const [lyricsOpen, setLyricsOpen] = useState(false);
  const [eqOpen, setEqOpen] = useState(false);
  const [timerOpen, setTimerOpen] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [playlistModalOpen, setPlaylistModalOpen] = useState(false);

  const pathname = usePathname();

  // Close expanded player or modals on Android Back button without interrupting playback
  const hasOverlay =
    expanded || lyricsOpen || eqOpen || timerOpen || queueOpen || playlistModalOpen;
  const hasOverlayRef = useRef(hasOverlay);
  hasOverlayRef.current = hasOverlay;
  const pushedOverlayHistoryRef = useRef(false);
  const lastPathnameRef = useRef(pathname);

  // If the route changes while an overlay is open, close overlays without popping history
  useEffect(() => {
    if (lastPathnameRef.current !== pathname) {
      lastPathnameRef.current = pathname;
      if (hasOverlayRef.current) {
        pushedOverlayHistoryRef.current = false;
        setPlaylistModalOpen(false);
        setQueueOpen(false);
        setTimerOpen(false);
        setEqOpen(false);
        setLyricsOpen(false);
        setExpanded(false);
      }
    }
  }, [pathname]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (hasOverlay && !pushedOverlayHistoryRef.current) {
      pushedOverlayHistoryRef.current = true;
      // Preserve Next.js App Router internal history.state (__NA, tree, etc.)
      const nextState =
        window.history.state && typeof window.history.state === "object"
          ? { ...window.history.state, chillPlayerOverlay: true }
          : { chillPlayerOverlay: true };
      window.history.pushState(nextState, "");
    } else if (!hasOverlay && pushedOverlayHistoryRef.current) {
      pushedOverlayHistoryRef.current = false;
      if (window.history.state?.chillPlayerOverlay) {
        window.history.back();
      }
    }
  }, [hasOverlay]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onPopState = () => {
      if (hasOverlayRef.current) {
        pushedOverlayHistoryRef.current = false;
        setPlaylistModalOpen(false);
        setQueueOpen(false);
        setTimerOpen(false);
        setEqOpen(false);
        setLyricsOpen(false);
        setExpanded(false);
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // Sleep Timer logic
  const [timerRemaining, setTimerRemaining] = useState<number | null>(null);
  const timerEndRef = useRef<number | null>(null);

  useEffect(() => {
    if (!timerEndRef.current) return;
    const interval = setInterval(() => {
      if (!timerEndRef.current) return;
      const rem = timerEndRef.current - Date.now();
      if (rem <= 0) {
        player.pause();
        timerEndRef.current = null;
        setTimerRemaining(null);
      } else {
        setTimerRemaining(rem);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [player]);

  const handleSetTimer = (minutes: number | null) => {
    if (minutes === null) {
      timerEndRef.current = null;
      setTimerRemaining(null);
    } else if (minutes === -1) {
      const remSec = (player.duration || 0) - (player.progress || 0);
      const remMs = Math.max(1000, remSec * 1000);
      timerEndRef.current = Date.now() + remMs;
      setTimerRemaining(remMs);
    } else {
      const ms = minutes * 60 * 1000;
      timerEndRef.current = Date.now() + ms;
      setTimerRemaining(ms);
    }
  };

  const song = player.current;
  if (!song) return null;

  const isFav = library.isFav(song.id);
  const isLight = library.resolvedTheme === "light";
  const downloading = isDownloading(song.id);
  const downloaded = isDownloaded(song.id);
  const downloadItem = getDownload(song.id);
  const progressPercent = player.duration ? (player.progress / player.duration) * 100 : 0;

  return (
    <>
      {/* Desktop / Mobile Bottom Player Bar */}
      {player.autoplayBlocked && (
        <div className="fixed bottom-28 md:bottom-20 right-4 z-40">
          <button
            type="button"
            onClick={player.resumeBlockedPlayback}
            className="accent-bg text-white text-xs font-bold px-4 py-2 rounded-full shadow-xl shadow-accent/30 animate-bounce"
          >
            Tap to start listening
          </button>
        </div>
      )}
      <footer className="fixed md:static bottom-14 md:bottom-0 inset-x-0 z-30 bg-[#0c0c12]/95 backdrop-blur-xl border-t border-white/[.08] px-3 sm:px-6 py-2 sm:py-3 text-white">
        {/* Mobile top mini-progress bar */}
        <div
          className={`md:hidden absolute top-0 inset-x-0 h-[2px] overflow-hidden ${
            isLight ? "bg-[#D0D5DD]" : "bg-white/10"
          }`}
        >
          <div
            className="h-full accent-bg transition-all duration-200"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        <div className="max-w-[1700px] mx-auto flex items-center justify-between gap-3 sm:gap-6">
          {/* Left: Song Details */}
          <div
            onClick={() => setExpanded(true)}
            className="flex items-center gap-3 min-w-0 flex-1 md:flex-initial md:w-72 cursor-pointer md:cursor-default"
          >
            <div className="relative w-11 h-11 sm:w-12 sm:h-12 rounded-lg overflow-hidden shrink-0 shadow-md bg-white/5">
              <img
                src={getImage(song, "150x150")}
                alt=""
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-sm truncate hover:text-accent2 transition">
                {song.name}
              </div>
              <div className="text-xs text-white/50 truncate">
                {song.primaryArtists || song.album?.name || "Single"}
              </div>
            </div>

            <div className="hidden sm:flex items-center gap-1.5 ml-1">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  library.toggleFav(song);
                }}
                className={`w-8 h-8 grid place-items-center rounded-full transition ${
                  isFav ? "text-accent2" : "text-white/45 hover:text-white"
                }`}
                title="Favorite"
              >
                <Icon name="heart" size={17} fill={isFav ? "currentColor" : "none"} />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPlaylistModalOpen(true);
                }}
                className="w-8 h-8 grid place-items-center rounded-full text-white/45 hover:text-white transition"
                title="Add to playlist"
              >
                <Icon name="plus" size={16} />
              </button>
            </div>
          </div>

          {/* Center: Playback Controls & Progress Bar */}
          <div className="flex flex-col items-center shrink-0 md:flex-1 md:max-w-xl">
            <div className="flex items-center gap-2 sm:gap-5 mb-1">
              <button
                onClick={player.toggleShuffle}
                className={`hidden sm:grid place-items-center w-7 h-7 rounded-full transition ${
                  player.shuffle ? "text-accent2" : "text-white/45 hover:text-white"
                }`}
                title="Shuffle"
              >
                <Icon name="shuffle" size={15} />
              </button>

              <button
                onClick={player.prev}
                className="w-9 h-9 grid place-items-center text-white/70 hover:text-white transition active:scale-95 rounded-full hover:bg-white/[.06]"
                title="Previous"
              >
                <Icon name="prev" size={19} fill="currentColor" />
              </button>

              <button
                onClick={player.togglePlay}
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-full accent-bg text-white grid place-items-center hover:scale-105 active:scale-95 transition shadow-lg shadow-accent/30"
                title={player.buffering ? "Buffering…" : player.playing ? "Pause" : "Play"}
              >
                {player.buffering ? (
                  <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                ) : (
                  <Icon
                    name={player.playing ? "pause" : "play"}
                    size={19}
                    fill="currentColor"
                  />
                )}
              </button>

              <button
                onClick={player.next}
                className="w-9 h-9 grid place-items-center text-white/70 hover:text-white transition active:scale-95 rounded-full hover:bg-white/[.06]"
                title="Next"
              >
                <Icon name="nextt" size={19} fill="currentColor" />
              </button>

              <button
                onClick={() => setLyricsOpen((o) => !o)}
                className={`md:hidden w-8 h-8 grid place-items-center rounded-full transition ${
                  lyricsOpen ? "text-accent2 bg-white/10" : "text-white/55 hover:text-white"
                }`}
                title="Lyrics"
                aria-label="Lyrics"
              >
                <Icon name="lyrics" size={16} />
              </button>

              <button
                onClick={player.toggleRepeat}
                className={`relative hidden sm:grid place-items-center w-7 h-7 rounded-full transition ${
                  player.repeat !== "off" ? "text-accent2" : "text-white/45 hover:text-white"
                }`}
                title={`Repeat: ${player.repeat}`}
              >
                <Icon name="repeat" size={15} />
                {player.repeat === "one" && (
                  <span className="absolute -top-1 -right-1 text-[9px] font-black leading-none bg-accent text-white rounded-full px-1 py-0.5">
                    1
                  </span>
                )}
              </button>
            </div>

            {/* Seek Bar */}
            <div className="hidden sm:flex items-center gap-2.5 w-full text-xs text-white/45 font-medium tabular-nums">
              <span className="w-9 text-right">{formatTime(player.progress)}</span>
              <div className="relative flex-1 group py-1 flex items-center">
                <div
                  className={`h-1 w-full rounded-full overflow-hidden ${
                    isLight ? "bg-[#D0D5DD]" : "bg-white/10"
                  }`}
                >
                  <div
                    className="h-full accent-bg rounded-full"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <input
                  type="range"
                  min="0"
                  max={player.duration || 100}
                  step="0.5"
                  value={player.progress}
                  onChange={(e) => player.seek(Number(e.target.value))}
                  className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                />
              </div>
              <span className="w-9 text-left">{formatTime(player.duration)}</span>
            </div>
          </div>

          {/* Right: Download, Lyrics, Timer, Equalizer, Queue, Volume */}
          <div className="hidden md:flex items-center justify-end gap-2.5 w-80">
            <button
              onClick={() => (downloaded ? deleteOffline(song.id) : startDownload(song))}
              disabled={downloading}
              className={`relative transition p-1.5 rounded-lg hover:bg-white/[.06] ${
                downloading
                  ? "text-accent2 animate-pulse"
                  : downloaded
                  ? "text-emerald-400"
                  : "text-white/50 hover:text-white"
              }`}
              title={
                downloading
                  ? "Downloading…"
                  : downloaded
                  ? "Saved offline in app (tap to remove)"
                  : "Download track offline in app"
              }
            >
              {downloaded ? (
                <Icon name="check" size={17} strokeWidth={2.6} />
              ) : (
                <Icon name="download" size={17} />
              )}
            </button>

            <button
              onClick={() => setLyricsOpen((o) => !o)}
              className={`transition p-1.5 rounded-lg hover:bg-white/[.06] ${
                lyricsOpen ? "text-accent2 bg-white/[.08]" : "text-white/50 hover:text-white"
              }`}
              title="Lyrics"
              aria-label="Lyrics"
            >
              <Icon name="lyrics" size={17} />
            </button>

            <button
              onClick={() => setTimerOpen(true)}
              className={`relative transition p-1.5 rounded-lg hover:bg-white/[.06] ${
                timerRemaining !== null ? "text-accent2" : "text-white/50 hover:text-white"
              }`}
              title="Sleep timer"
            >
              <Icon name="timer" size={17} />
              {timerRemaining !== null && (
                <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full accent-bg animate-ping" />
              )}
            </button>

            <button
              onClick={() => setEqOpen(true)}
              className="text-white/50 hover:text-white transition p-1.5 rounded-lg hover:bg-white/[.06]"
              title="Equalizer"
            >
              <Icon name="trendup" size={17} />
            </button>

            <button
              onClick={() => setQueueOpen(true)}
              className="relative text-white/50 hover:text-white transition p-1.5 rounded-lg hover:bg-white/[.06]"
              title="Queue"
            >
              <Icon name="playlist" size={17} />
              {player.queue.length > 0 && (
                <span className="absolute -top-1 -right-1 text-[9px] font-bold bg-white/15 px-1 rounded-full">
                  {player.queue.length}
                </span>
              )}
            </button>

            {/* Volume slider */}
            <div className="flex items-center gap-2 group ml-1">
              <button
                onClick={() => player.setVolume(player.volume === 0 ? 1 : 0)}
                className="text-white/50 group-hover:text-white transition p-1"
                title={player.volume === 0 ? "Unmute" : "Mute"}
              >
                <Icon name={player.volume === 0 ? "mute" : "vol"} size={17} />
              </button>
              <div className="relative w-16 flex items-center">
                <div
                  className={`h-1 w-full rounded-full overflow-hidden ${
                    isLight ? "bg-[#D0D5DD]" : "bg-white/10"
                  }`}
                >
                  <div
                    className="h-full accent-bg rounded-full"
                    style={{ width: `${player.volume * 100}%` }}
                  />
                </div>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  value={player.volume}
                  onChange={(e) => player.setVolume(Number(e.target.value))}
                  className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                />
              </div>
            </div>
          </div>
        </div>
      </footer>

      {/* Expanded Mobile Player Modal */}
      {expanded && (
        <div className="theme-keep-dark fixed inset-0 z-[110] bg-gradient-to-b from-[#1b152b] via-[#0d0c14] to-[#08080c] flex flex-col p-4 sm:p-6 pt-safe pb-safe overflow-y-auto text-white md:hidden animate-slide-up">
          <div className="flex items-center justify-between mb-4">
            <button
              onClick={() => setExpanded(false)}
              className="w-9 h-9 rounded-full bg-white/10 grid place-items-center"
            >
              <Icon name="chevdown" size={20} />
            </button>
            <span className="text-xs font-semibold tracking-wider uppercase text-white/50">
              Now Playing
            </span>
            <button
              onClick={() => {
                setExpanded(false);
                setQueueOpen(true);
              }}
              className="w-9 h-9 rounded-full bg-white/10 grid place-items-center"
            >
              <Icon name="playlist" size={17} />
            </button>
          </div>

          {/* Large Artwork */}
          <div className="flex-1 grid place-items-center my-3 sm:my-4">
            <div className="relative w-full max-w-[min(320px,65vw)] aspect-square rounded-3xl overflow-hidden shadow-2xl shadow-black/80">
              <img
                src={getImage(song, "500x500")}
                alt=""
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          {/* Title and Favorite */}
          <div className="flex items-center justify-between mb-6">
            <div className="min-w-0 pr-3">
              <h2 className="font-display font-extrabold text-2xl truncate text-white">
                {song.name}
              </h2>
              <p className="text-white/60 text-sm truncate mt-1">
                {song.primaryArtists || song.album?.name}
              </p>
            </div>
            <button
              onClick={() => library.toggleFav(song)}
              className={`w-10 h-10 rounded-full grid place-items-center ${
                isFav ? "text-accent2 bg-accent/20" : "text-white/60 bg-white/10"
              }`}
            >
              <Icon name="heart" size={20} fill={isFav ? "currentColor" : "none"} />
            </button>
          </div>

          {/* Scrub bar */}
          <div className="space-y-1 mb-6">
            <div className="relative group py-2 flex items-center">
              <div className="h-1.5 w-full bg-white/15 rounded-full overflow-hidden">
                <div
                  className="h-full accent-bg rounded-full"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <input
                type="range"
                min="0"
                max={player.duration || 100}
                step="0.5"
                value={player.progress}
                onChange={(e) => player.seek(Number(e.target.value))}
                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
              />
            </div>
            <div className="flex justify-between text-xs text-white/50 font-medium tabular-nums">
              <span>{formatTime(player.progress)}</span>
              <span>{formatTime(player.duration)}</span>
            </div>
          </div>

          {/* Playback controls */}
          <div className="flex items-center justify-between px-4 mb-6">
            <button
              onClick={player.toggleShuffle}
              className={`p-2 transition ${player.shuffle ? "text-accent2" : "text-white/45"}`}
            >
              <Icon name="shuffle" size={18} />
            </button>

            <button onClick={player.prev} className="p-2 text-white">
              <Icon name="prev" size={26} fill="currentColor" />
            </button>

            <button
              onClick={player.togglePlay}
              className="w-16 h-16 rounded-full accent-bg text-white grid place-items-center shadow-xl shadow-accent/40 active:scale-95 transition"
              title={player.buffering ? "Buffering…" : player.playing ? "Pause" : "Play"}
            >
              {player.buffering ? (
                <span className="w-6 h-6 border-2 border-white/40 border-t-white rounded-full animate-spin" />
              ) : (
                <Icon
                  name={player.playing ? "pause" : "play"}
                  size={26}
                  fill="currentColor"
                />
              )}
            </button>

            <button onClick={player.next} className="p-2 text-white">
              <Icon name="nextt" size={26} fill="currentColor" />
            </button>

            <button
              onClick={player.toggleRepeat}
              className={`p-2 transition ${player.repeat !== "off" ? "text-accent2" : "text-white/45"}`}
            >
              <Icon name="repeat" size={18} />
            </button>
          </div>

          {/* Extra utilities row */}
          <div className="flex justify-around pt-3 border-t border-white/10 text-white/60">
            <button
              onClick={() => (downloaded ? deleteOffline(song.id) : startDownload(song))}
              disabled={downloading}
              className="flex flex-col items-center gap-1 text-xs"
            >
              {downloaded ? (
                <>
                  <Icon name="check" size={18} strokeWidth={2.8} className="text-emerald-400" />
                  <span className="text-emerald-400 font-semibold">Offline</span>
                </>
              ) : (
                <>
                  <Icon
                    name="download"
                    size={18}
                    className={downloading ? "text-accent2 animate-pulse" : ""}
                  />
                  <span>{downloading ? "Downloading" : "Download"}</span>
                </>
              )}
            </button>
            <button onClick={() => setLyricsOpen(true)} className="flex flex-col items-center gap-1 text-xs">
              <Icon name="lyrics" size={18} />
              <span>Lyrics</span>
            </button>
            <button onClick={() => setTimerOpen(true)} className="flex flex-col items-center gap-1 text-xs">
              <Icon name="timer" size={18} />
              <span>Timer</span>
            </button>
            <button onClick={() => setEqOpen(true)} className="flex flex-col items-center gap-1 text-xs">
              <Icon name="trendup" size={18} />
              <span>Equalizer</span>
            </button>
            <button onClick={() => setPlaylistModalOpen(true)} className="flex flex-col items-center gap-1 text-xs">
              <Icon name="plus" size={18} />
              <span>Playlist</span>
            </button>
          </div>
        </div>
      )}

      {/* Auxiliary Modals */}
      <LyricsModal song={song} isOpen={lyricsOpen} onClose={() => setLyricsOpen(false)} />
      <EqualizerModal isOpen={eqOpen} onClose={() => setEqOpen(false)} />
      <SleepTimerModal
        isOpen={timerOpen}
        onClose={() => setTimerOpen(false)}
        activeRemaining={timerRemaining}
        onSetTimer={handleSetTimer}
      />
      <QueueDrawer isOpen={queueOpen} onClose={() => setQueueOpen(false)} />
      <AddToPlaylistModal
        song={song}
        isOpen={playlistModalOpen}
        onClose={() => setPlaylistModalOpen(false)}
      />
    </>
  );
};

export default PlayerBar;
