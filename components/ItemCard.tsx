"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { getImage } from "@/lib/api";
import Icon from "@/lib/icons";
import AddToPlaylistModal from "./AddToPlaylistModal";
import { usePlayer } from "@/context/PlayerContext";

interface ItemCardProps {
  item: any;
  showPlay?: boolean;
}

export const ItemCard: React.FC<ItemCardProps> = ({ item, showPlay = true }) => {
  const router = useRouter();
  const player = usePlayer();
  const [playlistModalOpen, setPlaylistModalOpen] = useState(false);

  const isAlbum = item.type === "album";
  const link = isAlbum ? `/album/${item.id}` : `/playlist/${item.id}`;

  const title = item.name || item.title || "";
  const subtitle =
    item.primaryArtists ||
    item.subtitle ||
    (item.songCount ? `${item.songCount} songs` : isAlbum ? "Album" : "Playlist");

  const handlePlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (item.songs && item.songs.length > 0) {
      player.playList(item.songs, 0);
    } else {
      router.push(link);
    }
  };

  const handleAddToPlaylist = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (item.songs && item.songs.length > 0) {
      setPlaylistModalOpen(true);
    }
  };

  return (
    <>
      <div
        onClick={() => router.push(link)}
        className="group relative cursor-pointer bg-white/[.03] hover:bg-white/[.07] p-3.5 rounded-2xl transition flex flex-col"
      >
        <div className="relative mb-3 aspect-square rounded-xl overflow-hidden bg-white/5 shadow-lg shadow-black/30">
          <img
            src={getImage(item, "500x500")}
            alt={title}
            loading="lazy"
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
          />

          {/* Quick Play Button */}
          {showPlay && (
            <button
              onClick={handlePlay}
              title="Play"
              className="absolute right-2.5 bottom-2.5 w-11 h-11 rounded-full accent-bg text-white grid place-items-center shadow-xl transition opacity-100 translate-y-0 sm:opacity-0 sm:translate-y-2 sm:group-hover:opacity-100 sm:group-hover:translate-y-0 hover:scale-105"
            >
              <Icon name="play" size={18} fill="currentColor" />
            </button>
          )}

          {/* Add to Playlist button if item has songs */}
          {item.songs && item.songs.length > 0 && (
            <button
              onClick={handleAddToPlaylist}
              title="Add to playlist"
              className="theme-keep-dark absolute left-2.5 bottom-2.5 w-9 h-9 rounded-full bg-black/60 text-white grid place-items-center shadow-lg backdrop-blur-sm transition opacity-0 group-hover:opacity-100 hover:bg-black/85"
            >
              <Icon name="plus" size={15} />
            </button>
          )}
        </div>

        <div className="font-semibold text-sm truncate text-white" title={title}>
          {title}
        </div>
        <div className="text-xs text-white/50 truncate mt-0.5" title={subtitle}>
          {subtitle}
        </div>
      </div>

      {item.songs && (
        <AddToPlaylistModal
          song={item.songs}
          isOpen={playlistModalOpen}
          onClose={() => setPlaylistModalOpen(false)}
        />
      )}
    </>
  );
};

export default ItemCard;
