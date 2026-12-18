"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from "react";
import { YouTubeVideoItem } from "@/lib/youtube/types";

const YT_STORAGE_KEY = "chill:youtube:v1";

interface YouTubePersistedState {
  recently: YouTubeVideoItem[];
  favorites: YouTubeVideoItem[];
  searchHistory: string[];
}

interface YouTubeContextValue {
  recently: YouTubeVideoItem[];
  favorites: YouTubeVideoItem[];
  searchHistory: string[];
  addRecently: (video: YouTubeVideoItem) => void;
  toggleFavorite: (video: YouTubeVideoItem) => boolean;
  isFavorite: (id: string) => boolean;
  addSearchHistory: (query: string) => void;
  clearSearchHistory: () => void;
  clearRecently: () => void;
}

const YouTubeContext = createContext<YouTubeContextValue | null>(null);

export const useYouTube = () => {
  const ctx = useContext(YouTubeContext);
  if (!ctx) throw new Error("useYouTube must be used within YouTubeProvider");
  return ctx;
};

export const YouTubeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [recently, setRecently] = useState<YouTubeVideoItem[]>([]);
  const [favorites, setFavorites] = useState<YouTubeVideoItem[]>([]);
  const [searchHistory, setSearchHistory] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);

  // Hydrate persisted state from localStorage
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = localStorage.getItem(YT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<YouTubePersistedState>;
        if (Array.isArray(parsed.recently)) setRecently(parsed.recently);
        if (Array.isArray(parsed.favorites)) setFavorites(parsed.favorites);
        if (Array.isArray(parsed.searchHistory)) setSearchHistory(parsed.searchHistory);
      }
    } catch {}
    setHydrated(true);
  }, []);

  // Save persisted state
  useEffect(() => {
    if (!hydrated || typeof window === "undefined") return;
    try {
      const payload: YouTubePersistedState = {
        recently,
        favorites,
        searchHistory,
      };
      localStorage.setItem(YT_STORAGE_KEY, JSON.stringify(payload));
    } catch {}
  }, [recently, favorites, searchHistory, hydrated]);

  const addRecently = useCallback((video: YouTubeVideoItem) => {
    setRecently((prev) => [video, ...prev.filter((v) => v.id !== video.id)].slice(0, 30));
  }, []);

  const toggleFavorite = useCallback((video: YouTubeVideoItem): boolean => {
    let added = false;
    setFavorites((prev) => {
      const exists = prev.some((v) => v.id === video.id);
      if (exists) {
        added = false;
        return prev.filter((v) => v.id !== video.id);
      }
      added = true;
      return [video, ...prev];
    });
    return added;
  }, []);

  const isFavorite = useCallback(
    (id: string) => favorites.some((v) => v.id === id),
    [favorites]
  );

  const addSearchHistory = useCallback((query: string) => {
    const clean = query.trim();
    if (!clean) return;
    setSearchHistory((prev) =>
      [clean, ...prev.filter((q) => q.toLowerCase() !== clean.toLowerCase())].slice(0, 12)
    );
  }, []);

  const clearSearchHistory = useCallback(() => setSearchHistory([]), []);
  const clearRecently = useCallback(() => setRecently([]), []);

  return (
    <YouTubeContext.Provider
      value={{
        recently,
        favorites,
        searchHistory,
        addRecently,
        toggleFavorite,
        isFavorite,
        addSearchHistory,
        clearSearchHistory,
        clearRecently,
      }}
    >
      {children}
    </YouTubeContext.Provider>
  );
};
