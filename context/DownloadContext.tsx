"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
} from "react";
import { Song, getAudioUrl, getImage } from "@/lib/api";
import { useToast } from "./ToastContext";
import {
  saveDownloadedSong,
  getAllDownloadedRecords,
  deleteDownloadedSong,
  OfflineSongRecord,
} from "@/lib/offlineStorage";

export type DownloadStatus = "pending" | "downloading" | "completed" | "error";

export interface DownloadItem {
  id: string; // song.id
  song: Song;
  progress: number; // 0 to 100
  loadedBytes: number;
  totalBytes: number;
  status: DownloadStatus;
  error?: string;
  url: string;
  startedAt: number;
  completedAt?: number;
}

interface DownloadContextValue {
  downloads: DownloadItem[];
  offlineSongs: OfflineSongRecord[];
  activeCount: number;
  startDownload: (song: Song, quality?: string) => Promise<void>;
  deleteOffline: (songId: string) => Promise<void>;
  retryDownload: (id: string) => Promise<void>;
  removeDownload: (id: string) => void;
  clearCompleted: () => void;
  isDownloading: (id: string) => boolean;
  isDownloaded: (id: string) => boolean;
  getDownload: (id: string) => DownloadItem | undefined;
  refreshOfflineSongs: () => Promise<void>;
}

const DownloadContext = createContext<DownloadContextValue | null>(null);

export const useDownload = () => {
  const ctx = useContext(DownloadContext);
  if (!ctx) throw new Error("useDownload must be used within DownloadProvider");
  return ctx;
};

export const DownloadProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [downloads, setDownloads] = useState<DownloadItem[]>([]);
  const [offlineSongs, setOfflineSongs] = useState<OfflineSongRecord[]>([]);
  const { showToast } = useToast();
  const activeAbortsRef = useRef<Map<string, AbortController>>(new Map());

  // Load existing downloaded songs from IndexedDB on startup
  const refreshOfflineSongs = useCallback(async () => {
    try {
      const records = await getAllDownloadedRecords();
      setOfflineSongs(records);
    } catch (err) {
      console.warn("Failed to read offline songs from IndexedDB:", err);
    }
  }, []);

  useEffect(() => {
    refreshOfflineSongs();
  }, [refreshOfflineSongs]);

  const isDownloading = useCallback(
    (id: string) => {
      return downloads.some((d) => d.id === id && d.status === "downloading");
    },
    [downloads]
  );

  const isDownloaded = useCallback(
    (id: string) => {
      return offlineSongs.some((r) => r.id === id);
    },
    [offlineSongs]
  );

  const getDownload = useCallback(
    (id: string) => {
      return downloads.find((d) => d.id === id);
    },
    [downloads]
  );

  const removeDownload = useCallback((id: string) => {
    const controller = activeAbortsRef.current.get(id);
    if (controller) {
      controller.abort();
      activeAbortsRef.current.delete(id);
    }
    setDownloads((prev) => prev.filter((d) => d.id !== id));
  }, []);

  const clearCompleted = useCallback(() => {
    setDownloads((prev) => prev.filter((d) => d.status === "downloading"));
  }, []);

  const deleteOffline = useCallback(
    async (songId: string) => {
      try {
        await deleteDownloadedSong(songId);
        setOfflineSongs((prev) => prev.filter((s) => s.id !== songId));
        setDownloads((prev) => prev.filter((d) => d.id !== songId));
        showToast("Removed from offline downloads", "info");
      } catch (err: any) {
        showToast("Failed to remove downloaded song", "error");
      }
    },
    [showToast]
  );

  const executeDownload = async (item: DownloadItem) => {
    const { id, song, url } = item;
    const abortController = new AbortController();
    activeAbortsRef.current.set(id, abortController);

    // Update status to downloading
    setDownloads((prev) =>
      prev.map((d) =>
        d.id === id
          ? { ...d, status: "downloading", error: undefined, progress: 0, loadedBytes: 0 }
          : d
      )
    );

    try {
      // Direct CORS fetch from audio CDN (e.g. JioSaavn AAC cdn)
      let res = await fetch(url, {
        signal: abortController.signal,
      }).catch((fetchErr) => {
        // Fallback to proxy if direct fetch fails
        return fetch(`/api/download?url=${encodeURIComponent(url)}`, {
          signal: abortController.signal,
        });
      });

      if (!res.ok) {
        throw new Error(`Download failed (${res.status})`);
      }

      const contentLength = res.headers.get("content-length");
      const total = contentLength ? parseInt(contentLength, 10) : 0;

      let fullBlob: Blob;

      if (!res.body) {
        fullBlob = await res.blob();
      } else {
        const reader = res.body.getReader();
        const chunks: Uint8Array[] = [];
        let loaded = 0;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          if (value) {
            chunks.push(value);
            loaded += value.length;
            const pct = total > 0 ? Math.min(99, Math.round((loaded / total) * 100)) : 50;

            setDownloads((prev) =>
              prev.map((d) =>
                d.id === id ? { ...d, loadedBytes: loaded, totalBytes: total, progress: pct } : d
              )
            );
          }
        }

        fullBlob = new Blob(chunks as any, { type: "audio/mp4" });
      }

      // Save inside internal app IndexedDB storage (not exposed in gallery/file folders!)
      const coverUrl = getImage(song, "500x500");
      await saveDownloadedSong(song, fullBlob, coverUrl);

      // Refresh offline songs list
      await refreshOfflineSongs();

      // Mark completed
      const totalBytes = fullBlob.size;
      setDownloads((prev) =>
        prev.map((d) =>
          d.id === id
            ? {
                ...d,
                status: "completed",
                progress: 100,
                loadedBytes: totalBytes,
                totalBytes,
                completedAt: Date.now(),
              }
            : d
        )
      );

      showToast(`“${song.name}” saved offline in app`, "success");
    } catch (err: any) {
      if (err.name === "AbortError") {
        return;
      }
      console.error("Offline download error:", err);
      const isQuota =
        err?.name === "QuotaExceededError" ||
        /quota|storage/i.test(err?.message || "");
      const errMsg = isQuota
        ? "Device storage full. Remove some offline songs to free space."
        : err.message || "Download failed";
      setDownloads((prev) =>
        prev.map((d) =>
          d.id === id
            ? { ...d, status: "error", error: errMsg }
            : d
        )
      );
      showToast(
        isQuota ? "Device storage full — remove some downloads" : `Failed to download “${song.name}”`,
        "error"
      );
    } finally {
      activeAbortsRef.current.delete(id);
    }
  };

  const startDownload = useCallback(
    async (song: Song, quality = "320kbps") => {
      // Check if already downloaded in IndexedDB
      if (isDownloaded(song.id)) {
        showToast(`“${song.name}” is already saved offline`, "info");
        return;
      }

      // Check if already actively downloading
      const existing = downloads.find((d) => d.id === song.id);
      if (existing && existing.status === "downloading") {
        showToast(`“${song.name}” is currently downloading…`, "info");
        return;
      }

      const audioUrl = getAudioUrl(song, quality);
      if (!audioUrl) {
        showToast(`Audio stream not available for “${song.name}”`, "error");
        return;
      }

      const newItem: DownloadItem = {
        id: song.id,
        song,
        url: audioUrl,
        progress: 0,
        loadedBytes: 0,
        totalBytes: 0,
        status: "pending",
        startedAt: Date.now(),
      };

      setDownloads((prev) => [newItem, ...prev.filter((d) => d.id !== song.id)]);
      showToast(`Downloading “${song.name}” for offline play…`, "info");

      executeDownload(newItem);
    },
    [downloads, isDownloaded, showToast]
  );

  const retryDownload = useCallback(
    async (id: string) => {
      const item = downloads.find((d) => d.id === id);
      if (!item) return;
      showToast(`Retrying “${item.song.name}”…`, "info");
      executeDownload(item);
    },
    [downloads, showToast]
  );

  const activeCount = downloads.filter((d) => d.status === "downloading").length;

  return (
    <DownloadContext.Provider
      value={{
        downloads,
        offlineSongs,
        activeCount,
        startDownload,
        deleteOffline,
        retryDownload,
        removeDownload,
        clearCompleted,
        isDownloading,
        isDownloaded,
        getDownload,
        refreshOfflineSongs,
      }}
    >
      {children}
    </DownloadContext.Provider>
  );
};
