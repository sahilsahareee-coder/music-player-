"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useCallback,
} from "react";
import { YouTubeVideoItem } from "@/lib/youtube/types";

const YT_STORAGE_KEY = "chill:youtube:v1";
const YT_SESSION_KEY = "chill:youtube:session_v1";

interface YouTubePersistedState {
  recently: YouTubeVideoItem[];
  favorites: YouTubeVideoItem[];
  searchHistory: string[];
  volume: number;
}

const DEFAULT_PERSISTED: YouTubePersistedState = {
  recently: [],
  favorites: [],
  searchHistory: [],
  volume: 100,
};

export type YouTubePlayerMode = "full" | "mini";

interface YouTubeContextValue {
  currentVideo: YouTubeVideoItem | null;
  playing: boolean;
  buffering: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  error: string | null;
  playerMode: YouTubePlayerMode;
  recently: YouTubeVideoItem[];
  favorites: YouTubeVideoItem[];
  searchHistory: string[];
  playVideo: (video: YouTubeVideoItem, mode?: YouTubePlayerMode) => void;
  togglePlay: () => void;
  pause: () => void;
  seekTo: (seconds: number) => void;
  setVolume: (vol: number) => void;
  closePlayer: () => void;
  setPlayerMode: (mode: YouTubePlayerMode) => void;
  toggleFavorite: (video: YouTubeVideoItem) => boolean;
  isFavorite: (id: string) => boolean;
  addSearchHistory: (query: string) => void;
  clearSearchHistory: () => void;
  clearRecently: () => void;
  bindIframeElement: (el: HTMLDivElement | null) => void;
}

const YouTubeContext = createContext<YouTubeContextValue | null>(null);

export const useYouTube = () => {
  const ctx = useContext(YouTubeContext);
  if (!ctx) throw new Error("useYouTube must be used within YouTubeProvider");
  return ctx;
};

function mapYouTubeErrorCode(code: number): string {
  switch (code) {
    case 2:
      return "Invalid YouTube video ID.";
    case 5:
      return "HTML5 player error — this video cannot be played in the embedded player.";
    case 100:
      return "Video unavailable — it may have been deleted or set to private.";
    case 101:
    case 150:
      return "Embedding disabled by the video owner. Try another result.";
    default:
      return "Unable to play this YouTube video.";
  }
}

let ytApiLoadPromise: Promise<void> | null = null;

function loadYouTubeIframeApi(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if ((window as any).YT?.Player) return Promise.resolve();
  if (ytApiLoadPromise) return ytApiLoadPromise;

  ytApiLoadPromise = new Promise<void>((resolve, reject) => {
    const prevReady = (window as any).onYouTubeIframeAPIReady;
    (window as any).onYouTubeIframeAPIReady = () => {
      if (typeof prevReady === "function") {
        try {
          prevReady();
        } catch {}
      }
      resolve();
    };

    const existingScript = document.querySelector(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    if (!existingScript) {
      const tag = document.createElement("script");
      tag.src = "https://www.youtube.com/iframe_api";
      tag.async = true;
      tag.onerror = () => {
        ytApiLoadPromise = null;
        reject(new Error("Failed to load YouTube IFrame Player API."));
      };
      document.head.appendChild(tag);
    }

    // Fallback poll in case onYouTubeIframeAPIReady already fired
    const checkInterval = setInterval(() => {
      if ((window as any).YT?.Player) {
        clearInterval(checkInterval);
        resolve();
      }
    }, 150);
    setTimeout(() => clearInterval(checkInterval), 10000);
  });

  return ytApiLoadPromise;
}

export const YouTubeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentVideo, setCurrentVideo] = useState<YouTubeVideoItem | null>(null);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(100);
  const [error, setError] = useState<string | null>(null);
  const [playerMode, setPlayerMode] = useState<YouTubePlayerMode>("full");

  const [recently, setRecently] = useState<YouTubeVideoItem[]>([]);
  const [favorites, setFavorites] = useState<YouTubeVideoItem[]>([]);
  const [searchHistory, setSearchHistory] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);

  const ytPlayerRef = useRef<any>(null);
  const containerElRef = useRef<HTMLDivElement | null>(null);
  const pendingVideoRef = useRef<YouTubeVideoItem | null>(null);
  const volumeRef = useRef<number>(100);
  volumeRef.current = volume;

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
        if (typeof parsed.volume === "number" && parsed.volume >= 0 && parsed.volume <= 100) {
          setVolumeState(parsed.volume);
          volumeRef.current = parsed.volume;
        }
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
        volume,
      };
      localStorage.setItem(YT_STORAGE_KEY, JSON.stringify(payload));
    } catch {}
  }, [recently, favorites, searchHistory, volume, hydrated]);

  // Pause YouTube when existing music player starts playing
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onAudioPlay = () => {
      try {
        ytPlayerRef.current?.pauseVideo?.();
      } catch {}
    };
    window.addEventListener("chill:audio-play", onAudioPlay);
    return () => window.removeEventListener("chill:audio-play", onAudioPlay);
  }, []);

  // Persist active YouTube session state & resync on visibility/pageshow
  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    const persistYtSession = () => {
      if (!currentVideo) {
        try {
          sessionStorage.removeItem(YT_SESSION_KEY);
        } catch {}
        return;
      }
      try {
        const t = ytPlayerRef.current?.getCurrentTime?.();
        sessionStorage.setItem(
          YT_SESSION_KEY,
          JSON.stringify({
            video: currentVideo,
            currentTime: typeof t === "number" && Number.isFinite(t) ? t : currentTime,
            playerMode,
          })
        );
      } catch {}
    };

    const syncFromPlayer = () => {
      const p = ytPlayerRef.current;
      const YT = (window as any).YT;
      if (!p) return;
      try {
        const t = p.getCurrentTime?.();
        const d = p.getDuration?.();
        if (typeof t === "number" && Number.isFinite(t)) setCurrentTime(t);
        if (typeof d === "number" && Number.isFinite(d) && d > 0) setDuration(d);
        const state = p.getPlayerState?.();
        if (YT?.PlayerState) {
          if (state === YT.PlayerState.PLAYING) {
            setPlaying(true);
            setBuffering(false);
          } else if (state === YT.PlayerState.PAUSED || state === YT.PlayerState.ENDED) {
            setPlaying(false);
            setBuffering(false);
          }
        }
      } catch {}
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        persistYtSession();
      } else if (document.visibilityState === "visible") {
        syncFromPlayer();
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", persistYtSession);
    window.addEventListener("pageshow", syncFromPlayer);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", persistYtSession);
      window.removeEventListener("pageshow", syncFromPlayer);
    };
  }, [currentVideo, currentTime, playerMode]);

  // Update MediaSession when YouTube is actively playing
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    if (!currentVideo || !playing) return;
    try {
      navigator.mediaSession.metadata = new window.MediaMetadata({
        title: currentVideo.title,
        artist: currentVideo.channelName || "YouTube",
        album: "YouTube",
        artwork: currentVideo.thumbnail
          ? [{ src: currentVideo.thumbnail, sizes: "512x512", type: "image/jpeg" }]
          : [{ src: "/icon-512x512.png", sizes: "512x512", type: "image/png" }],
      });
      navigator.mediaSession.playbackState = "playing";
    } catch {}
  }, [currentVideo, playing]);

  // Poll current time & duration while playing
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      const p = ytPlayerRef.current;
      if (!p) return;
      try {
        const t = p.getCurrentTime?.();
        const d = p.getDuration?.();
        if (typeof t === "number" && Number.isFinite(t)) setCurrentTime(t);
        if (typeof d === "number" && Number.isFinite(d) && d > 0) setDuration(d);
      } catch {}
    }, 500);
    return () => clearInterval(id);
  }, [playing]);

  const initOrLoadVideo = useCallback(async (video: YouTubeVideoItem) => {
    setError(null);
    setBuffering(true);
    setCurrentTime(0);
    setDuration(video.durationSeconds || 0);

    try {
      await loadYouTubeIframeApi();
    } catch (err: any) {
      setBuffering(false);
      setPlaying(false);
      setError(err?.message || "Failed to load YouTube Player.");
      return;
    }

    const YT = (window as any).YT;
    if (!YT?.Player) {
      setBuffering(false);
      setError("YouTube IFrame API is unavailable.");
      return;
    }

    if (ytPlayerRef.current && typeof ytPlayerRef.current.loadVideoById === "function") {
      try {
        ytPlayerRef.current.loadVideoById(video.id);
        ytPlayerRef.current.setVolume?.(volumeRef.current);
        return;
      } catch {}
    }

    const el = containerElRef.current;
    if (!el) {
      pendingVideoRef.current = video;
      return;
    }

    // Create a child mount node so React does not lose track of containerElRef
    el.innerHTML = "";
    const mountNode = document.createElement("div");
    mountNode.style.width = "100%";
    mountNode.style.height = "100%";
    el.appendChild(mountNode);

    ytPlayerRef.current = new YT.Player(mountNode, {
      videoId: video.id,
      width: "100%",
      height: "100%",
      playerVars: {
        autoplay: 1,
        controls: 1,
        rel: 0,
        modestbranding: 1,
        playsinline: 1,
        enablejsapi: 1,
        origin: window.location.origin,
      },
      events: {
        onReady: (event: any) => {
          try {
            event.target.setVolume(volumeRef.current);
            event.target.playVideo();
            const d = event.target.getDuration?.();
            if (typeof d === "number" && d > 0) setDuration(d);
          } catch {}
        },
        onStateChange: (event: any) => {
          const state = event.data;
          if (state === YT.PlayerState.PLAYING) {
            if (typeof window !== "undefined") {
              window.dispatchEvent(new CustomEvent("chill:youtube-play"));
            }
            setPlaying(true);
            setBuffering(false);
            setError(null);
            try {
              const d = event.target.getDuration?.();
              if (typeof d === "number" && d > 0) setDuration(d);
            } catch {}
          } else if (state === YT.PlayerState.PAUSED) {
            setPlaying(false);
            setBuffering(false);
          } else if (state === YT.PlayerState.BUFFERING) {
            setBuffering(true);
          } else if (state === YT.PlayerState.ENDED) {
            setPlaying(false);
            setBuffering(false);
          }
        },
        onError: (event: any) => {
          setPlaying(false);
          setBuffering(false);
          setError(mapYouTubeErrorCode(event?.data));
        },
      },
    });
  }, []);

  const bindIframeElement = useCallback(
    (el: HTMLDivElement | null) => {
      containerElRef.current = el;
      if (el && pendingVideoRef.current) {
        const v = pendingVideoRef.current;
        pendingVideoRef.current = null;
        initOrLoadVideo(v);
      }
    },
    [initOrLoadVideo]
  );

  const playVideo = useCallback(
    (video: YouTubeVideoItem, mode: YouTubePlayerMode = "full") => {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("chill:youtube-play"));
      }
      setCurrentVideo(video);
      setPlayerMode(mode);
      setRecently((prev) => [video, ...prev.filter((v) => v.id !== video.id)].slice(0, 30));
      initOrLoadVideo(video);
    },
    [initOrLoadVideo]
  );

  const pause = useCallback(() => {
    try {
      ytPlayerRef.current?.pauseVideo?.();
    } catch {}
    setPlaying(false);
  }, []);

  const togglePlay = useCallback(() => {
    const p = ytPlayerRef.current;
    if (!p) return;
    try {
      if (playing) {
        p.pauseVideo?.();
      } else {
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("chill:youtube-play"));
        }
        p.playVideo?.();
      }
    } catch {}
  }, [playing]);

  const seekTo = useCallback((seconds: number) => {
    try {
      ytPlayerRef.current?.seekTo?.(seconds, true);
      setCurrentTime(seconds);
    } catch {}
  }, []);

  const setVolume = useCallback((vol: number) => {
    const v = Math.max(0, Math.min(100, Math.round(vol)));
    setVolumeState(v);
    volumeRef.current = v;
    try {
      ytPlayerRef.current?.setVolume?.(v);
    } catch {}
  }, []);

  const closePlayer = useCallback(() => {
    try {
      ytPlayerRef.current?.stopVideo?.();
      ytPlayerRef.current?.destroy?.();
    } catch {}
    ytPlayerRef.current = null;
    if (containerElRef.current) {
      containerElRef.current.innerHTML = "";
    }
    setCurrentVideo(null);
    setPlaying(false);
    setBuffering(false);
    setCurrentTime(0);
    setDuration(0);
    setError(null);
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
        currentVideo,
        playing,
        buffering,
        currentTime,
        duration,
        volume,
        error,
        playerMode,
        recently,
        favorites,
        searchHistory,
        playVideo,
        togglePlay,
        pause,
        seekTo,
        setVolume,
        closePlayer,
        setPlayerMode,
        toggleFavorite,
        isFavorite,
        addSearchHistory,
        clearSearchHistory,
        clearRecently,
        bindIframeElement,
      }}
    >
      {children}
    </YouTubeContext.Provider>
  );
};
