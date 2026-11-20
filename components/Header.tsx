"use client";

import React, { useState, useRef, useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useRoom } from "@/context/RoomContext";
import { useLibrary } from "@/context/LibraryContext";
import Icon from "@/lib/icons";
import ListenTogetherModal from "./ListenTogetherModal";

export const Header: React.FC = () => {
  const router = useRouter();
  const pathname = usePathname();
  const room = useRoom();
  const { profile, avatar } = useLibrary();

  const [query, setQuery] = useState("");
  const [listenModalOpen, setListenModalOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Keyboard shortcut '/' to focus search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "/" && document.activeElement !== searchInputRef.current) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim()) {
      router.push(`/search?q=${encodeURIComponent(query.trim())}`);
    }
  };

  return (
    <>
      <header className="h-16 px-4 sm:px-7 flex items-center justify-between gap-4 border-b border-white/[.05] bg-[#08080c]/80 backdrop-blur-md sticky top-0 z-10 shrink-0">
        {/* Navigation arrows */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => router.back()}
            className="w-9 h-9 rounded-full bg-white/[.06] hover:bg-white/[.12] text-white/60 hover:text-white grid place-items-center transition"
            title="Go back"
          >
            <Icon name="back" size={16} />
          </button>
          <button
            onClick={() => router.forward()}
            className="w-9 h-9 rounded-full bg-white/[.06] hover:bg-white/[.12] text-white/60 hover:text-white grid place-items-center transition"
            title="Go forward"
          >
            <Icon name="fwd" size={16} />
          </button>
        </div>

        {/* Search Bar */}
        <form onSubmit={handleSearchSubmit} className="flex-1 max-w-md relative">
          <Icon
            name="search"
            size={16}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40 pointer-events-none"
          />
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search songs, albums, artists… (/ to focus)"
            className="w-full bg-white/[.06] hover:bg-white/[.09] focus:bg-white/[.1] border border-white/10 rounded-full pl-10 pr-4 py-2 text-sm text-white placeholder-white/35 outline-none focus:border-accent transition"
          />
        </form>

        {/* Right tools: Listen Together & Profile */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => setListenModalOpen(true)}
            title="Listen Together"
            className={`relative w-9 h-9 rounded-full grid place-items-center transition ${
              room.inRoom
                ? "bg-accent text-white shadow-lg shadow-accent/40"
                : "bg-white/[.06] text-white/60 hover:text-white hover:bg-white/[.12]"
            }`}
          >
            <Icon name="wifi" size={17} />
            {room.inRoom && (
              <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#08080c] animate-pulse" />
            )}
          </button>

          <button
            onClick={() => router.push("/settings")}
            title="Profile & settings"
            className="flex items-center gap-2 bg-white/[.06] hover:bg-white/[.12] rounded-full p-1 pr-3 transition"
          >
            <img src={avatar} alt="" className="w-7 h-7 rounded-full object-cover bg-white/5" />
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
