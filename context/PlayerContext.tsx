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
  buffering: boolean;
  autoplayBlocked: boolean;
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
  resumeBlockedPlayback: () => void;
  next: () => void;
  prev: () => void;
  seek: (seconds: number) => void;
  setVolume: (vol: number) => void;
  toggleRepeat: () => void;
  toggleShuffle: () => void;
  setEqBand: (index: number, gain: number) => void;
  applyEqGains: (gains: number[], presetName?: string) => void;
  addToQueue: (song: Song) => void;
  addSongsToQueue: (songs: Song[]) => number;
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
      globalAudio.preload = "auto";
    }
    audioRef.current = globalAudio;
  }

  const [queue, setQueue] = useState<Song[]>(globalState.queue);
  const [index, setIndex] = useState<number>(globalState.index);
  const [playing, setPlaying] = useState<boolean>(() => {
    return !!audioRef.current && !audioRef.current.paused;
  });
  const [buffering, setBuffering] = useState<boolean>(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [volume, setVolumeState] = useState<number>(1);
  const [repeat, setRepeat] = useState<RepeatMode>("off");
  const [shuffle, setShuffle] = useState<boolean>(false);
  const [playNonce, setPlayNonce] = useState<number>(0);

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

  const lastSavedAtRef = useRef<number>(0);

  // Save playback state periodically (throttled) to maintain position across navigation
  useEffect(() => {
    globalState.queue = queue;
    globalState.index = index;

    if (queue.length > 0 && typeof window !== "undefined") {
      const now = Date.now();
      if (now - lastSavedAtRef.current < 4000) return;
      lastSavedAtRef.current = now;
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

  // Web Audio Equalizer nodes (only attached when user enables non-flat EQ)
  const audioCtxRef = useRef<AudioContext | null>(null);
  const filtersRef = useRef<BiquadFilterNode[]>([]);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const libRef = useRef(lib);
  libRef.current = lib;

  const initAudioNodes = useCallback((forceAttach = false) => {
    const gains = libRef.current?.settings?.eq?.gains || [0, 0, 0, 0, 0];
    const hasNonFlatEq = gains.some((g) => g !== 0);
    if (!audioRef.current || audioCtxRef.current || (!forceAttach && !hasNonFlatEq)) return;

    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;

      // Web Audio MediaElementAudioSourceNode requires anonymous CORS for remote streams
      if (audioRef.current.src && !audioRef.current.src.startsWith("blob:")) {
        audioRef.current.crossOrigin = "anonymous";
      }

      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;

      ctx.onstatechange = () => {
        if (ctx.state === "suspended" && audioRef.current && !audioRef.current.paused) {
          ctx.resume().catch(() => {});
        }
      };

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

      filters.forEach((f, i) => {
        if (gains[i] !== undefined) f.gain.value = gains[i];
      });
    } catch (e) {
      console.warn("Equalizer Web Audio setup error:", e);
    }
  }, []);

  const broadcasterRef = useRef<((state: any) => void) | null>(null);
  const isApplyingRemoteRef = useRef<boolean>(false);
  const autoPlayNextRef = useRef<boolean>(true);
  const userPausedRef = useRef<boolean>(false);
  const retryCountRef = useRef<number>(0);
  const loadedSongKeyRef = useRef<string>("");
  const activeStreamUrlRef = useRef<string>("");
  const loadGenRef = useRef<number>(0);
  const endedHandledGenRef = useRef<number>(-1);
  const stallTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingSeekRef = useRef<number | null>(null);
  const currentRef = useRef<Song | null>(current);
  currentRef.current = current;
  const qualityRef = useRef<string>(quality);
  qualityRef.current = quality;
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

  const clearStallTimer = useCallback(() => {
    if (stallTimerRef.current) {
      clearTimeout(stallTimerRef.current);
      stallTimerRef.current = null;
    }
  }, []);

  const notifyBroadcast = useCallback(() => {
    if (isApplyingRemoteRef.current) return;
    const audio = audioRef.current;
    const curIdx = indexRef.current;
    const curQ = queueRef.current;
    const song = curIdx >= 0 ? curQ[curIdx] : null;
    if (broadcasterRef.current && song) {
      broadcasterRef.current({
        song,
        queue: curQ,
        index: curIdx,
        position: audio?.currentTime || 0,
        isPlaying: !!audio && !audio.paused,
        repeat: repeatRef.current,
        shuffle: shuffleRef.current,
        sentAt: Date.now(),
      });
    }
  }, []);

  // Update current song source & playback
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !current) return;

    const songKey = `${current.id}:${quality}:${playNonce}`;
    if (loadedSongKeyRef.current === songKey && activeStreamUrlRef.current) {
      return;
    }

    const gen = ++loadGenRef.current;
    endedHandledGenRef.current = -1;
    let isMounted = true;
    retryCountRef.current = 0;
    userPausedRef.current = false;
    if (pendingSeekRef.current === null) {
      setProgress(0);
    }
    setDuration(0);

    const loadAudioSource = async () => {
      let resolvedSrc: string | null = null;
      let isBlob = false;

      // 1. Check if song has been saved offline in IndexedDB
      try {
        const offlineBlob = await getDownloadedAudioBlob(current.id);
        if (offlineBlob && isMounted && gen === loadGenRef.current) {
          if (activeBlobUrlRef.current) {
            try {
              URL.revokeObjectURL(activeBlobUrlRef.current);
            } catch {}
          }
          resolvedSrc = URL.createObjectURL(offlineBlob);
          activeBlobUrlRef.current = resolvedSrc;
          isBlob = true;
        }
      } catch (e) {
        console.warn("Could not load offline audio:", e);
      }

      // 2. Fallback to online streaming URL
      if (!resolvedSrc && isMounted && gen === loadGenRef.current) {
        resolvedSrc = getAudioUrl(current, quality);

        // If song had empty or missing downloadUrl (e.g. from fast search index), fetch full details
        if (!resolvedSrc && current.id) {
          try {
            const res = await api.song(current.id);
            const fullSong: Song | null = Array.isArray(res) ? res[0] : res;
            if (fullSong && fullSong.id && isMounted && gen === loadGenRef.current) {
              resolvedSrc = getAudioUrl(fullSong, quality);
              setQueue((prev) =>
                prev.map((s, idx) => (idx === index ? { ...s, ...fullSong } : s))
              );
            }
          } catch (e) {
            console.warn("Could not fetch full song details:", e);
          }
        }
      }

      if (!resolvedSrc || !isMounted || gen !== loadGenRef.current) {
        if (isMounted && gen === loadGenRef.current && !resolvedSrc) {
          setBuffering(false);
          setPlaying(false);
        }
        return;
      }

      loadedSongKeyRef.current = songKey;
      const shouldResetSrc = activeStreamUrlRef.current !== resolvedSrc;
      if (shouldResetSrc) {
        activeStreamUrlRef.current = resolvedSrc;
        if (!isBlob && audioCtxRef.current) {
          audio.crossOrigin = "anonymous";
        } else if (!audioCtxRef.current) {
          audio.removeAttribute("crossorigin");
        }
        audio.src = resolvedSrc;
        audio.load();
        setBuffering(true);
        if (autoPlayNextRef.current) {
          audio
            .play()
            .then(() => {
              setAutoplayBlocked(false);
              setPlaying(true);
              setBuffering(false);
              notifyBroadcast();
            })
            .catch((err) => {
              if (err?.name === "NotAllowedError") {
                setAutoplayBlocked(true);
              }
              if (err?.name !== "AbortError") {
                console.warn("Audio play prevented:", err);
                setPlaying(false);
              }
              setBuffering(false);
            });
        } else {
          setBuffering(false);
        }
        libRef.current?.pushRecent(current);
      } else {
        // Already pointing to this source: ensure it plays from start or resumes
        if (autoPlayNextRef.current) {
          if (audio.currentTime > 0 && playNonce > 0) {
            audio.currentTime = 0;
          }
          audio
            .play()
            .then(() => {
              setPlaying(true);
              setBuffering(false);
            })
            .catch((err) => {
              if (err?.name !== "AbortError") {
                console.warn("Audio resume prevented:", err);
                setPlaying(false);
              }
            });
        }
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
  }, [index, current?.id, quality, playNonce]);

  // Recover stream on mid-playback network drop, stall, or expired CDN URL
  const attemptStreamRecovery = useCallback(async () => {
    const audio = audioRef.current;
    const song = currentRef.current;
    if (!audio || !song || !song.id || userPausedRef.current) return;
    if (retryCountRef.current >= 2) {
      setPlaying(false);
      setBuffering(false);
      return;
    }

    retryCountRef.current += 1;
    const resumeAt = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
    setBuffering(true);

    try {
      const res = await api.song(song.id);
      const fullSong: Song | null = Array.isArray(res) ? res[0] : res;
      const freshUrl =
        (fullSong &&
          (getAudioUrl(fullSong, qualityRef.current) ||
            getAudioUrl(fullSong, "160kbps") ||
            getAudioUrl(fullSong, "96kbps"))) ||
        getAudioUrl(song, "160kbps") ||
        activeStreamUrlRef.current;

      if (!freshUrl || userPausedRef.current || currentRef.current?.id !== song.id) {
        setBuffering(false);
        return;
      }

      if (resumeAt > 0.5) {
        pendingSeekRef.current = resumeAt;
      }
      activeStreamUrlRef.current = freshUrl;
      audio.src = freshUrl;
      audio.load();
      await audio.play();
      setPlaying(true);
      setBuffering(false);
    } catch (err) {
      console.warn("Stream recovery attempt failed:", err);
      setPlaying(false);
      setBuffering(false);
    }
  }, []);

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
    const onCanPlay = () => {
      clearStallTimer();
      setBuffering(false);
    };
    const onPlaying = () => {
      clearStallTimer();
      setPlaying(true);
      setBuffering(false);
      if (audioCtxRef.current?.state === "suspended") {
        audioCtxRef.current.resume().catch(() => {});
      }
    };
    const onWaiting = () => {
      if (!userPausedRef.current) {
        setBuffering(true);
      }
    };
    const onStalled = () => {
      if (userPausedRef.current || audio.paused) return;
      setBuffering(true);
      clearStallTimer();
      stallTimerRef.current = setTimeout(() => {
        if (!userPausedRef.current && audioRef.current && !audioRef.current.paused) {
          attemptStreamRecovery();
        }
      }, 4500);
    };
    const onEnded = () => {
      clearStallTimer();
      setBuffering(false);
      if (endedHandledGenRef.current === loadGenRef.current) return;
      endedHandledGenRef.current = loadGenRef.current;
      handleNextTrack(true);
    };
    const onPlay = () => {
      userPausedRef.current = false;
      setPlaying(true);
      notifyBroadcast();
      if (audioCtxRef.current?.state === "suspended") {
        audioCtxRef.current.resume().catch(() => {});
      }
    };
    const onPause = () => {
      clearStallTimer();
      setPlaying(false);
      setBuffering(false);
      notifyBroadcast();
    };
    const onError = () => {
      clearStallTimer();
      const mediaErr = audio.error;
      // Ignore abort errors triggered by intentional src changes
      if (mediaErr?.code === 1) return;
      console.warn("Audio element playback error:", mediaErr?.code, mediaErr?.message);
      if (!userPausedRef.current && currentRef.current) {
        attemptStreamRecovery();
      } else {
        setPlaying(false);
        setBuffering(false);
      }
    };

    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("loadedmetadata", onLoadedMetadata);
    audio.addEventListener("canplay", onCanPlay);
    audio.addEventListener("playing", onPlaying);
    audio.addEventListener("waiting", onWaiting);
    audio.addEventListener("stalled", onStalled);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("error", onError);

    return () => {
      clearStallTimer();
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("loadedmetadata", onLoadedMetadata);
      audio.removeEventListener("canplay", onCanPlay);
      audio.removeEventListener("playing", onPlaying);
      audio.removeEventListener("waiting", onWaiting);
      audio.removeEventListener("stalled", onStalled);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("error", onError);
    };
  }, [notifyBroadcast, clearStallTimer, attemptStreamRecovery]);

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
      endedHandledGenRef.current = -1;
      setProgress(0);
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch(() => {});
      return;
    }

    if (curShuffle && curQueue.length > 1) {
      let nextIdx = curIndex;
      while (nextIdx === curIndex) {
        nextIdx = Math.floor(Math.random() * curQueue.length);
      }
      autoPlayNextRef.current = true;
      setIndex(nextIdx);
      return;
    }

    if (curIndex < curQueue.length - 1) {
      autoPlayNextRef.current = true;
      setIndex(curIndex + 1);
    } else if (curRepeat === "all" && curQueue.length > 0) {
      autoPlayNextRef.current = true;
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
    setPlayNonce((n) => n + 1);
  }, [initAudioNodes]);

  const playList = useCallback((songs: Song[], startIndex = 0) => {
    if (!songs.length) return;
    initAudioNodes();
    setQueue(songs);
    setIndex(Math.max(0, Math.min(startIndex, songs.length - 1)));
    autoPlayNextRef.current = true;
    setPlayNonce((n) => n + 1);
  }, [initAudioNodes]);

  const play = useCallback(() => {
    userPausedRef.current = false;
    initAudioNodes();
    if (audioCtxRef.current?.state === "suspended") {
      audioCtxRef.current.resume().catch(() => {});
    }
    audioRef.current?.play().catch((err) => {
      console.warn("Play interrupted or blocked:", err?.message);
    });
  }, [initAudioNodes]);

  const pause = useCallback(() => {
    userPausedRef.current = true;
    clearStallTimer();
    audioRef.current?.pause();
  }, [clearStallTimer]);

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
    initAudioNodes(true);
    if (filtersRef.current[bandIndex]) {
      filtersRef.current[bandIndex].gain.value = gain;
    }
    const currentGains = [...(libRef.current?.settings?.eq?.gains || [0, 0, 0, 0, 0])];
    currentGains[bandIndex] = gain;
    libRef.current?.setSettings({
      eq: { gains: currentGains, preset: "Custom" },
    });
  }, [initAudioNodes]);

  const applyEqGains = useCallback((gains: number[], presetName = "Custom") => {
    initAudioNodes(true);
    filtersRef.current.forEach((filter, i) => {
      if (gains[i] !== undefined) filter.gain.value = gains[i];
    });
    libRef.current?.setSettings({
      eq: { gains, preset: presetName },
    });
  }, [initAudioNodes]);

  const addToQueue = useCallback((song: Song) => {
    setQueue((q) => {
      const nextQ = [...q, song];
      queueRef.current = nextQ;
      return nextQ;
    });
    setTimeout(() => notifyBroadcast(), 0);
  }, [notifyBroadcast]);

  const addSongsToQueue = useCallback((songs: Song[]) => {
    let addedCount = 0;
    setQueue((q) => {
      const existingIds = new Set(q.map((s) => s.id));
      const toAdd: Song[] = [];
      for (const s of songs) {
        if (s?.id && !existingIds.has(s.id)) {
          existingIds.add(s.id);
          toAdd.push(s);
        }
      }
      addedCount = toAdd.length;
      if (toAdd.length === 0) return q;
      const nextQ = [...q, ...toAdd];
      queueRef.current = nextQ;
      return nextQ;
    });
    setTimeout(() => notifyBroadcast(), 0);
    return addedCount;
  }, [notifyBroadcast]);

  const removeFromQueue = useCallback((idx: number) => {
    setQueue((q) => {
      const nextQ = q.filter((_, i) => i !== idx);
      queueRef.current = nextQ;
      return nextQ;
    });
    setIndex((cur) => (idx < cur ? cur - 1 : cur));
    setTimeout(() => notifyBroadcast(), 0);
  }, [notifyBroadcast]);

  const clearQueue = useCallback(() => {
    setQueue([]);
    setIndex(-1);
    pause();
  }, [pause]);

  const registerBroadcaster = useCallback((fn: ((state: any) => void) | null) => {
    broadcasterRef.current = fn;
  }, []);

  const resumeBlockedPlayback = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    initAudioNodes();
    if (audioCtxRef.current?.state === "suspended") {
      audioCtxRef.current.resume().catch(() => {});
    }
    audio
      .play()
      .then(() => {
        setAutoplayBlocked(false);
        setPlaying(true);
      })
      .catch(() => {});
  }, [initAudioNodes]);

  const applyRemoteState = useCallback((state: any) => {
    if (!state || !state.song) return;
    isApplyingRemoteRef.current = true;
    try {
      initAudioNodes();

      const incomingSong: Song = state.song;
      const incomingQueue: Song[] =
        Array.isArray(state.queue) && state.queue.length > 0 ? state.queue : [incomingSong];
      const incomingIndex =
        typeof state.index === "number" &&
        state.index >= 0 &&
        state.index < incomingQueue.length
          ? state.index
          : Math.max(
              0,
              incomingQueue.findIndex((s) => s.id === incomingSong.id)
            );

      const isSameSong = currentRef.current?.id === incomingSong.id;

      // Compute drift-compensated playback position
      const rawPos = typeof state.position === "number" ? state.position : 0;
      const elapsedSec =
        state.isPlaying && typeof state.sentAt === "number"
          ? Math.max(0, (Date.now() - state.sentAt) / 1000)
          : 0;
      const targetPos = Math.max(0, rawPos + elapsedSec);

      if (state.repeat === "off" || state.repeat === "all" || state.repeat === "one") {
        setRepeat(state.repeat);
      }
      if (typeof state.shuffle === "boolean") {
        setShuffle(state.shuffle);
      }

      if (!isSameSong) {
        autoPlayNextRef.current = Boolean(state.isPlaying);
        if (targetPos > 0.5) {
          pendingSeekRef.current = targetPos;
        }
        setQueue(incomingQueue);
        queueRef.current = incomingQueue;
        setIndex(incomingIndex);
        indexRef.current = incomingIndex;
      } else {
        // Same song: update queue if changed, and apply drift correction only if >= 1.5s off
        setQueue(incomingQueue);
        queueRef.current = incomingQueue;
        setIndex(incomingIndex);
        indexRef.current = incomingIndex;

        const audio = audioRef.current;
        if (audio) {
          const drift = Math.abs((audio.currentTime || 0) - targetPos);
          if (drift >= 1.5) {
            try {
              audio.currentTime = targetPos;
              setProgress(targetPos);
            } catch {
              pendingSeekRef.current = targetPos;
            }
          }

          if (state.isPlaying && audio.paused) {
            userPausedRef.current = false;
            audio
              .play()
              .then(() => {
                setAutoplayBlocked(false);
                setPlaying(true);
              })
              .catch((err) => {
                if (err?.name === "NotAllowedError") {
                  setAutoplayBlocked(true);
                }
              });
          } else if (!state.isPlaying && !audio.paused) {
            userPausedRef.current = true;
            audio.pause();
            setAutoplayBlocked(false);
          }
        }
      }
    } finally {
      setTimeout(() => {
        isApplyingRemoteRef.current = false;
      }, 150);
    }
  }, [initAudioNodes]);

  const getSyncState = useCallback(() => {
    const curIdx = indexRef.current;
    const curQ = queueRef.current;
    const song = curIdx >= 0 ? curQ[curIdx] : current;
    return {
      song,
      queue: curQ,
      index: curIdx,
      position: audioRef.current?.currentTime || 0,
      isPlaying: !!audioRef.current && !audioRef.current.paused,
      repeat: repeatRef.current,
      shuffle: shuffleRef.current,
      sentAt: Date.now(),
    };
  }, [current]);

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
        buffering,
        autoplayBlocked,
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
        resumeBlockedPlayback,
        next,
        prev,
        seek,
        setVolume,
        toggleRepeat,
        toggleShuffle,
        setEqBand,
        applyEqGains,
        addToQueue,
        addSongsToQueue,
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
