import React from "react";
import Link from "next/link";
import Icon from "@/lib/icons";

export default function NotFound() {
  return (
    <div className="min-h-[60vh] grid place-items-center animate-fade-in">
      <div className="max-w-sm w-full text-center flex flex-col items-center gap-5 px-6">
        <div className="relative animate-float-soft">
          <span
            className="absolute inset-0 rounded-[26px] bg-accent/30 blur-2xl animate-pulse-glow"
            aria-hidden="true"
          />
          <img
            src="/logo.png"
            alt="Chill Music"
            className="relative w-20 h-20 rounded-[22px] shadow-2xl shadow-accent/30 object-contain"
          />
        </div>
        <div>
          <h1 className="font-display font-extrabold text-4xl text-white">404</h1>
          <p className="text-white/55 mt-2">
            This track skipped. The page you’re looking for isn’t here.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <Link
            href="/"
            className="accent-bg text-white font-semibold px-5 py-2.5 rounded-full flex items-center gap-2 hover:scale-105 transition shadow-lg shadow-accent/30"
          >
            <Icon name="home" size={16} /> Go home
          </Link>
          <Link
            href="/search"
            className="bg-white/[.07] hover:bg-white/[.14] font-semibold px-5 py-2.5 rounded-full flex items-center gap-2 transition border border-white/10"
          >
            <Icon name="search" size={16} /> Search music
          </Link>
        </div>
      </div>
    </div>
  );
}
