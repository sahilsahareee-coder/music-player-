"use client";

import React, { useEffect, useState } from "react";
import Icon from "@/lib/icons";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "chill:pwa_install_dismissed";

export const PwaManager: React.FC = () => {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Register Service Worker safely
    if ("serviceWorker" in navigator && process.env.NODE_ENV !== "test") {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .catch((err) => {
          console.warn("Service worker registration failed:", err);
        });
    }

    try {
      const wasDismissed = sessionStorage.getItem(DISMISS_KEY) === "1";
      setDismissed(wasDismissed);
    } catch {
      setDismissed(false);
    }

    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setInstallPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  if (!installPrompt || dismissed) return null;

  const handleInstall = async () => {
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setInstallPrompt(null);
      }
    } catch {
      setInstallPrompt(null);
    }
  };

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {}
  };

  return (
    <div className="fixed bottom-20 md:bottom-6 right-4 z-[90] max-w-xs bg-[#141422]/95 backdrop-blur-xl border border-accent/35 rounded-2xl p-3.5 shadow-2xl flex items-center gap-3 animate-slide-up">
      <img src="/icon.png" alt="Chill Music" className="w-10 h-10 rounded-xl shrink-0" />
      <div className="min-w-0 flex-1">
        <div className="text-xs font-bold text-white truncate">Install Chill Music</div>
        <div className="text-[11px] text-white/55 truncate">Listen offline anytime</div>
      </div>
      <button
        type="button"
        onClick={handleInstall}
        className="px-3 py-1.5 rounded-full accent-bg text-white text-xs font-bold shrink-0 hover:scale-105 active:scale-95 transition"
      >
        Install
      </button>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Dismiss install prompt"
        className="w-6 h-6 rounded-full text-white/50 hover:text-white grid place-items-center shrink-0"
      >
        <Icon name="close" size={13} />
      </button>
    </div>
  );
};

export default PwaManager;
