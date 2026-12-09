"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Icon from "@/lib/icons";

interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  retryLabel?: string;
  showHome?: boolean;
  compact?: boolean;
}

const isNetworkMessage = (msg = "") =>
  /network|fetch|failed to fetch|load|timeout|offline|connection/i.test(msg);

export const ErrorState: React.FC<ErrorStateProps> = ({
  title,
  message = "",
  onRetry,
  retryLabel = "Try again",
  showHome = true,
  compact = false,
}) => {
  const [browserOffline, setBrowserOffline] = useState(false);

  useEffect(() => {
    setBrowserOffline(typeof navigator !== "undefined" && !navigator.onLine);
  }, []);

  const isNet = isNetworkMessage(message) || browserOffline;
  const displayMsg =
    message && !isNet
      ? message
      : isNet
      ? "We couldn’t reach the music server. Check your internet and try again."
      : "A small hiccup on our side. Please try again.";

  return (
    <div
      className={`w-full grid place-items-center ${
        compact ? "py-12" : "min-h-[55vh] py-16"
      } animate-fade-in`}
    >
      <div className="max-w-sm w-full text-center flex flex-col items-center gap-4 px-6">
        <div className="relative w-16 h-16 grid place-items-center">
          <span
            className="absolute inset-0 rounded-full bg-accent/20 blur-xl"
            aria-hidden="true"
          />
          <span className="relative w-16 h-16 rounded-full bg-white/[.06] border border-white/10 grid place-items-center text-accent2">
            <Icon name={isNet ? "wifi" : "flame"} size={28} />
          </span>
        </div>
        <div>
          <h2 className="font-display font-bold text-xl">
            {title || (isNet ? "You’re offline" : "Something went wrong")}
          </h2>
          <p className="text-white/50 text-sm mt-1.5 leading-relaxed">{displayMsg}</p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5 mt-1">
          {onRetry && (
            <button
              onClick={onRetry}
              className="accent-bg text-white font-semibold px-5 py-2.5 rounded-full flex items-center gap-2 hover:scale-105 transition shadow-lg shadow-accent/30"
            >
              <Icon name="repeat" size={16} /> {retryLabel}
            </button>
          )}
          {showHome && (
            <Link
              href="/"
              className="bg-white/[.07] hover:bg-white/[.14] font-semibold px-5 py-2.5 rounded-full flex items-center gap-2 transition border border-white/10"
            >
              <Icon name="home" size={16} /> Go home
            </Link>
          )}
        </div>
      </div>
    </div>
  );
};

export default ErrorState;
