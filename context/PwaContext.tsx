"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const SESSION_DISMISS_KEY = "chill:pwa_session_dismissed";

function checkIsInstalledOrNative(): boolean {
  if (typeof window === "undefined") return true;

  // 1. Native Capacitor Android/iOS WebView
  const cap = (window as any).Capacitor;
  if (cap && typeof cap.isNativePlatform === "function" && cap.isNativePlatform()) {
    return true;
  }

  // 2. Installed PWA display modes
  if (
    window.matchMedia?.("(display-mode: standalone)")?.matches ||
    window.matchMedia?.("(display-mode: window-controls-overlay)")?.matches ||
    window.matchMedia?.("(display-mode: minimal-ui)")?.matches
  ) {
    return true;
  }

  // 3. iOS Safari Home Screen standalone
  if ((window.navigator as any).standalone === true) {
    return true;
  }

  // 4. Android TWA / app referrer
  if (typeof document !== "undefined" && document.referrer.startsWith("android-app://")) {
    return true;
  }

  return false;
}

function checkIsIos(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent || "";
  const isIosDevice = /iPad|iPhone|iPod/.test(ua) && !(window as any).MSStream;
  const isIpadOs =
    navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  return isIosDevice || isIpadOs;
}

interface PwaContextValue {
  ready: boolean;
  isInstalled: boolean;
  canPromptNative: boolean;
  isIos: boolean;
  bannerVisible: boolean;
  instructionsOpen: boolean;
  triggerInstall: () => Promise<void>;
  dismissBanner: () => void;
  openInstructions: () => void;
  closeInstructions: () => void;
}

const PwaContext = createContext<PwaContextValue | null>(null);

export const usePwa = () => {
  const ctx = useContext(PwaContext);
  if (!ctx) throw new Error("usePwa must be used within PwaProvider");
  return ctx;
};

export const PwaProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [ready, setReady] = useState(false);
  const [isInstalled, setIsInstalled] = useState(true);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isIos, setIsIos] = useState(false);
  const [sessionDismissed, setSessionDismissed] = useState(false);
  const [instructionsOpen, setInstructionsOpen] = useState(false);

  const recheckEnvironment = useCallback(() => {
    const installed = checkIsInstalledOrNative();
    setIsInstalled(installed);
    if (installed) {
      setInstallPrompt(null);
      setInstructionsOpen(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Register Service Worker
    if ("serviceWorker" in navigator && process.env.NODE_ENV !== "test") {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .catch((err) => {
          console.warn("Service worker registration failed:", err);
        });
    }

    setIsIos(checkIsIos());
    recheckEnvironment();

    try {
      setSessionDismissed(sessionStorage.getItem(SESSION_DISMISS_KEY) === "1");
    } catch {
      setSessionDismissed(false);
    }
    setReady(true);

    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      if (!checkIsInstalledOrNative()) {
        setInstallPrompt(e as BeforeInstallPromptEvent);
      }
    };

    const onAppInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
      setInstructionsOpen(false);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        recheckEnvironment();
      }
    };

    const mq = window.matchMedia?.("(display-mode: standalone)");
    const onDisplayModeChange = () => recheckEnvironment();

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);
    document.addEventListener("visibilitychange", onVisibilityChange);
    mq?.addEventListener?.("change", onDisplayModeChange);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      mq?.removeEventListener?.("change", onDisplayModeChange);
    };
  }, [recheckEnvironment]);

  const dismissBanner = useCallback(() => {
    setSessionDismissed(true);
    try {
      sessionStorage.setItem(SESSION_DISMISS_KEY, "1");
    } catch {}
  }, []);

  const triggerInstall = useCallback(async () => {
    if (checkIsInstalledOrNative()) {
      setIsInstalled(true);
      return;
    }

    if (installPrompt) {
      try {
        await installPrompt.prompt();
        const choice = await installPrompt.userChoice;
        if (choice.outcome === "accepted") {
          setInstallPrompt(null);
          setIsInstalled(true);
        }
      } catch {
        setInstructionsOpen(true);
      }
      return;
    }

    // Fallback for iOS Safari or browsers without beforeinstallprompt
    setInstructionsOpen(true);
  }, [installPrompt]);

  const bannerVisible = ready && !isInstalled && !sessionDismissed;

  return (
    <PwaContext.Provider
      value={{
        ready,
        isInstalled,
        canPromptNative: Boolean(installPrompt),
        isIos,
        bannerVisible,
        instructionsOpen,
        triggerInstall,
        dismissBanner,
        openInstructions: () => setInstructionsOpen(true),
        closeInstructions: () => setInstructionsOpen(false),
      }}
    >
      {children}
    </PwaContext.Provider>
  );
};
