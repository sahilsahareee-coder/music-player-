"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useLibrary } from "@/context/LibraryContext";
import { useDialog } from "@/context/DialogContext";
import { SITE_CONFIG } from "@/lib/config";
import Logo from "./Logo";
import Icon from "@/lib/icons";

export const Sidebar: React.FC = () => {
  const pathname = usePathname();
  const router = useRouter();
  const { playlists, createPlaylist } = useLibrary();
  const dialog = useDialog();

  const handleCreatePlaylist = async () => {
    const name = await dialog.prompt("New playlist", {
      placeholder: "Playlist name",
      okLabel: "Create",
    });
    if (name) {
      const newId = createPlaylist(name);
      router.push(`/playlists/${newId}`);
    }
  };

  const navLinks = [
    { href: "/", label: "Home", icon: "home" },
    { href: "/search", label: "Search", icon: "search" },
    { href: "/youtube", label: "YouTube", icon: "youtube" },
  ];

  const libraryLinks = [
    { href: "/playlists", label: "Playlists", icon: "playlist" },
    { href: "/albums", label: "Albums", icon: "album" },
    { href: "/artists", label: "Artists", icon: "artist" },
    { href: "/favorites", label: "Liked Songs", icon: "heart" },
    { href: "/downloads", label: "Downloads", icon: "download" },
  ];

  const isActive = (path: string) => {
    if (path === "/") return pathname === "/";
    return pathname.startsWith(path);
  };

  return (
    <aside className="hidden md:flex flex-col w-64 h-full bg-[#0c0c12] border-r border-white/[.06] p-4 select-none shrink-0">
      {/* Brand Header */}
      <Link href="/" className="flex items-center gap-3 px-3 py-3 mb-4 group">
        <Logo size={36} glow={true} />
        <div>
          <div className="font-display font-extrabold text-lg tracking-wide text-white group-hover:text-accent2 transition">
            {SITE_CONFIG.name}
          </div>
          <div className="text-[11px] text-white/40 tracking-tight">{SITE_CONFIG.tagline}</div>
        </div>
      </Link>

      {/* Main Nav */}
      <div className="space-y-1 mb-6">
        {navLinks.map((link) => {
          const active = isActive(link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              className={`flex items-center gap-3.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition ${
                active
                  ? "bg-white/[.08] text-white shadow-sm"
                  : "text-white/55 hover:text-white hover:bg-white/[.04]"
              }`}
            >
              <Icon
                name={link.icon}
                size={19}
                className={active ? "text-accent2" : ""}
              />
              <span>{link.label}</span>
            </Link>
          );
        })}
      </div>

      {/* Library Section */}
      <div className="mb-2">
        <div className="px-3.5 text-xs font-bold uppercase tracking-wider text-white/40 mb-2">
          Your Library
        </div>
        <div className="space-y-1">
          {libraryLinks.map((link) => {
            const active = isActive(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`flex items-center gap-3.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition ${
                  active
                    ? "bg-white/[.08] text-white"
                    : "text-white/55 hover:text-white hover:bg-white/[.04]"
                }`}
              >
                <Icon
                  name={link.icon}
                  size={19}
                  className={active ? "text-accent2" : ""}
                />
                <span>{link.label}</span>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Custom Playlists list */}
      <div className="flex-1 overflow-y-auto mt-4 pt-3 border-t border-white/[.06]">
        <div className="flex items-center justify-between px-3.5 mb-2">
          <span className="text-xs font-bold uppercase tracking-wider text-white/40">
            Playlists
          </span>
          <button
            onClick={handleCreatePlaylist}
            className="w-5 h-5 grid place-items-center rounded-full text-white/45 hover:text-white hover:bg-white/10 transition"
            title="Create playlist"
          >
            <Icon name="plus" size={14} />
          </button>
        </div>

        <div className="space-y-0.5">
          {playlists.map((pl) => {
            const active = pathname === `/playlists/${pl.id}`;
            return (
              <Link
                key={pl.id}
                href={`/playlists/${pl.id}`}
                className={`block px-3.5 py-1.5 rounded-lg text-xs truncate transition ${
                  active
                    ? "text-accent2 font-semibold bg-white/[.06]"
                    : "text-white/55 hover:text-white hover:bg-white/[.03]"
                }`}
                title={pl.name}
              >
                {pl.name}
              </Link>
            );
          })}
        </div>
      </div>

      {/* Bottom Settings Link */}
      <div className="pt-3 border-t border-white/[.06]">
        <Link
          href="/settings"
          className={`flex items-center gap-3.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition ${
            isActive("/settings")
              ? "bg-white/[.08] text-white"
              : "text-white/55 hover:text-white hover:bg-white/[.04]"
          }`}
        >
          <Icon name="settings" size={19} />
          <span>Settings</span>
        </Link>
      </div>
    </aside>
  );
};

export default Sidebar;
