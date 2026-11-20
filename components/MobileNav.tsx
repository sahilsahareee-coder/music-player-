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
    { href: "/playlists", label: "Playlists", icon: "playlist" },
    { href: "/favorites", label: "Liked", icon: "heart" },
    { href: "/settings", label: "Settings", icon: "settings" },
  ];

  return (
    <nav className="md:hidden fixed bottom-0 inset-x-0 z-20 h-14 bg-[#08080c]/95 backdrop-blur-xl border-t border-white/[.08] flex items-center justify-around px-2 text-white/60">
      {links.map((link) => {
        const active = link.href === "/" ? pathname === "/" : pathname.startsWith(link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            className={`flex flex-col items-center gap-1 py-1 px-3 transition ${
              active ? "text-accent2" : "hover:text-white"
            }`}
          >
            <Icon name={link.icon} size={20} />
            <span className="text-[10px] font-semibold">{link.label}</span>
          </Link>
        );
      })}
    </nav>
  );
};

export default MobileNav;
