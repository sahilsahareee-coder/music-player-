"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { getImage } from "@/lib/api";

interface ArtistCardProps {
  artist: any;
}

export const ArtistCard: React.FC<ArtistCardProps> = ({ artist }) => {
  const router = useRouter();
  const name = artist.name || "";
  const subtitle = artist.role || "Artist";

  return (
    <div
      onClick={() => router.push(`/artist/${artist.id}`)}
      className="group relative cursor-pointer bg-white/[.03] hover:bg-white/[.07] p-3.5 rounded-2xl transition flex flex-col items-center text-center"
    >
      <div className="relative mb-3 w-full aspect-square rounded-full overflow-hidden bg-white/5 shadow-lg shadow-black/30">
        <img
          src={getImage(artist, "500x500")}
          alt={name}
          loading="lazy"
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
      </div>
      <div className="font-semibold text-sm truncate w-full text-white" title={name}>
        {name}
      </div>
      <div className="text-xs text-white/45 truncate w-full mt-0.5">{subtitle}</div>
    </div>
  );
};

export default ArtistCard;
