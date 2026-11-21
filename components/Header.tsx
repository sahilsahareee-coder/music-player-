"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useRoom } from "@/context/RoomContext";
import { useLibrary } from "@/context/LibraryContext";
import { useDownload } from "@/context/DownloadContext";
import Icon from "@/lib/icons";
import SearchBar from "./SearchBar";
import ListenTogetherModal from "./ListenTogetherModal";
import DownloadManagerModal from "./DownloadManagerModal";

export const Header: React.FC = () => {
  const router = useRouter();
  const room = useRoom();
  const { profile, avatar } = useLibrary();
  const { activeCount, downloads, offlineSongs } = useDownload();

  const [listenModalOpen, setListenModalOpen] = useState(false);
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);

  return (
    <>
      <header className="pt-safe px-3 sm:px-6 min-h-[64px] flex items-center justify-between gap-2.5 sm:gap-4 border-b border-white/[.06] bg-[#08080c]/85 backdrop-blur-xl sticky top-0 z-30 shrink-0">
        {/* Navigation arrows (desktop & tablet) */}
        <div className="hidden sm:flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => router.back()}
            className="w-10 h-10 rounded-full bg-white/[.06] hover:bg-white/[.12] active:scale-95 text-white/70 hover:text-white grid place-items-center transition"
            title="Go back"
            aria-label="Go back"
          >
            <Icon name="back" size={18} strokeWidth={2.4} />
          </button>
          <button
            onClick={() => router.forward()}
            className="w-10 h-10 rounded-full bg-white/[.06] hover:bg-white/[.12] active:scale-95 text-white/70 hover:text-white grid place-items-center transition"
            title="Go forward"
            aria-label="Go forward"
          >
            <Icon name="fwd" size={18} strokeWidth={2.4} />
          </button>
        </div>

        {/* Search Bar (Mobile-first, full-width expandable with live autocomplete) */}
        <div className="flex-1 max-w-lg min-w-0 mx-auto">
          <SearchBar isHeader={true} />
        </div>

        {/* Right tools: Downloads, Listen Together & Profile */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* Downloads Button */}
          <button
            onClick={() => setDownloadModalOpen(true)}
            title="Downloads"
            aria-label="Downloads"
            className={`relative min-w-[44px] min-h-[44px] rounded-full grid place-items-center transition active:scale-95 ${
              activeCount > 0
                ? "bg-accent text-white shadow-lg shadow-accent/40"
                : "bg-white/[.06] text-white/70 hover:text-white hover:bg-white/[.12]"
            }`}
          >
            <Icon name="download" size={20} strokeWidth={2.2} />
            {activeCount > 0 ? (
              <span className="absolute -top-1 -right-1 text-[10px] font-black bg-emerald-500 text-white rounded-full w-5 h-5 grid place-items-center animate-pulse border border-[#08080c]">
                {activeCount}
              </span>
            ) : offlineSongs.length > 0 ? (
              <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-emerald-400" title={`${offlineSongs.length} offline songs saved`} />
            ) : null}
          </button>

          {/* Listen Together Button */}
          <button
            onClick={() => setListenModalOpen(true)}
            title="Listen Together"
            aria-label="Listen Together"
            className={`relative min-w-[44px] min-h-[44px] rounded-full grid place-items-center transition active:scale-95 ${
              room.inRoom
                ? "bg-accent text-white shadow-lg shadow-accent/40"
                : "bg-white/[.06] text-white/70 hover:text-white hover:bg-white/[.12]"
            }`}
          >
            <Icon name="wifi" size={20} strokeWidth={2.2} />
            {room.inRoom && (
              <span className="absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#08080c] animate-pulse" />
            )}
          </button>

          {/* Profile Button */}
          <button
            onClick={() => router.push("/settings")}
            title="Profile & settings"
            aria-label="Profile and settings"
            className="flex items-center gap-2 bg-white/[.06] hover:bg-white/[.12] active:scale-95 rounded-full p-1.5 sm:pr-3 transition min-h-[44px]"
          >
            <img src={avatar} alt="" className="w-8 h-8 rounded-full object-cover bg-white/5" />
            <span className="hidden sm:inline text-xs font-semibold text-white/80 max-w-[100px] truncate">
              {profile.name}
            </span>
          </button>
        </div>
      </header>

      <ListenTogetherModal
        isOpen={listenModalOpen}
        onClose={() => setListenModalOpen(false)}
      />

      <DownloadManagerModal
        isOpen={downloadModalOpen}
        onClose={() => setDownloadModalOpen(false)}
      />
    </>
  );
};

export default Header;
