"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Icon from "@/lib/icons";

export const MobileNav: React.FC = () => {
  const pathname = usePathname();

  const links = [
    { href: "/", label: "Home", icon: "home" },
    { href: "/search", label: "Search", icon: "search" },
    { href: "/youtube", label: "YouTube", icon: "youtube" },
    { href: "/downloads", label: "Offline", icon: "download" },
    { href: "/favorites", label: "Liked", icon: "heart" },
    { href: "/playlists", label: "Playlists", icon: "playlist" },
  ];

  return (
    <nav className="md:hidden fixed bottom-0 inset-x-0 z-20 min-h-[56px] pb-safe bg-[#08080c]/95 backdrop-blur-xl border-t border-white/[.08] flex items-center justify-around px-1 text-white/60">
      {links.map((link) => {
        const active = link.href === "/" ? pathname === "/" : pathname.startsWith(link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            className={`flex-1 flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 transition min-w-0 ${
              active ? "text-accent2" : "hover:text-white"
            }`}
          >
            <Icon name={link.icon} size={20} />
            <span className="text-[10px] font-semibold truncate max-w-full">{link.label}</span>
          </Link>
        );
      })}
    </nav>
  );
};

export default MobileNav;
