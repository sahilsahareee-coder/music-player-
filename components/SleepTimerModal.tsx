"use client";

import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { usePlayer } from "@/context/PlayerContext";
import Icon from "@/lib/icons";

interface SleepTimerModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeRemaining: number | null;
  onSetTimer: (minutes: number | null) => void;
}

const TIMER_OPTIONS = [
  { label: "5 minutes", value: 5 },
  { label: "15 minutes", value: 15 },
  { label: "30 minutes", value: 30 },
  { label: "45 minutes", value: 45 },
  { label: "1 hour", value: 60 },
  { label: "End of track", value: -1 },
];

export const SleepTimerModal: React.FC<SleepTimerModalProps> = ({
  isOpen,
  onClose,
  activeRemaining,
  onSetTimer,
}) => {
  if (!isOpen || typeof document === "undefined") return null;

  const formatRemaining = (ms: number) => {
    const totalSec = Math.floor(ms / 1000);
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 backdrop-blur-md p-4 animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm bg-[#14141d] border border-white/10 rounded-2xl shadow-2xl p-5 animate-slide-up"
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-accent/20 text-accent2 grid place-items-center">
              <Icon name="timer" size={17} />
            </span>
            <h3 className="font-display font-bold text-lg text-white">Sleep Timer</h3>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 grid place-items-center rounded-full bg-white/[.06] text-white/60 hover:text-white"
          >
            <Icon name="close" size={16} />
          </button>
        </div>

        {activeRemaining !== null && activeRemaining > 0 && (
          <div className="mb-4 p-3 rounded-xl bg-accent/15 border border-accent/20 flex items-center justify-between">
            <div className="text-xs text-white/80">
              Stopping in <span className="font-bold text-accent2">{formatRemaining(activeRemaining)}</span>
            </div>
            <button
              onClick={() => onSetTimer(null)}
              className="text-xs text-red-400 hover:text-red-300 font-semibold"
            >
              Turn off
            </button>
          </div>
        )}

        <div className="space-y-1">
          {TIMER_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              onClick={() => {
                onSetTimer(opt.value);
                onClose();
              }}
              className="w-full py-2.5 px-3.5 rounded-xl hover:bg-white/[.07] text-left text-sm font-semibold transition flex items-center justify-between text-white/85 hover:text-white"
            >
              <span>{opt.label}</span>
              <Icon name="back" size={14} className="rotate-180 opacity-40" />
            </button>
          ))}
          {activeRemaining !== null && (
            <button
              onClick={() => {
                onSetTimer(null);
                onClose();
              }}
              className="w-full py-2.5 px-3.5 rounded-xl hover:bg-red-500/10 text-left text-sm font-semibold transition text-red-400"
            >
              Turn off timer
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default SleepTimerModal;
