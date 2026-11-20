"use client";

import React, { useState, useEffect } from "react";
import { api, Album } from "@/lib/api";
import ItemGrid from "@/components/ItemGrid";
import LoadingScreen from "@/components/LoadingScreen";
import ErrorState from "@/components/ErrorState";

export default function AlbumsPage() {
  const [albums, setAlbums] = useState<Album[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    setError(null);
    api
      .modules()
      .then((data: any) => setAlbums(data?.albums || []))
      .catch((err) => setError(err.message || "Failed to load albums"));
  }, [retryKey]);

  if (error) {
    return (
      <ErrorState
        title="Couldn’t load albums"
        message={error}
        onRetry={() => setRetryKey((k) => k + 1)}
      />
    );
  }

  return (
    <div className="pt-4">
      <h1 className="font-display font-bold text-2xl mb-5">New Releases</h1>
      {albums ? <ItemGrid items={albums} /> : <LoadingScreen fullscreen={false} />}
    </div>
  );
}
