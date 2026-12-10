"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useRoom } from "@/context/RoomContext";
import { useLibrary } from "@/context/LibraryContext";
import { usePwa } from "@/context/PwaContext";
import Icon from "@/lib/icons";
import SearchBar from "./SearchBar";
import ListenTogetherModal from "./ListenTogetherModal";

export const Header: React.FC = () => {
  const router = useRouter();
  const room = useRoom();
  const pwa = usePwa();
  const { profile, avatar, resolvedTheme, setSettings } = useLibrary();

  const [listenModalOpen, setListenModalOpen] = useState(false);

  const toggleTheme = () => {
    setSettings({ theme: resolvedTheme === "dark" ? "light" : "dark" });
  };

  return (
    <>
      <header className="pt-safe px-2.5 sm:px-6 min-h-[64px] sm:min-h-[68px] flex items-center justify-between gap-2 sm:gap-4 border-b border-white/[.06] bg-[#08080c]/85 backdrop-blur-xl sticky top-0 z-40 shrink-0">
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

        {/* Search Bar - Prominently sized and centered with maximum visibility */}
        <div className="flex-1 max-w-2xl sm:max-w-3xl min-w-0 sm:mx-6">
          <SearchBar isHeader={true} placeholder="Search songs, artists, or albums..." />
        </div>

        {/* Right tools: Install App, Theme, Listen Together & Profile */}
        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          {/* Website-Only Install App Button */}
          {pwa.ready && !pwa.isInstalled && (
            <button
              type="button"
              onClick={pwa.triggerInstall}
              title="Install Chill Music App"
              aria-label="Install Chill Music App"
              className="flex items-center gap-1.5 h-10 sm:min-h-[44px] px-2.5 sm:px-3.5 rounded-full accent-bg text-white text-xs font-bold shadow-md shadow-accent/25 hover:scale-105 active:scale-95 transition"
            >
              <Icon name="download" size={16} strokeWidth={2.4} />
              <span className="hidden lg:inline">Install App</span>
            </button>
          )}

          {/* Light / Dark Theme Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            title={resolvedTheme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
            aria-label={resolvedTheme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
            className="w-10 h-10 sm:min-w-[44px] sm:min-h-[44px] rounded-full bg-white/[.06] text-white/70 hover:text-white hover:bg-white/[.12] grid place-items-center transition active:scale-95"
          >
            <Icon name={resolvedTheme === "dark" ? "sun" : "moon"} size={18} strokeWidth={2.2} />
          </button>

          {/* Listen Together Button */}
          <button
            onClick={() => setListenModalOpen(true)}
            title="Listen Together"
            aria-label="Listen Together"
            className={`relative w-10 h-10 sm:min-w-[44px] sm:min-h-[44px] rounded-full grid place-items-center transition active:scale-95 ${
              room.inRoom
                ? "bg-accent text-white shadow-lg shadow-accent/40"
                : "bg-white/[.06] text-white/70 hover:text-white hover:bg-white/[.12]"
            }`}
          >
            <Icon name="wifi" size={19} strokeWidth={2.2} />
            {room.inRoom && (
              <span className="absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#08080c] animate-pulse" />
            )}
          </button>

          {/* Profile Button */}
          <button
            onClick={() => router.push("/settings")}
            title="Profile & settings"
            aria-label="Profile and settings"
            className="flex items-center gap-2 bg-white/[.06] hover:bg-white/[.12] active:scale-95 rounded-full p-1 sm:p-1.5 sm:pr-3 transition min-h-[40px] sm:min-h-[44px]"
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
    </>
  );
};

export default Header;
