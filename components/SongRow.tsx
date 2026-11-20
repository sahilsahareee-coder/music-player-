"use client";

import React, { useState, useRef, useEffect } from "react";
import { Song, getImage, getAudioUrl, formatTime } from "@/lib/api";
import { usePlayer } from "@/context/PlayerContext";
import { useLibrary } from "@/context/LibraryContext";
import { useDialog } from "@/context/DialogContext";
import Icon from "@/lib/icons";
import AddToPlaylistModal from "./AddToPlaylistModal";

interface SongRowProps {
  song: Song;
  index?: number;
  queue?: Song[];
  onRemove?: () => void;
}

export const SongRow: React.FC<SongRowProps> = ({ song, index, queue, onRemove }) => {
  const player = usePlayer();
  const library = useLibrary();
  const dialog = useDialog();

  const [menuOpen, setMenuOpen] = useState(false);
  const [playlistModalOpen, setPlaylistModalOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const isCurrent = player.current?.id === song.id;
  const isPlayable = !!getAudioUrl(song);
  const isFavorite = library.isFav(song.id);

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
    if (!isPlayable) return;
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

  return (
    <>
      <div
        onClick={handleRowClick}
        className={`group grid grid-cols-[26px_44px_1fr_auto] sm:grid-cols-[28px_44px_1fr_1fr_28px_46px_28px] items-center gap-3 px-2.5 py-2 rounded-xl cursor-pointer transition select-none ${
          isCurrent ? "bg-accent/15" : "hover:bg-white/[.06] active:bg-white/[.06]"
        } ${isPlayable ? "" : "opacity-40 pointer-events-none"}`}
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
        <img
          src={getImage(song, "150x150")}
          alt=""
          loading="lazy"
          className="w-11 h-11 rounded-md object-cover bg-white/5 shrink-0"
        />

        {/* Title & Artist */}
        <div className="min-w-0 pr-1">
          <div
            className={`font-semibold text-sm truncate ${
              isCurrent ? "text-accent2" : "text-white"
            }`}
          >
            {song.name}
          </div>
          <div className="text-xs text-white/50 truncate">
            {song.primaryArtists || song.album?.name || "Single"}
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

        {/* Duration */}
        <div className="hidden sm:block text-sm text-white/40 tabular-nums">
          {formatTime(song.duration)}
        </div>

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
