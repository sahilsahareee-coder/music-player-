"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { Song } from "@/lib/api";

const STORAGE_KEY = "chill:v1";
const LEGACY_STORAGE_KEY = "saaz:v1";

const ADJECTIVES = ["Cosmic", "Velvet", "Neon", "Mystic", "Golden", "Silent", "Electric", "Lunar", "Crimson", "Royal"];
const NOUNS = ["Beats", "Vibe", "Echo", "Rhythm", "Melody", "Wave", "Pulse", "Tune", "Groove", "Note"];

const getRandom = (arr: string[]) => arr[Math.floor(Math.random() * arr.length)];
const generateRandomName = () => {
  return Math.random() < 0.5
    ? `${getRandom(ADJECTIVES)}${getRandom(NOUNS)}`
    : Array.from({ length: 5 }, () => "abcdefghijklmnopqrstuvwxyz"[Math.floor(Math.random() * 26)])
        .join("")
        .replace(/^./, (c) => c.toUpperCase());
};

export const getAvatarUrl = (seed: string) =>
  `https://api.dicebear.com/7.x/thumbs/svg?seed=${encodeURIComponent(seed)}`;

export interface CustomPlaylist {
  id: string;
  name: string;
  songs: Song[];
}

export type ThemeMode = "light" | "dark" | "system";

export interface UserSettings {
  quality: "12kbps" | "48kbps" | "96kbps" | "160kbps" | "320kbps";
  accent: string;
  theme: ThemeMode;
  autoplay: boolean;
  eq: {
    gains: number[];
    preset: string;
  };
}

export interface LibraryData {
  profile: {
    name: string;
    seed: string;
  };
  onboarded: boolean;
  favorites: Song[];
  recently: Song[];
  playlists: CustomPlaylist[];
  settings: UserSettings;
}

const DEFAULT_DATA: LibraryData = {
  profile: {
    name: "Listener",
    seed: "chill",
  },
  onboarded: false,
  favorites: [],
  recently: [],
  playlists: [],
  settings: {
    quality: "320kbps",
    accent: "#8B5CF6",
    theme: "dark",
    autoplay: true,
    eq: {
      gains: [0, 0, 0, 0, 0],
      preset: "Flat",
    },
  },
};

interface LibraryContextValue extends LibraryData {
  ready: boolean;
  avatar: string;
  resolvedTheme: "light" | "dark";
  setProfileName: (name: string) => void;
  shuffleAvatar: () => void;
  completeOnboarding: (name?: string) => void;
  isFav: (id: string) => boolean;
  toggleFav: (song: Song) => void;
  pushRecent: (song: Song) => void;
  createPlaylist: (name: string) => string;
  importPlaylist: (name: string, songs: Song[]) => string;
  deletePlaylist: (id: string) => void;
  addToPlaylist: (playlistId: string, song: Song) => void;
  removeFromPlaylist: (playlistId: string, songId: string) => void;
  setSettings: (updates: Partial<UserSettings>) => void;
  clearData: () => void;
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

export const useLibrary = () => {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error("useLibrary must be used within LibraryProvider");
  return ctx;
};

export const LibraryProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [data, setData] = useState<LibraryData>(DEFAULT_DATA);
  const [ready, setReady] = useState(false);
  const [resolvedTheme, setResolvedTheme] = useState<"light" | "dark">("dark");

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
      const savedTheme = localStorage.getItem("chill:theme") as ThemeMode | null;
      const validSavedTheme =
        savedTheme === "light" || savedTheme === "dark" || savedTheme === "system"
          ? savedTheme
          : undefined;

      if (stored) {
        const parsed = JSON.parse(stored);
        setData((prev) => ({
          ...prev,
          ...parsed,
          profile: { ...prev.profile, ...parsed.profile },
          settings: {
            ...prev.settings,
            ...parsed.settings,
            theme: parsed?.settings?.theme || validSavedTheme || "dark",
          },
        }));
      } else {
        setData((prev) => ({
          ...prev,
          profile: {
            name: generateRandomName(),
            seed: Math.random().toString(36).slice(2, 8),
          },
          settings: {
            ...prev.settings,
            theme: validSavedTheme || "dark",
          },
        }));
      }
    } catch (e) {
      console.error("Failed to load library data", e);
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (ready) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      } catch (e) {
        console.error("Failed to save library data", e);
      }
    }
  }, [data, ready]);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.style.setProperty("--accent", data.settings.accent);
    }
  }, [data.settings.accent]);

  // Apply light/dark/system theme and persist chill:theme for zero-flash hydration
  useEffect(() => {
    if (!ready || typeof window === "undefined") return;
    const mode: ThemeMode = data.settings.theme || "dark";
    try {
      localStorage.setItem("chill:theme", mode);
    } catch {}

    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const apply = () => {
      const nextResolved: "light" | "dark" =
        mode === "system" ? (mq.matches ? "light" : "dark") : mode;
      setResolvedTheme(nextResolved);
      document.documentElement.setAttribute("data-theme", nextResolved);
      document.documentElement.classList.toggle("light", nextResolved === "light");
      document.documentElement.classList.toggle("dark", nextResolved === "dark");
    };

    apply();
    if (mode === "system") {
      mq.addEventListener("change", apply);
      return () => mq.removeEventListener("change", apply);
    }
  }, [ready, data.settings.theme]);

  const setProfileName = useCallback((name: string) => {
    setData((prev) => ({
      ...prev,
      profile: { ...prev.profile, name: name || prev.profile.name },
    }));
  }, []);

  const shuffleAvatar = useCallback(() => {
    setData((prev) => ({
      ...prev,
      profile: { ...prev.profile, seed: Math.random().toString(36).slice(2, 8) },
    }));
  }, []);

  const completeOnboarding = useCallback((name?: string) => {
    setData((prev) => ({
      ...prev,
      onboarded: true,
      profile: {
        ...prev.profile,
        name: (name || "").trim() || prev.profile.name,
      },
    }));
  }, []);

  const isFav = useCallback(
    (id: string) => data.favorites.some((s) => s.id === id),
    [data.favorites]
  );

  const toggleFav = useCallback((song: Song) => {
    setData((prev) => {
      const exists = prev.favorites.some((s) => s.id === song.id);
      return {
        ...prev,
        favorites: exists
          ? prev.favorites.filter((s) => s.id !== song.id)
          : [song, ...prev.favorites],
      };
    });
  }, []);

  const pushRecent = useCallback((song: Song) => {
    setData((prev) => ({
      ...prev,
      recently: [song, ...prev.recently.filter((s) => s.id !== song.id)].slice(0, 30),
    }));
  }, []);

  const createPlaylist = useCallback((name: string) => {
    const id = `pl_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    setData((prev) => ({
      ...prev,
      playlists: [{ id, name, songs: [] }, ...prev.playlists],
    }));
    return id;
  }, []);

  const importPlaylist = useCallback((name: string, songs: Song[]) => {
    const id = `pl_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const deduped: Song[] = [];
    const seen = new Set<string>();
    for (const s of songs) {
      if (s?.id && !seen.has(s.id)) {
        seen.add(s.id);
        deduped.push(s);
      }
    }
    setData((prev) => ({
      ...prev,
      playlists: [{ id, name, songs: deduped }, ...prev.playlists],
    }));
    return id;
  }, []);

  const deletePlaylist = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      playlists: prev.playlists.filter((p) => p.id !== id),
    }));
  }, []);

  const addToPlaylist = useCallback((playlistId: string, song: Song) => {
    setData((prev) => ({
      ...prev,
      playlists: prev.playlists.map((p) =>
        p.id !== playlistId || p.songs.some((s) => s.id === song.id)
          ? p
          : { ...p, songs: [...p.songs, song] }
      ),
    }));
  }, []);

  const removeFromPlaylist = useCallback((playlistId: string, songId: string) => {
    setData((prev) => ({
      ...prev,
      playlists: prev.playlists.map((p) =>
        p.id === playlistId ? { ...p, songs: p.songs.filter((s) => s.id !== songId) } : p
      ),
    }));
  }, []);

  const setSettings = useCallback((updates: Partial<UserSettings>) => {
    setData((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...updates },
    }));
  }, []);

  const clearData = useCallback(() => {
    setData((prev) => ({
      ...DEFAULT_DATA,
      profile: prev.profile,
    }));
  }, []);

  const avatar = getAvatarUrl(data.profile.seed);

  return (
    <LibraryContext.Provider
      value={{
        ...data,
        ready,
        avatar,
        resolvedTheme,
        setProfileName,
        shuffleAvatar,
        completeOnboarding,
        isFav,
        toggleFav,
        pushRecent,
        createPlaylist,
        importPlaylist,
        deletePlaylist,
        addToPlaylist,
        removeFromPlaylist,
        setSettings,
        clearData,
      }}
    >
      {children}
    </LibraryContext.Provider>
  );
};
