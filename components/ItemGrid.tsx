"use client";

import React from "react";
import ItemCard from "./ItemCard";
import ArtistCard from "./ArtistCard";

interface ItemGridProps {
  items: any[];
  isArtist?: boolean;
}

export const ItemGrid: React.FC<ItemGridProps> = ({ items, isArtist = false }) => {
  if (!items || !items.length) return null;

  return (
    <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(150px,1fr))]">
      {items.map((item, idx) =>
        isArtist || item.type === "artist" ? (
          <ArtistCard key={item.id || idx} artist={item} />
        ) : (
          <ItemCard key={item.id || idx} item={item} />
        )
      )}
    </div>
  );
};

export default ItemGrid;
