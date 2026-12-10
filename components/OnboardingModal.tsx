"use client";

import React, { useState } from "react";
import { createPortal } from "react-dom";
import { useLibrary, getAvatarUrl } from "@/context/LibraryContext";
import { SITE_CONFIG } from "@/lib/config";
import Icon from "@/lib/icons";

export const OnboardingModal: React.FC = () => {
  const lib = useLibrary();
  const [name, setName] = useState("");

  if (!lib.ready || lib.onboarded || typeof document === "undefined") return null;

  const currentSeed = lib.profile?.seed || "avatar";
  const avatarUrl = getAvatarUrl(currentSeed);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    lib.completeOnboarding(name.trim() || lib.profile.name);
  };

  return createPortal(
    <div className="fixed inset-0 z-[150] grid place-items-center p-5 bg-black/75 backdrop-blur-xl animate-fade-in">
      <div
        className={`relative w-full max-w-sm rounded-3xl bg-[#14141e] border border-white/10 p-6 sm:p-7 text-center animate-slide-up ${
          lib.resolvedTheme === "light"
            ? "ring-1 ring-[#EAECF0] shadow-xl"
            : "ring-1 ring-black/40 shadow-[0_25px_60px_rgba(0,0,0,.7)]"
        }`}
      >
        {/* Glowing Squircle Logo */}
        <div className="relative inline-block mb-3">
          <span className="absolute inset-0 rounded-[22px] bg-accent/40 blur-xl animate-pulse-glow" />
          <img
            src="/logo.png"
            alt={SITE_CONFIG.name}
            className="relative w-16 h-16 rounded-[20px] shadow-2xl shadow-accent/30 object-contain mx-auto"
          />
        </div>

        <h2 className="font-display font-extrabold text-2xl text-white">
          Welcome to {SITE_CONFIG.name}
        </h2>
        <p className="text-white/50 text-xs sm:text-sm mt-1">
          Pick your username and avatar to start streaming
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {/* Avatar with Shuffle */}
          <div className="relative w-20 h-20 mx-auto">
            <img
              src={avatarUrl}
              alt="Avatar"
              className="w-full h-full rounded-full ring-2 ring-accent/40 bg-white/5 object-cover"
            />
            <button
              type="button"
              onClick={lib.shuffleAvatar}
              className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full accent-bg text-white grid place-items-center shadow-lg hover:scale-110 transition"
              title="Shuffle avatar"
            >
              <Icon name="shuffle" size={13} />
            </button>
          </div>

          <div>
            <input
              type="text"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={lib.profile.name || "Your name"}
              maxLength={24}
              className="w-full bg-white/[.06] border border-white/10 rounded-xl px-4 py-2.5 text-sm text-center text-white placeholder-white/35 outline-none focus:border-accent"
            />
          </div>

          <button
            type="submit"
            className="w-full accent-bg text-white font-bold py-3 rounded-xl hover:scale-[1.02] transition shadow-lg shadow-accent/30 text-sm"
          >
            Start Listening
          </button>
        </form>
      </div>
    </div>,
    document.body
  );
};

export default OnboardingModal;
