import { Song } from "./api";

const DB_NAME = "chill_offline_music_db";
const DB_VERSION = 2;
const STORE_NAME = "offline_songs";
const ENTITY_STORE_NAME = "offline_entities";

export type OfflineEntityType = "artist" | "album" | "playlist" | "artist_songs" | "artist_albums";

export interface OfflineEntityRecord<T = any> {
  key: string;
  type: OfflineEntityType;
  data: T;
  updatedAt: number;
}

export interface OfflineSongRecord {
  id: string;
  song: Song;
  audioBlob: Blob;
  coverDataUrl?: string;
  mimeType: string;
  size: number;
  downloadedAt: number;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !window.indexedDB) {
      return reject(new Error("IndexedDB is not supported in this environment"));
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("downloadedAt", "downloadedAt", { unique: false });
      }
      if (!db.objectStoreNames.contains(ENTITY_STORE_NAME)) {
        const entityStore = db.createObjectStore(ENTITY_STORE_NAME, { keyPath: "key" });
        entityStore.createIndex("type", "type", { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Failed to open IndexedDB"));
  });
}

export async function saveDownloadedSong(
  song: Song,
  audioBlob: Blob,
  coverDataUrl?: string
): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);

      const record: OfflineSongRecord = {
        id: song.id,
        song,
        audioBlob,
        coverDataUrl,
        mimeType: audioBlob.type || "audio/mp4",
        size: audioBlob.size,
        downloadedAt: Date.now(),
      };

      const req = store.put(record);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error || new Error("Failed to store offline song"));
      tx.oncomplete = () => db.close();
      tx.onerror = () => reject(tx.error);
    } catch (err) {
      reject(err);
    }
  });
}

export async function getDownloadedAudioBlob(id: string): Promise<Blob | null> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);

      req.onsuccess = () => {
        const record = req.result as OfflineSongRecord | undefined;
        resolve(record ? record.audioBlob : null);
      };
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    } catch (err) {
      reject(err);
    }
  });
}

export async function getDownloadedSong(id: string): Promise<OfflineSongRecord | null> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);

      req.onsuccess = () => {
        const record = req.result as OfflineSongRecord | undefined;
        resolve(record || null);
      };
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    } catch (err) {
      reject(err);
    }
  });
}

export async function isSongDownloaded(id: string): Promise<boolean> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.count(id);

      req.onsuccess = () => resolve(req.result > 0);
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    } catch (err) {
      reject(err);
    }
  });
}

export async function getAllDownloadedSongs(): Promise<Song[]> {
  const records = await getAllDownloadedRecords();
  return records.map((r) => r.song);
}

export async function getAllDownloadedRecords(): Promise<OfflineSongRecord[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();

      req.onsuccess = () => {
        const list = (req.result || []) as OfflineSongRecord[];
        list.sort((a, b) => (b.downloadedAt || 0) - (a.downloadedAt || 0));
        resolve(list);
      };
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    } catch (err) {
      reject(err);
    }
  });
}

export async function deleteDownloadedSong(id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(id);

      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    } catch (err) {
      reject(err);
    }
  });
}

export async function getOfflineStorageStats(): Promise<{ count: number; totalBytes: number }> {
  try {
    const records = await getAllDownloadedRecords();
    const totalBytes = records.reduce((sum, r) => sum + (r.size || 0), 0);
    return { count: records.length, totalBytes };
  } catch {
    return { count: 0, totalBytes: 0 };
  }
}

export async function saveCachedEntity<T>(
  key: string,
  type: OfflineEntityType,
  data: T
): Promise<void> {
  if (typeof window === "undefined" || !data) return;
  try {
    const db = await openDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(ENTITY_STORE_NAME, "readwrite");
      const store = tx.objectStore(ENTITY_STORE_NAME);
      const record: OfflineEntityRecord<T> = {
        key,
        type,
        data,
        updatedAt: Date.now(),
      };
      store.put(record);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // Ignore cache write failures (e.g. private browsing / quota)
  }
}

export async function getCachedEntity<T>(key: string): Promise<T | null> {
  if (typeof window === "undefined") return null;
  try {
    const db = await openDB();
    return await new Promise<T | null>((resolve) => {
      const tx = db.transaction(ENTITY_STORE_NAME, "readonly");
      const store = tx.objectStore(ENTITY_STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        const rec = req.result as OfflineEntityRecord<T> | undefined;
        resolve(rec ? rec.data : null);
      };
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
    });
  } catch {
    return null;
  }
}

export async function getCachedEntitiesByType<T>(type: OfflineEntityType): Promise<T[]> {
  if (typeof window === "undefined") return [];
  try {
    const db = await openDB();
    return await new Promise<T[]>((resolve) => {
      const tx = db.transaction(ENTITY_STORE_NAME, "readonly");
      const store = tx.objectStore(ENTITY_STORE_NAME);
      const index = store.index("type");
      const req = index.getAll(type);
      req.onsuccess = () => {
        const list = (req.result || []) as OfflineEntityRecord<T>[];
        list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        resolve(list.map((r) => r.data));
      };
      req.onerror = () => resolve([]);
      tx.oncomplete = () => db.close();
    });
  } catch {
    return [];
  }
}
