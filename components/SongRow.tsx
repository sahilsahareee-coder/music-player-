"use client";

import React, { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Song, api, getImage, getAudioUrl, formatTime } from "@/lib/api";
import { extractArtistLinks, extractArray, normalizeArtist } from "@/lib/search";
import { usePlayer } from "@/context/PlayerContext";
import { useLibrary } from "@/context/LibraryContext";
import { useDownload } from "@/context/DownloadContext";
import { useNetworkStatus } from "@/lib/useNetworkStatus";
import Icon from "@/lib/icons";
import AddToPlaylistModal from "./AddToPlaylistModal";

interface SongRowProps {
  song: Song;
  index?: number;
  queue?: Song[];
  onRemove?: () => void;
}

export const SongRow: React.FC<SongRowProps> = ({ song, index, queue, onRemove }) => {
  const router = useRouter();
  const player = usePlayer();
  const library = useLibrary();
  const { startDownload, isDownloading, getDownload, isDownloaded, deleteOffline } = useDownload();
  const { isOffline } = useNetworkStatus();

  const [menuOpen, setMenuOpen] = useState(false);
  const [playlistModalOpen, setPlaylistModalOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const isCurrent = player.current?.id === song.id;
  const downloading = isDownloading(song.id);
  const downloaded = isDownloaded(song.id);
  const isFavorite = library.isFav(song.id);
  const isPlayable = downloaded || (!isOffline && (!!getAudioUrl(song) || !!song.id));
  const downloadItem = getDownload(song.id);
  const artistLinks = extractArtistLinks(song);

  const handleArtistClick = async (
    e: React.MouseEvent,
    artist: { id?: string; name: string }
  ) => {
    e.stopPropagation();
    if (artist.id) {
      router.push(`/artist/${artist.id}`);
      return;
    }
    try {
      const res = await api.searchArtists(artist.name, 1, 1);
      const first = extractArray(res).map(normalizeArtist).find(Boolean);
      if (first?.id) {
        router.push(`/artist/${first.id}`);
      } else {
        router.push(`/search?q=${encodeURIComponent(artist.name)}`);
      }
    } catch {
      router.push(`/search?q=${encodeURIComponent(artist.name)}`);
    }
  };

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [menuOpen]);

  const handleRowClick = () => {
    if (!isPlayable && !downloaded) return;
    if (queue && index !== undefined) {
      player.playList(queue, index);
    } else {
      player.playSong(song);
    }
  };

  const handleFavoriteClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    library.toggleFav(song);
  };

  const handleDownloadClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setMenuOpen(false);
    if (downloaded) {
      deleteOffline(song.id);
    } else {
      startDownload(song);
    }
  };

  return (
    <>
      <div
        onClick={handleRowClick}
        className={`group grid grid-cols-[26px_44px_1fr_auto_auto] sm:grid-cols-[28px_44px_1fr_1fr_28px_46px_28px_28px] items-center gap-2.5 sm:gap-3 px-2 sm:px-2.5 py-2 rounded-xl cursor-pointer transition select-none ${
          isCurrent ? "bg-accent/15" : "hover:bg-white/[.06] active:bg-white/[.06]"
        } ${isPlayable || downloaded ? "" : "opacity-40 pointer-events-none"}`}
      >
        {/* Track Number / Play state */}
        <div className="text-center text-white/45 text-sm flex items-center justify-center">
          {isCurrent && player.playing ? (
            <span className="inline-flex gap-[2px] h-3.5 items-end justify-center">
              <i className="eqbar animate-eq" />
              <i className="eqbar animate-eq [animation-delay:.25s]" />
              <i className="eqbar animate-eq [animation-delay:.5s]" />
            </span>
          ) : (
            <>
              <span className="group-hover:hidden">
                {index !== undefined ? index + 1 : "♪"}
              </span>
              <span className="hidden group-hover:inline text-white">▶</span>
            </>
          )}
        </div>

        {/* Thumbnail */}
        <div className="relative w-11 h-11 shrink-0">
          <img
            src={getImage(song, "150x150")}
            alt=""
            loading="lazy"
            className="w-full h-full rounded-md object-cover bg-white/5"
          />
          {downloading && (
            <span
              className="absolute inset-0 bg-black/60 rounded-md grid place-items-center text-accent2 animate-spin"
              title="Downloading"
            >
              <span className="w-5 h-5 rounded-full border-2 border-accent2 border-t-transparent" />
            </span>
          )}
        </div>

        {/* Title & Artist */}
        <div className="min-w-0 pr-1">
          <div
            className={`font-semibold text-sm truncate ${
              isCurrent ? "text-accent2" : "text-white"
            }`}
          >
            {song.name}
          </div>
          <div className="text-xs text-white/50 truncate flex items-center gap-1.5">
            <span className="truncate">
              {artistLinks.length > 0 ? (
                artistLinks.map((a, idx) => (
                  <React.Fragment key={`${a.id || a.name}-${idx}`}>
                    {idx > 0 && ", "}
                    <button
                      type="button"
                      onClick={(e) => handleArtistClick(e, a)}
                      className="hover:text-white hover:underline transition text-left"
                    >
                      {a.name}
                    </button>
                  </React.Fragment>
                ))
              ) : (
                song.album?.name || "Single"
              )}
            </span>
            {downloaded && (
              <span className="shrink-0 text-[10px] text-emerald-400 font-bold bg-emerald-500/15 px-1 rounded flex items-center gap-0.5">
                <Icon name="check" size={10} strokeWidth={3} /> Offline
              </span>
            )}
          </div>
        </div>

        {/* Album (hidden on mobile) */}
        <div className="hidden sm:block text-sm text-white/45 truncate">
          {song.album?.name || "Single"}
        </div>

        {/* Favorite Heart */}
        <button
          type="button"
          onClick={handleFavoriteClick}
          className={`hidden sm:grid place-items-center transition ${
            isFavorite
              ? "text-accent2"
              : "text-white/45 opacity-0 group-hover:opacity-100 hover:text-white"
          }`}
          title={isFavorite ? "Remove from Favorites" : "Add to Favorites"}
        >
          <Icon name="heart" size={16} fill={isFavorite ? "currentColor" : "none"} />
        </button>

        {/* Duration / Download progress */}
        <div className="hidden sm:block text-sm text-white/40 tabular-nums">
          {downloading && downloadItem ? (
            <span className="text-accent2 text-xs font-bold">{downloadItem.progress}%</span>
          ) : (
            formatTime(song.duration)
          )}
        </div>

        {/* Direct Download Button (Mobile & Desktop) */}
        <button
          type="button"
          onClick={handleDownloadClick}
          disabled={downloading}
          className={`w-7 h-7 grid place-items-center rounded-full transition active:scale-90 ${
            downloaded
              ? "text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20"
              : downloading
              ? "text-accent2 animate-pulse"
              : "text-white/40 hover:text-white hover:bg-white/10"
          }`}
          title={downloaded ? "Saved offline (tap to remove)" : "Save song offline in app"}
        >
          {downloaded ? (
            <Icon name="check" size={15} strokeWidth={2.5} />
          ) : downloading ? (
            <span className="text-[10px] font-bold">{downloadItem?.progress || 0}%</span>
          ) : (
            <Icon name="download" size={15} />
          )}
        </button>

        {/* More Options / Context Menu */}
        <div className="relative" ref={menuRef} onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => setMenuOpen(!menuOpen)}
            className="w-7 h-7 grid place-items-center text-white/45 hover:text-white rounded-full hover:bg-white/10 transition"
          >
            <Icon name="more" size={16} />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-8 z-30 w-44 rounded-xl bg-[#181824] border border-white/10 shadow-2xl py-1 text-xs animate-scale-in">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  player.addToQueue(song);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-white/80 hover:text-white hover:bg-white/[.08] transition"
              >
                <Icon name="playlist" size={14} /> Add to queue
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setPlaylistModalOpen(true);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-white/80 hover:text-white hover:bg-white/[.08] transition"
              >
                <Icon name="plus" size={14} /> Add to playlist
              </button>
              <button
                type="button"
                onClick={(e) => {
                  setMenuOpen(false);
                  handleFavoriteClick(e);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-white/80 hover:text-white hover:bg-white/[.08] transition"
              >
                <Icon name="heart" size={14} fill={isFavorite ? "currentColor" : "none"} />
                {isFavorite ? "Favorited" : "Favorite"}
              </button>
              <button
                type="button"
                onClick={handleDownloadClick}
                disabled={downloading}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-white/80 hover:text-white hover:bg-white/[.08] transition disabled:opacity-50"
              >
                {downloaded ? (
                  <>
                    <Icon name="trash" size={14} className="text-rose-400" /> Remove offline copy
                  </>
                ) : (
                  <>
                    <Icon name="download" size={14} />{" "}
                    {downloading ? "Downloading…" : "Download offline"}
                  </>
                )}
              </button>
              {onRemove && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onRemove();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-red-400 hover:bg-red-500/10 transition"
                >
                  <Icon name="trash" size={14} /> Remove
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <AddToPlaylistModal
        song={song}
        isOpen={playlistModalOpen}
        onClose={() => setPlaylistModalOpen(false)}
      />
    </>
  );
};

export default SongRow;
