"use client";

import React, { useState, useEffect, useMemo } from "react";
import { api, Artist } from "@/lib/api";
import { useLibrary } from "@/context/LibraryContext";
import ItemGrid from "@/components/ItemGrid";
import LoadingScreen from "@/components/LoadingScreen";

const DEFAULT_ARTISTS = [
  "Arijit Singh",
  "Shreya Ghoshal",
  "Pritam",
  "A.R. Rahman",
  "Diljit Dosanjh",
  "Neha Kakkar",
  "Atif Aslam",
  "Badshah",
];

export default function ArtistsPage() {
  const library = useLibrary();
  const [artists, setArtists] = useState<Artist[]>([]);
  const [loading, setLoading] = useState(true);

  const artistNames = useMemo(() => {
    const counts: Record<string, number> = {};
    [...library.favorites, ...library.recently].forEach((song) => {
      (song.primaryArtists || "")
        .split(",")
        .map((a) => a.trim())
        .filter(Boolean)
        .forEach((a) => {
          counts[a] = (counts[a] || 0) + 1;
        });
    });

    const userTop = Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .map(([name]) => name);

    return Array.from(new Set([...userTop, ...DEFAULT_ARTISTS])).slice(0, 12);
  }, [library.favorites, library.recently]);

  useEffect(() => {
    let active = true;
    setLoading(true);

    Promise.all(
      artistNames.map((name) =>
        api
          .searchArtists(name, 1, 1)
          .then((res: any) => res?.results?.[0] || null)
          .catch(() => null)
      )
    ).then((results) => {
      if (!active) return;
      const seen = new Set<string>();
      const valid = results.filter((a): a is Artist => {
        if (!a || !a.id || seen.has(a.id)) return false;
        seen.add(a.id);
        return true;
      });
      setArtists(valid);
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [artistNames]);

  return (
    <div className="pt-4">
      <h1 className="font-display font-bold text-2xl mb-5">Artists</h1>
      {loading ? <LoadingScreen fullscreen={false} /> : <ItemGrid items={artists} isArtist={true} />}
    </div>
  );
}
