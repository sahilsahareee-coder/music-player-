"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { api, Song } from "@/lib/api";
import SongRow from "@/components/SongRow";
import ItemGrid from "@/components/ItemGrid";
import LoadingScreen from "@/components/LoadingScreen";
import ErrorState from "@/components/ErrorState";

const QUICK_SEARCHES = [
  "Arijit Singh",
  "Lofi",
  "Punjabi",
  "90s Hits",
  "Pritam",
  "Romantic",
  "Workout",
  "Bollywood",
];

function SearchContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const q = searchParams.get("q") || "";

  const [globalData, setGlobalData] = useState<any>(null);
  const [songs, setSongs] = useState<Song[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (!q.trim()) {
      setGlobalData(null);
      setSongs([]);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);

    Promise.all([api.search(q), api.searchSongs(q, 1, 40)])
      .then(([searchRes, songsRes]: any) => {
        if (!active) return;
        setGlobalData(searchRes);
        setSongs(songsRes?.results || []);
      })
      .catch((err) => {
        if (active) setError(err.message || "Failed to search");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [q, retryKey]);

  if (!q.trim()) {
    return (
      <div className="pt-4">
        <h2 className="font-display font-bold text-xl mb-4">Try searching for</h2>
        <div className="flex flex-wrap gap-3">
          {QUICK_SEARCHES.map((term) => (
            <button
              key={term}
              onClick={() => router.push(`/search?q=${encodeURIComponent(term)}`)}
              className="bg-white/[.06] hover:accent-bg px-5 py-3 rounded-full font-semibold transition"
            >
              {term}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (loading) {
    return <LoadingScreen fullscreen={false} label={`Searching “${q}”…`} />;
  }

  if (error) {
    return (
      <ErrorState
        title="Search failed"
        message={error}
        onRetry={() => setRetryKey((k) => k + 1)}
        retryLabel="Retry search"
      />
    );
  }

  const artists = globalData?.artists || [];
  const albums = globalData?.albums || [];
  const playlists = globalData?.playlists || [];

  const hasResults = artists.length > 0 || songs.length > 0 || albums.length > 0 || playlists.length > 0;

  if (!hasResults) {
    return (
      <div className="min-h-[55vh] grid place-items-center text-center animate-fade-in">
        <div className="px-6">
          <h1 className="font-display font-bold text-2xl">No results for “{q}”</h1>
          <p className="text-white/50 mt-2">Try a different spelling, artist, or song name.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 pt-2">
      <h1 className="font-display font-bold text-2xl mt-4">Results for “{q}”</h1>

      {artists.length > 0 && (
        <section>
          <h2 className="font-display font-bold text-xl mb-4 text-white">Artists</h2>
          <ItemGrid items={artists} isArtist={true} />
        </section>
      )}

      {songs.length > 0 && (
        <section>
          <h2 className="font-display font-bold text-xl mb-4 text-white">Songs</h2>
          <div className="flex flex-col">
            {songs.map((song, i) => (
              <SongRow key={song.id || i} song={song} index={i} queue={songs} />
            ))}
          </div>
        </section>
      )}

      {albums.length > 0 && (
        <section>
          <h2 className="font-display font-bold text-xl mb-4 text-white">Albums</h2>
          <ItemGrid items={albums} />
        </section>
      )}

      {playlists.length > 0 && (
        <section>
          <h2 className="font-display font-bold text-xl mb-4 text-white">Playlists</h2>
          <ItemGrid items={playlists} />
        </section>
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<LoadingScreen fullscreen={false} />}>
      <SearchContent />
    </Suspense>
  );
}
