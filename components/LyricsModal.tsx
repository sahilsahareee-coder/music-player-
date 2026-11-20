"use client";

import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { Song, api, getImage } from "@/lib/api";
import Icon from "@/lib/icons";

interface LyricsModalProps {
  song: Song | null;
  isOpen: boolean;
  onClose: () => void;
}

export const LyricsModal: React.FC<LyricsModalProps> = ({ song, isOpen, onClose }) => {
  const [lyrics, setLyrics] = useState<string | null>(null);
  const [status, setStatus] = useState<"loading" | "ok" | "none">("loading");

  useEffect(() => {
    if (!isOpen || !song?.id) return;
    let active = true;
    setStatus("loading");

    api
      .lyrics(song.id)
      .then((data: any) => {
        if (active) {
          if (data && data.lyrics) {
            setLyrics(data.lyrics);
            setStatus("ok");
          } else {
            setStatus("none");
          }
        }
      })
      .catch(() => {
        if (active) setStatus("none");
      });

    return () => {
      active = false;
    };
  }, [isOpen, song?.id]);

  if (!isOpen || !song || typeof document === "undefined") return null;

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-md grid place-items-center p-4 animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[520px] max-h-[86vh] overflow-y-auto rounded-2xl border border-white/10 bg-gradient-to-b from-violet-950/60 to-[#0e0e16] p-7 relative shadow-2xl animate-slide-up"
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-white/50 hover:text-white p-2 rounded-full hover:bg-white/10 transition"
        >
          <Icon name="close" size={18} />
        </button>

        <div className="flex gap-4 items-center mb-6 pr-8">
          <img
            src={getImage(song, "150x150")}
            alt=""
            className="w-14 h-14 rounded-xl object-cover shadow-lg shrink-0"
          />
          <div className="min-w-0">
            <h3 className="font-display font-bold text-lg truncate text-white">{song.name}</h3>
            <p className="text-xs text-white/55 truncate">
              {song.primaryArtists || song.album?.name}
            </p>
          </div>
        </div>

        <div className="text-base sm:text-lg leading-relaxed text-white/85 font-medium whitespace-pre-line select-text">
          {status === "loading" && (
            <div className="py-16 text-center text-white/40 animate-pulse text-sm">
              Loading lyrics…
            </div>
          )}
          {status === "none" && (
            <div className="py-16 text-center text-white/40 text-sm">
              No lyrics found for this song.
            </div>
          )}
          {status === "ok" && lyrics}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default LyricsModal;
