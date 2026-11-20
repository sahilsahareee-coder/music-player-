"use client";

import React, { createContext, useContext, useState, useCallback, useRef } from "react";
import { Song, getAudioUrl } from "@/lib/api";
import { useToast } from "./ToastContext";

export type DownloadStatus = "pending" | "downloading" | "completed" | "error";

export interface DownloadItem {
  id: string; // song.id
  song: Song;
  fileName: string;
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
  activeCount: number;
  startDownload: (song: Song, quality?: string) => Promise<void>;
  retryDownload: (id: string) => Promise<void>;
  removeDownload: (id: string) => void;
  clearCompleted: () => void;
  isDownloading: (id: string) => boolean;
  getDownload: (id: string) => DownloadItem | undefined;
}

const DownloadContext = createContext<DownloadContextValue | null>(null);

export const useDownload = () => {
  const ctx = useContext(DownloadContext);
  if (!ctx) throw new Error("useDownload must be used within DownloadProvider");
  return ctx;
};

function formatSafeFilename(song: Song): string {
  const artists = (song.primaryArtists || song.album?.name || "Artist")
    .split(",")
    .slice(0, 2)
    .join(", ");
  const raw = `${song.name} - ${artists}.m4a`;
  return raw.replace(/[<>:"/\\|?*\x00-\x1F]/g, "").trim();
}

export const DownloadProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [downloads, setDownloads] = useState<DownloadItem[]>([]);
  const { showToast } = useToast();
  const activeAbortsRef = useRef<Map<string, AbortController>>(new Map());

  const isDownloading = useCallback(
    (id: string) => {
      return downloads.some((d) => d.id === id && d.status === "downloading");
    },
    [downloads]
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

  const executeDownload = async (item: DownloadItem) => {
    const { id, song, url, fileName } = item;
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
      const proxyUrl = `/api/download?url=${encodeURIComponent(url)}&name=${encodeURIComponent(fileName)}`;
      const res = await fetch(proxyUrl, {
        signal: abortController.signal,
      });

      if (!res.ok) {
        throw new Error(`Download failed (${res.status})`);
      }

      const contentLength = res.headers.get("content-length");
      const total = contentLength ? parseInt(contentLength, 10) : 0;

      if (!res.body) {
        // Fallback for browsers without stream support
        const blob = await res.blob();
        triggerBrowserDownload(blob, fileName);
        markCompleted(id, total, total);
        showToast(`Downloaded “${song.name}”`, "success");
        return;
      }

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

      const fullBlob = new Blob(chunks as any, { type: "audio/mp4" });
      triggerBrowserDownload(fullBlob, fileName);
      markCompleted(id, loaded, total || loaded);
      showToast(`Downloaded “${song.name}”`, "success");
    } catch (err: any) {
      if (err.name === "AbortError") {
        return;
      }
      console.error("Download error:", err);
      setDownloads((prev) =>
        prev.map((d) =>
          d.id === id
            ? { ...d, status: "error", error: err.message || "Download failed" }
            : d
        )
      );
      showToast(`Failed to download “${song.name}”`, "error");
    } finally {
      activeAbortsRef.current.delete(id);
    }
  };

  const markCompleted = (id: string, loaded: number, total: number) => {
    setDownloads((prev) =>
      prev.map((d) =>
        d.id === id
          ? {
              ...d,
              status: "completed",
              progress: 100,
              loadedBytes: loaded,
              totalBytes: total,
              completedAt: Date.now(),
            }
          : d
      )
    );
  };

  const triggerBrowserDownload = (blob: Blob, fileName: string) => {
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
  };

  const startDownload = useCallback(
    async (song: Song, quality = "320kbps") => {
      // Check if already actively downloading
      const existing = downloads.find((d) => d.id === song.id);
      if (existing && existing.status === "downloading") {
        showToast(`“${song.name}” is already downloading`, "info");
        return;
      }

      const audioUrl = getAudioUrl(song, quality);
      if (!audioUrl) {
        showToast(`Audio download not available for “${song.name}”`, "error");
        return;
      }

      const fileName = formatSafeFilename(song);
      const newItem: DownloadItem = {
        id: song.id,
        song,
        fileName,
        url: audioUrl,
        progress: 0,
        loadedBytes: 0,
        totalBytes: 0,
        status: "pending",
        startedAt: Date.now(),
      };

      setDownloads((prev) => [newItem, ...prev.filter((d) => d.id !== song.id)]);
      showToast(`Started downloading “${song.name}”…`, "info");

      executeDownload(newItem);
    },
    [downloads, showToast]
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
        activeCount,
        startDownload,
        retryDownload,
        removeDownload,
        clearCompleted,
        isDownloading,
        getDownload,
      }}
    >
      {children}
    </DownloadContext.Provider>
  );
};
