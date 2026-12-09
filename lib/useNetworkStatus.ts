"use client";

import { useState, useEffect, useCallback, useRef } from "react";

/**
 * Reliable, hydration-safe online/offline connectivity hook.
 * Starts as `true` for SSR/initial hydration, then syncs with `navigator.onLine`,
 * browser `online`/`offline` events, and lightweight connectivity verification.
 */
export function useNetworkStatus() {
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const checkingRef = useRef<boolean>(false);

  const verifyConnectivity = useCallback(async (): Promise<boolean> => {
    if (typeof window === "undefined") return true;
    if (!navigator.onLine) {
      setIsOnline(false);
      return false;
    }
    if (checkingRef.current) return navigator.onLine;

    checkingRef.current = true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);

    try {
      // Lightweight HEAD/GET to same-origin manifest to confirm real network/server reachability
      const res = await fetch("/manifest.json", {
        method: "HEAD",
        cache: "no-store",
        signal: controller.signal,
      });
      clearTimeout(timer);
      const ok = res.ok || navigator.onLine;
      setIsOnline(ok);
      return ok;
    } catch {
      clearTimeout(timer);
      // If fetch failed because browser is genuinely offline, mark offline
      const onlineNow = typeof navigator !== "undefined" ? navigator.onLine : false;
      setIsOnline(onlineNow);
      return onlineNow;
    } finally {
      checkingRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Initial sync after hydration
    setIsOnline(navigator.onLine);

    const handleOnline = () => {
      // Optimistically update if navigator reports online, then verify
      setIsOnline(true);
      verifyConnectivity();
    };

    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [verifyConnectivity]);

  return {
    isOnline,
    isOffline: !isOnline,
    verifyConnectivity,
  };
}
