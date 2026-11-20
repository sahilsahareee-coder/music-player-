"use client";

import React from "react";
import { createPortal } from "react-dom";
import { usePlayer, EQ_FREQUENCIES, EQ_PRESETS } from "@/context/PlayerContext";
import { useLibrary } from "@/context/LibraryContext";
import Icon from "@/lib/icons";

interface EqualizerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const formatFreq = (freq: number) => {
  return freq >= 1000 ? `${freq / 1000}k` : `${freq}`;
};

export const EqualizerModal: React.FC<EqualizerModalProps> = ({ isOpen, onClose }) => {
  const player = usePlayer();
  const library = useLibrary();

  if (!isOpen || typeof document === "undefined") return null;

  const currentGains = library.settings?.eq?.gains || [0, 0, 0, 0, 0];
  const activePreset = library.settings?.eq?.preset || "Flat";

  const handlePreset = (presetName: string) => {
    const gains = EQ_PRESETS[presetName] || [0, 0, 0, 0, 0];
    player.applyEqGains(gains, presetName);
  };

  const handleBandChange = (index: number, val: number) => {
    player.setEqBand(index, val);
  };

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 backdrop-blur-md p-4 animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-[#13131c] border border-white/10 rounded-2xl shadow-2xl p-6 animate-slide-up"
      >
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-accent/20 text-accent2 grid place-items-center">
              <Icon name="trendup" size={18} />
            </span>
            <h3 className="font-display font-bold text-lg text-white">Equalizer</h3>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 grid place-items-center rounded-full bg-white/[.06] text-white/60 hover:text-white transition"
          >
            <Icon name="close" size={16} />
          </button>
        </div>

        {/* Preset Buttons */}
        <div className="flex flex-wrap gap-2 mb-6">
          {Object.keys(EQ_PRESETS).map((p) => {
            const isSel = activePreset === p;
            return (
              <button
                key={p}
                onClick={() => handlePreset(p)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition ${
                  isSel
                    ? "accent-bg text-white shadow-md shadow-accent/30"
                    : "bg-white/[.06] text-white/65 hover:bg-white/[.12]"
                }`}
              >
                {p}
              </button>
            );
          })}
        </div>

        {/* 5 Vertical Sliders */}
        <div className="bg-white/[.03] border border-white/[.06] rounded-2xl p-5 flex justify-between items-center h-52">
          {EQ_FREQUENCIES.map((freq, i) => {
            const gain = currentGains[i] ?? 0;
            const pct = ((gain + 12) / 24) * 100;

            return (
              <div key={freq} className="flex flex-col items-center h-full justify-between">
                <span className="text-[11px] font-bold tabular-nums text-white/70">
                  {gain > 0 ? `+${gain}` : gain}
                </span>

                <input
                  type="range"
                  min="-12"
                  max="12"
                  step="1"
                  value={gain}
                  onChange={(e) => handleBandChange(i, Number(e.target.value))}
                  style={{ "--pct": `${pct}%` } as React.CSSProperties}
                  className="eq-vert cursor-pointer"
                />

                <span className="text-[10px] text-white/45 mt-2 font-medium">
                  {formatFreq(freq)}Hz
                </span>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between mt-5">
          <button
            onClick={() => handlePreset("Flat")}
            className="text-xs font-semibold text-white/45 hover:text-white transition flex items-center gap-1.5"
          >
            <Icon name="repeat" size={14} /> Reset to flat
          </button>
          <button
            onClick={onClose}
            className="accent-bg text-white text-xs font-bold px-4 py-2 rounded-xl transition hover:scale-105"
          >
            Done
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default EqualizerModal;
