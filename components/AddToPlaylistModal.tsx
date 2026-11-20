"use client";

import React, { useState } from "react";
import { createPortal } from "react-dom";
import { Song } from "@/lib/api";
import { useLibrary } from "@/context/LibraryContext";
import { useDialog } from "@/context/DialogContext";
import Icon from "@/lib/icons";

interface AddToPlaylistModalProps {
  song: Song | Song[];
  isOpen: boolean;
  onClose: () => void;
}

export const AddToPlaylistModal: React.FC<AddToPlaylistModalProps> = ({
  song,
  isOpen,
  onClose,
}) => {
  const { playlists, addToPlaylist, createPlaylist } = useLibrary();
  const dialog = useDialog();
  const [justAdded, setJustAdded] = useState(false);

  if (!isOpen || typeof document === "undefined") return null;

  const songsToAdd = Array.isArray(song) ? song : [song];

  const handleSelect = (playlistId: string) => {
    songsToAdd.forEach((s) => addToPlaylist(playlistId, s));
    setJustAdded(true);
    setTimeout(() => {
      setJustAdded(false);
      onClose();
    }, 500);
  };

  const handleCreateNew = async () => {
    onClose();
    const name = await dialog.prompt("New playlist", {
      placeholder: "Playlist name",
      okLabel: "Create",
    });
    if (name) {
      const newId = createPlaylist(name);
      songsToAdd.forEach((s) => addToPlaylist(newId, s));
    }
  };

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:w-[22rem] sm:max-w-[92vw] bg-[#15151f] border border-white/10 rounded-t-2xl sm:rounded-2xl shadow-2xl animate-slide-up overflow-hidden mb-0"
      >
        <div className="flex items-center justify-between px-4 pt-4 pb-2 border-b border-white/5">
          <h3 className="font-display font-bold text-lg">Add to playlist</h3>
          <button
            onClick={onClose}
            className="w-8 h-8 grid place-items-center rounded-full bg-white/[.06] text-white/60 hover:text-white"
          >
            <Icon name="close" size={16} />
          </button>
        </div>

        <div className="max-h-[50vh] overflow-y-auto p-2 space-y-1">
          <button
            onClick={handleCreateNew}
            className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-white/[.06] text-left transition font-semibold text-accent2"
          >
            <span className="w-9 h-9 rounded-lg bg-accent/20 grid place-items-center shrink-0">
              <Icon name="plus" size={18} />
            </span>
            <span>New playlist</span>
          </button>

          {playlists.map((pl) => (
            <button
              key={pl.id}
              onClick={() => handleSelect(pl.id)}
              className="w-full flex items-center justify-between p-3 rounded-xl hover:bg-white/[.06] text-left transition"
            >
              <div className="min-w-0 pr-2">
                <div className="font-semibold text-sm truncate">{pl.name}</div>
                <div className="text-xs text-white/45">
                  {pl.songs.length === 1 ? "1 song" : `${pl.songs.length} songs`}
                </div>
              </div>
              <span className="text-white/40 hover:text-white">
                <Icon name="plus" size={16} />
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default AddToPlaylistModal;
