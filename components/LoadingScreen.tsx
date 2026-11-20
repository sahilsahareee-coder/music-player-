import React from "react";
import { SITE_CONFIG } from "@/lib/config";
import Logo from "./Logo";

interface LoadingScreenProps {
  label?: string;
  fullscreen?: boolean;
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  label = "Tuning your music…",
  fullscreen = true,
}) => {
  return (
    <div
      className={`${
        fullscreen ? "fixed inset-0 z-[200] bg-ink" : "min-h-[60vh] w-full"
      } grid place-items-center animate-fade-in`}
    >
      <div className="flex flex-col items-center gap-6 px-6 text-center">
        <div className="relative animate-float-soft">
          <span
            className="absolute inset-0 rounded-[28px] bg-accent/40 blur-2xl animate-pulse-glow"
            aria-hidden="true"
          />
          <img
            src="/logo.png"
            alt={SITE_CONFIG.name}
            className="relative w-24 h-24 rounded-[26px] shadow-2xl shadow-accent/30 object-contain"
          />
        </div>
        <div>
          <div className="font-display font-extrabold text-2xl tracking-wide">
            {SITE_CONFIG.name}
          </div>
          <div className="text-white/40 text-sm mt-0.5">{SITE_CONFIG.tagline}</div>
        </div>
        <div className="flex items-end gap-1 h-5" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((i) => (
            <span
              key={i}
              className="w-1 rounded-full bg-gradient-to-t from-accent to-accent2 animate-eq"
              style={{ animationDelay: `${0.13 * i}s` }}
            />
          ))}
        </div>
        <div className="text-white/35 text-xs">{label}</div>
      </div>
    </div>
  );
};

export default LoadingScreen;
