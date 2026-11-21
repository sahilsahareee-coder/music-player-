"use client";

import React, {
  createContext,
  useContext,
  useState,
  useRef,
  useEffect,
  useCallback,
} from "react";
import { Song, getAudioUrl, getImage, api } from "@/lib/api";
import { useLibrary } from "./LibraryContext";
import { getDownloadedAudioBlob } from "@/lib/offlineStorage";

export const EQ_FREQUENCIES = [60, 230, 910, 3600, 14000];

export const EQ_PRESETS: Record<string, number[]> = {
  Flat: [0, 0, 0, 0, 0],
  "Bass Boost": [8, 5, 1, 0, 0],
  Vocal: [-2, 0, 4, 3, -1],
  Treble: [0, 0, 1, 4, 8],
  Pop: [-1, 3, 4, 2, -1],
  Rock: [5, 2, -1, 2, 5],
  Lofi: [5, 2, 0, -3, -6],
};

let globalAudio: HTMLAudioElement | null = null;
const globalState = { queue: [] as Song[], index: -1 };
const SESSION_STATE_KEY = "chill:playback_state";

export type RepeatMode = "off" | "all" | "one";

interface PlayerContextValue {
  queue: Song[];
  index: number;
  current: Song | null;
  playing: boolean;
  progress: number;
  duration: number;
  volume: number;
  repeat: RepeatMode;
  shuffle: boolean;
  playSong: (song: Song) => void;
  playList: (songs: Song[], startIndex?: number) => void;
  play: () => void;
  pause: () => void;
  togglePlay: () => void;
  next: () => void;
  prev: () => void;
  seek: (seconds: number) => void;
  setVolume: (vol: number) => void;
  toggleRepeat: () => void;
  toggleShuffle: () => void;
  setEqBand: (index: number, gain: number) => void;
  applyEqGains: (gains: number[], presetName?: string) => void;
  addToQueue: (song: Song) => void;
  removeFromQueue: (index: number) => void;
  clearQueue: () => void;
  registerBroadcaster: (fn: ((state: any) => void) | null) => void;
  applyRemoteState: (state: any) => void;
  getSyncState: () => any;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

export const usePlayer = () => {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error("usePlayer must be used within PlayerProvider");
  return ctx;
};

export const PlayerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const lib = useLibrary();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeBlobUrlRef = useRef<string | null>(null);

  if (!audioRef.current && typeof window !== "undefined") {
    if (!globalAudio) {
      globalAudio = new Audio();
      globalAudio.crossOrigin = "anonymous";
      globalAudio.preload = "auto";
    }
    audioRef.current = globalAudio;
  }

  const [queue, setQueue] = useState<Song[]>(globalState.queue);
  const [index, setIndex] = useState<number>(globalState.index);
  const [playing, setPlaying] = useState<boolean>(() => {
    return !!audioRef.current && !audioRef.current.paused;
  });
  const [progress, setProgress] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [volume, setVolumeState] = useState<number>(1);
  const [repeat, setRepeat] = useState<RepeatMode>("off");
  const [shuffle, setShuffle] = useState<boolean>(false);

  const current = index >= 0 && index < queue.length ? queue[index] : null;
  const quality = lib?.settings?.quality || "320kbps";

  // Restore saved playback state on initial mount
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const saved = sessionStorage.getItem(SESSION_STATE_KEY);
      if (saved) {
        const { savedQueue, savedIndex, savedProgress } = JSON.parse(saved);
        if (Array.isArray(savedQueue) && savedQueue.length > 0) {
          setQueue(savedQueue);
          globalState.queue = savedQueue;
          const idx = typeof savedIndex === "number" ? savedIndex : 0;
          setIndex(idx);
          globalState.index = idx;
          if (typeof savedProgress === "number" && savedProgress > 0) {
            setProgress(savedProgress);
            pendingSeekRef.current = savedProgress;
          }
          autoPlayNextRef.current = false;
        }
      }
    } catch {}
  }, []);

  // Save playback state periodically to maintain position across navigation
  useEffect(() => {
    globalState.queue = queue;
    globalState.index = index;

    if (queue.length > 0 && typeof window !== "undefined") {
      try {
        sessionStorage.setItem(
          SESSION_STATE_KEY,
          JSON.stringify({
            savedQueue: queue,
            savedIndex: index,
            savedProgress: progress,
          })
        );
      } catch {}
    }
  }, [queue, index, progress]);

  // Web Audio Equalizer nodes
  const audioCtxRef = useRef<AudioContext | null>(null);
  const filtersRef = useRef<BiquadFilterNode[]>([]);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);

  const initAudioNodes = useCallback(() => {
    if (!audioRef.current || audioCtxRef.current) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;

      const source = ctx.createMediaElementSource(audioRef.current);
      sourceNodeRef.current = source;

      const filters = EQ_FREQUENCIES.map((freq) => {
        const f = ctx.createBiquadFilter();
        f.type = "peaking";
        f.frequency.value = freq;
        f.Q.value = 1.4;
        f.gain.value = 0;
        return f;
      });
      filtersRef.current = filters;

      let lastNode: AudioNode = source;
      filters.forEach((filter) => {
        lastNode.connect(filter);
        lastNode = filter;
      });
      lastNode.connect(ctx.destination);

      const gains = lib?.settings?.eq?.gains || [0, 0, 0, 0, 0];
      filters.forEach((f, i) => {
        if (gains[i] !== undefined) f.gain.value = gains[i];
      });
    } catch (e) {
      console.warn("Equalizer Web Audio setup error:", e);
    }
  }, [lib?.settings?.eq?.gains]);

  const broadcasterRef = useRef<((state: any) => void) | null>(null);
  const autoPlayNextRef = useRef<boolean>(true);
  const pendingSeekRef = useRef<number | null>(null);
  const queueRef = useRef<Song[]>(queue);
  queueRef.current = queue;
  const indexRef = useRef<number>(index);
  indexRef.current = index;
  const repeatRef = useRef<RepeatMode>(repeat);
  repeatRef.current = repeat;
  const shuffleRef = useRef<boolean>(shuffle);
  shuffleRef.current = shuffle;
  const autoplayRef = useRef<boolean>(lib?.settings?.autoplay !== false);
  autoplayRef.current = lib?.settings?.autoplay !== false;

  const notifyBroadcast = useCallback(() => {
    const audio = audioRef.current;
    const curIdx = indexRef.current;
    const curQ = queueRef.current;
    const song = curIdx >= 0 ? curQ[curIdx] : null;
    if (broadcasterRef.current && song) {
      broadcasterRef.current({
        song,
        position: audio?.currentTime || 0,
        isPlaying: !!audio && !audio.paused,
      });
    }
  }, []);

  // Update current song source & playback
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !current) return;

    let isMounted = true;

    const loadAudioSource = async () => {
      let resolvedSrc: string | null = null;

      // 1. Check if song has been saved offline in IndexedDB
      try {
        const offlineBlob = await getDownloadedAudioBlob(current.id);
        if (offlineBlob && isMounted) {
          if (activeBlobUrlRef.current) {
            try {
              URL.revokeObjectURL(activeBlobUrlRef.current);
            } catch {}
          }
          resolvedSrc = URL.createObjectURL(offlineBlob);
          activeBlobUrlRef.current = resolvedSrc;
        }
      } catch (e) {
        console.warn("Could not load offline audio:", e);
      }

      // 2. Fallback to online streaming URL
      if (!resolvedSrc && isMounted) {
        resolvedSrc = getAudioUrl(current, quality);

        // If song had empty or missing downloadUrl (e.g. from fast search index), fetch full details
        if (!resolvedSrc && current.id) {
          try {
            const fullSong = await api.song(current.id);
            if (fullSong && isMounted) {
              resolvedSrc = getAudioUrl(fullSong, quality);
              // Update current song in queue with full downloadUrl and details
              setQueue((prev) =>
                prev.map((s, idx) => (idx === index ? { ...s, ...fullSong } : s))
              );
            }
          } catch (e) {
            console.warn("Could not fetch full song details:", e);
          }
        }
      }

      if (!resolvedSrc || !isMounted) return;

      if (audio.src !== resolvedSrc) {
        audio.src = resolvedSrc;
        if (autoPlayNextRef.current) {
          audio
            .play()
            .then(() => setPlaying(true))
            .catch(() => setPlaying(false));
        }
        lib?.pushRecent(current);
      }
      autoPlayNextRef.current = true;

      // MediaSession
      if ("mediaSession" in navigator) {
        navigator.mediaSession.metadata = new window.MediaMetadata({
          title: current.name,
          artist: current.primaryArtists || "",
          album: current.album?.name || "",
          artwork: [
            {
              src: getImage(current, "500x500"),
              sizes: "500x500",
              type: "image/jpeg",
            },
          ],
        });
      }
    };

    loadAudioSource();

    return () => {
      isMounted = false;
    };
  }, [index, current?.id, quality]);

  // Audio Event Listeners
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTimeUpdate = () => setProgress(audio.currentTime);
    const onLoadedMetadata = () => {
      setDuration(audio.duration || 0);
      if (pendingSeekRef.current !== null) {
        try {
          audio.currentTime = pendingSeekRef.current;
        } catch (e) {}
        pendingSeekRef.current = null;
      }
    };
    const onEnded = () => {
      handleNextTrack(true);
    };
    const onPlay = () => {
      setPlaying(true);
      notifyBroadcast();
      if (audioCtxRef.current?.state === "suspended") {
        audioCtxRef.current.resume().catch(() => {});
      }
    };
    const onPause = () => {
      setPlaying(false);
      notifyBroadcast();
    };
    const onError = (e: any) => {
      console.warn("Audio element playback error:", e);
      setPlaying(false);
    };

    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("loadedmetadata", onLoadedMetadata);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("error", onError);

    return () => {
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("loadedmetadata", onLoadedMetadata);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("error", onError);
    };
  }, [notifyBroadcast]);

  // Volume
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
    }
  }, [volume]);

  // Handle Track Completion
  const handleNextTrack = useCallback((isNaturalEnd = false) => {
    const curRepeat = repeatRef.current;
    const curQueue = queueRef.current;
    const curIndex = indexRef.current;
    const curShuffle = shuffleRef.current;

    if (isNaturalEnd && curRepeat === "one" && audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch(() => {});
      return;
    }

    if (curShuffle && curQueue.length > 1) {
      let nextIdx = curIndex;
      while (nextIdx === curIndex) {
        nextIdx = Math.floor(Math.random() * curQueue.length);
      }
      setIndex(nextIdx);
      return;
    }

    if (curIndex < curQueue.length - 1) {
      setIndex((i) => i + 1);
    } else if (curRepeat === "all" && curQueue.length > 0) {
      setIndex(0);
    } else {
      setPlaying(false);
    }
  }, []);

  const playSong = useCallback((song: Song) => {
    initAudioNodes();
    setQueue([song]);
    setIndex(0);
    autoPlayNextRef.current = true;
  }, [initAudioNodes]);

  const playList = useCallback((songs: Song[], startIndex = 0) => {
    if (!songs.length) return;
    initAudioNodes();
    setQueue(songs);
    setIndex(Math.max(0, Math.min(startIndex, songs.length - 1)));
    autoPlayNextRef.current = true;
  }, [initAudioNodes]);

  const play = useCallback(() => {
    initAudioNodes();
    if (audioCtxRef.current?.state === "suspended") {
      audioCtxRef.current.resume().catch(() => {});
    }
    audioRef.current?.play().catch((err) => {
      console.warn("Play interrupted or blocked:", err?.message);
    });
  }, [initAudioNodes]);

  const pause = useCallback(() => {
    audioRef.current?.pause();
  }, []);

  const togglePlay = useCallback(() => {
    if (playing) {
      pause();
    } else {
      play();
    }
  }, [playing, pause, play]);

  const next = useCallback(() => {
    handleNextTrack(false);
  }, [handleNextTrack]);

  const prev = useCallback(() => {
    const audio = audioRef.current;
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }
    if (index > 0) {
      setIndex((i) => i - 1);
    } else if (repeat === "all" && queue.length > 0) {
      setIndex(queue.length - 1);
    } else if (audio) {
      audio.currentTime = 0;
    }
  }, [index, repeat, queue.length]);

  const seek = useCallback((seconds: number) => {
    if (audioRef.current) {
      try {
        audioRef.current.currentTime = seconds;
        setProgress(seconds);
      } catch (e) {
        pendingSeekRef.current = seconds;
      }
    }
    notifyBroadcast();
  }, [notifyBroadcast]);

  const setVolume = useCallback((vol: number) => {
    const v = Math.max(0, Math.min(1, vol));
    setVolumeState(v);
  }, []);

  const toggleRepeat = useCallback(() => {
    setRepeat((r) => (r === "off" ? "all" : r === "all" ? "one" : "off"));
  }, []);

  const toggleShuffle = useCallback(() => {
    setShuffle((s) => !s);
  }, []);

  const setEqBand = useCallback((bandIndex: number, gain: number) => {
    initAudioNodes();
    if (filtersRef.current[bandIndex]) {
      filtersRef.current[bandIndex].gain.value = gain;
    }
    const currentGains = [...(lib?.settings?.eq?.gains || [0, 0, 0, 0, 0])];
    currentGains[bandIndex] = gain;
    lib?.setSettings({
      eq: { gains: currentGains, preset: "Custom" },
    });
  }, [initAudioNodes, lib]);

  const applyEqGains = useCallback((gains: number[], presetName = "Custom") => {
    initAudioNodes();
    filtersRef.current.forEach((filter, i) => {
      if (gains[i] !== undefined) filter.gain.value = gains[i];
    });
    lib?.setSettings({
      eq: { gains, preset: presetName },
    });
  }, [initAudioNodes, lib]);

  const addToQueue = useCallback((song: Song) => {
    setQueue((q) => [...q, song]);
  }, []);

  const removeFromQueue = useCallback((idx: number) => {
    setQueue((q) => q.filter((_, i) => i !== idx));
    setIndex((cur) => (idx < cur ? cur - 1 : cur));
  }, []);

  const clearQueue = useCallback(() => {
    setQueue([]);
    setIndex(-1);
    pause();
  }, [pause]);

  const registerBroadcaster = useCallback((fn: ((state: any) => void) | null) => {
    broadcasterRef.current = fn;
  }, []);

  const applyRemoteState = useCallback((state: any) => {
    if (!state || !state.song) return;
    initAudioNodes();
    setQueue([state.song]);
    setIndex(0);
    if (audioRef.current) {
      if (typeof state.position === "number") {
        try {
          audioRef.current.currentTime = state.position;
        } catch (e) {
          pendingSeekRef.current = state.position;
        }
      }
      if (state.isPlaying) {
        audioRef.current.play().catch(() => {});
      } else {
        audioRef.current.pause();
      }
    }
  }, [initAudioNodes]);

  const getSyncState = useCallback(() => {
    return {
      song: current,
      position: audioRef.current?.currentTime || 0,
      isPlaying: playing,
    };
  }, [current, playing]);

  // MediaSession action handlers and playbackState
  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    try {
      navigator.mediaSession.playbackState = playing ? "playing" : "paused";
    } catch {}

    navigator.mediaSession.setActionHandler("play", play);
    navigator.mediaSession.setActionHandler("pause", pause);
    navigator.mediaSession.setActionHandler("previoustrack", prev);
    navigator.mediaSession.setActionHandler("nexttrack", next);
    navigator.mediaSession.setActionHandler("seekto", (details) => {
      if (details.seekTime !== undefined) seek(details.seekTime);
    });
  }, [playing, play, pause, prev, next, seek]);

  // Handle Android hardware back button in Capacitor
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const cap = (window as any).Capacitor;
      if (cap?.Plugins?.App) {
        cap.Plugins.App.addListener("backButton", ({ canGoBack }: any) => {
          if (canGoBack || window.history.length > 1) {
            window.history.back();
          } else {
            cap.Plugins.App.exitApp();
          }
        });
      }
      // Also register standard backbutton document event
      const onBack = (e: Event) => {
        e.preventDefault();
        if (window.history.length > 1) {
          window.history.back();
        }
      };
      document.addEventListener("backbutton", onBack, false);
      return () => {
        document.removeEventListener("backbutton", onBack);
      };
    } catch {}
  }, []);

  return (
    <PlayerContext.Provider
      value={{
        queue,
        index,
        current,
        playing,
        progress,
        duration,
        volume,
        repeat,
        shuffle,
        playSong,
        playList,
        play,
        pause,
        togglePlay,
        next,
        prev,
        seek,
        setVolume,
        toggleRepeat,
        toggleShuffle,
        setEqBand,
        applyEqGains,
        addToQueue,
        removeFromQueue,
        clearQueue,
        registerBroadcaster,
        applyRemoteState,
        getSyncState,
      }}
    >
      {children}
    </PlayerContext.Provider>
  );
};
