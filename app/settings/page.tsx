"use client";

import React, { useState } from "react";
import { useLibrary, getAvatarUrl, ThemeMode } from "@/context/LibraryContext";
import { usePlayer, EQ_FREQUENCIES, EQ_PRESETS } from "@/context/PlayerContext";
import { useDialog } from "@/context/DialogContext";
import { usePwa } from "@/context/PwaContext";
import { SITE_CONFIG } from "@/lib/config";
import Icon from "@/lib/icons";
import DeveloperCredit from "@/components/DeveloperCredit";

const QUALITY_OPTIONS = [
  { label: "Data Saver", sub: "96 kbps", v: "96kbps" as const },
  { label: "Standard", sub: "160 kbps", v: "160kbps" as const },
  { label: "High Quality", sub: "320 kbps", v: "320kbps" as const },
];

const ACCENT_COLORS = [
  "#8B5CF6", // Violet default
  "#155EEF", // Royal Blue (Light Mode Accent)
  "#EC4899", // Pink
  "#3B82F6", // Blue
  "#10B981", // Emerald
  "#F59E0B", // Amber
  "#EF4444", // Red/Rose
  "#6366F1", // Indigo
  "#14B8A6", // Teal
];

const THEME_OPTIONS: { value: ThemeMode; label: string; sub: string; icon: string }[] = [
  { value: "light", label: "Light", sub: "Day mode", icon: "sun" },
  { value: "dark", label: "Dark", sub: "Night mode", icon: "moon" },
  { value: "system", label: "System", sub: "Auto", icon: "monitor" },
];

const formatFreq = (freq: number) => (freq >= 1000 ? `${freq / 1000}k` : `${freq}`);

export default function SettingsPage() {
  const lib = useLibrary();
  const player = usePlayer();
  const dialog = useDialog();
  const pwa = usePwa();

  const [nameInput, setNameInput] = useState(lib.profile.name);
  const [nameSaved, setNameSaved] = useState(false);

  const handleSaveName = () => {
    if (nameInput.trim()) {
      lib.setProfileName(nameInput.trim());
      setNameSaved(true);
      setTimeout(() => setNameSaved(false), 2000);
    }
  };

  const handleClearLibrary = async () => {
    const ok = await dialog.confirm("Clear library?", {
      message: "Favorites, playlists and history will be removed.",
      okLabel: "Clear",
      danger: true,
    });
    if (ok) {
      lib.clearData();
    }
  };

  const currentGains = lib.settings.eq?.gains || [0, 0, 0, 0, 0];
  const activePreset = lib.settings.eq?.preset || "Flat";

  return (
    <div className="pt-4 max-w-2xl mx-auto pb-10 space-y-6">
      <h1 className="font-display font-bold text-2xl text-white">Settings</h1>

      {/* Website-Only Install App Card */}
      {pwa.ready && !pwa.isInstalled && (
        <div className="bg-white/[.03] border border-white/[.07] rounded-2xl p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-accent/15 text-accent2 grid place-items-center shrink-0 ring-1 ring-accent/20">
              <Icon name="download" size={19} />
            </span>
            <div className="min-w-0">
              <h3 className="font-display font-bold text-base text-white">Install App</h3>
              <p className="text-xs text-white/50 truncate">
                Install Chill Music on your device for instant access
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={pwa.triggerInstall}
            className="shrink-0 accent-bg text-white text-xs font-bold px-4 py-2.5 rounded-full hover:scale-105 active:scale-95 transition shadow-md shadow-accent/25"
          >
            Install Now
          </button>
        </div>
      )}

      {/* Profile Card */}
      <div className="relative overflow-hidden bg-gradient-to-br from-accent/25 via-accent/5 to-white/[.02] border border-white/[.08] rounded-2xl p-5 sm:p-6">
        <span
          className="absolute -right-8 -top-10 w-40 h-40 rounded-full bg-accent/20 blur-3xl pointer-events-none"
          aria-hidden="true"
        />
        <div className="relative flex flex-col sm:flex-row items-center gap-5">
          <div className="relative w-20 h-20 shrink-0">
            <img
              src={getAvatarUrl(lib.profile.seed)}
              alt=""
              className="w-full h-full rounded-full object-cover bg-white/5 ring-2 ring-white/10"
            />
            <button
              onClick={lib.shuffleAvatar}
              className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full accent-bg text-white grid place-items-center shadow-lg hover:scale-110 transition"
              title="Shuffle avatar"
            >
              <Icon name="shuffle" size={14} />
            </button>
          </div>

          <div className="flex-1 w-full text-center sm:text-left">
            <div className="text-xs font-semibold uppercase tracking-wider text-white/50 mb-1">
              Your Profile
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={nameInput}
                onChange={(e) => {
                  setNameInput(e.target.value);
                  setNameSaved(false);
                }}
                maxLength={24}
                className="flex-1 bg-white/[.06] border border-white/10 rounded-xl px-3.5 py-2 text-sm text-white font-semibold outline-none focus:border-accent"
              />
              <button
                onClick={handleSaveName}
                disabled={!nameInput.trim()}
                className="accent-bg text-white text-xs font-bold px-4 py-2 rounded-xl transition hover:scale-105 disabled:opacity-40"
              >
                {nameSaved ? "Saved!" : "Save"}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Audio Quality */}
      <div className="bg-white/[.03] border border-white/[.07] rounded-2xl p-5">
        <div className="flex items-center gap-3 mb-4">
          <span className="w-10 h-10 rounded-xl bg-accent/15 text-accent2 grid place-items-center shrink-0 ring-1 ring-accent/20">
            <Icon name="album" size={19} />
          </span>
          <div>
            <h3 className="font-display font-bold text-base text-white">Audio Quality</h3>
            <p className="text-xs text-white/50">Higher quality uses more data</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {QUALITY_OPTIONS.map((opt) => {
            const isSel = lib.settings.quality === opt.v;
            return (
              <button
                key={opt.v}
                onClick={() => lib.setSettings({ quality: opt.v })}
                className={`relative rounded-xl border px-3.5 py-3 text-left transition ${
                  isSel
                    ? "border-accent bg-accent/15"
                    : "border-white/10 bg-white/[.04] hover:bg-white/[.07]"
                }`}
              >
                {isSel && (
                  <span className="absolute top-2.5 right-2.5 w-4 h-4 rounded-full accent-bg text-white grid place-items-center">
                    <Icon name="check" size={11} strokeWidth={3} />
                  </span>
                )}
                <div className="font-semibold text-sm text-white">{opt.label}</div>
                <div className="text-xs text-white/50 mt-0.5">{opt.sub}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Autoplay */}
      <div className="bg-white/[.03] border border-white/[.07] rounded-2xl p-5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl bg-accent/15 text-accent2 grid place-items-center shrink-0 ring-1 ring-accent/20">
            <Icon name="play" size={18} fill="currentColor" />
          </span>
          <div>
            <h3 className="font-display font-bold text-base text-white">Autoplay</h3>
            <p className="text-xs text-white/50">Keep playing similar songs automatically</p>
          </div>
        </div>

        <button
          onClick={() => lib.setSettings({ autoplay: !lib.settings.autoplay })}
          className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
            lib.settings.autoplay ? "accent-bg" : "bg-white/15"
          }`}
        >
          <span
            className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow-md transition-transform ${
              lib.settings.autoplay ? "translate-x-5" : "translate-x-0"
            }`}
          />
        </button>
      </div>

      {/* Theme Mode & Accent Color */}
      <div className="bg-white/[.03] border border-white/[.07] rounded-2xl p-5 space-y-5">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl bg-accent/15 text-accent2 grid place-items-center shrink-0 ring-1 ring-accent/20">
            <Icon name={lib.resolvedTheme === "dark" ? "moon" : "sun"} size={19} />
          </span>
          <div>
            <h3 className="font-display font-bold text-base text-white">Appearance</h3>
            <p className="text-xs text-white/50">Choose Light, Dark, or System theme & accent colour</p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {THEME_OPTIONS.map((opt) => {
            const active = (lib.settings.theme || "dark") === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => lib.setSettings({ theme: opt.value })}
                className={`relative flex flex-col items-center justify-center gap-1.5 rounded-xl border px-3 py-3 transition ${
                  active
                    ? "border-accent bg-accent/15 text-white"
                    : "border-white/10 bg-white/[.04] hover:bg-white/[.07] text-white/70"
                }`}
              >
                <Icon name={opt.icon} size={18} className={active ? "text-accent2" : ""} />
                <div className="font-semibold text-xs sm:text-sm">{opt.label}</div>
                <div className="text-[11px] text-white/45">{opt.sub}</div>
              </button>
            );
          })}
        </div>

        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-white/45 mb-2.5">
            Accent Colour
          </div>
          <div className="flex flex-wrap gap-3">
          {ACCENT_COLORS.map((col) => {
            const isSel = lib.settings.accent.toLowerCase() === col.toLowerCase();
            return (
              <button
                key={col}
                onClick={() => lib.setSettings({ accent: col })}
                style={{ background: col }}
                title={col}
                className="w-10 h-10 rounded-full grid place-items-center text-white transition hover:scale-110 shadow-lg shadow-black/40"
              >
                {isSel && <Icon name="check" size={18} strokeWidth={3} />}
              </button>
            );
          })}
          </div>
        </div>
      </div>

      {/* Equalizer Quick Preview */}
      <div className="bg-white/[.03] border border-white/[.07] rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-accent/15 text-accent2 grid place-items-center shrink-0 ring-1 ring-accent/20">
              <Icon name="trendup" size={19} />
            </span>
            <div>
              <h3 className="font-display font-bold text-base text-white">Equalizer</h3>
              <p className="text-xs text-white/50">Preset: {activePreset}</p>
            </div>
          </div>
          <button
            onClick={() => player.applyEqGains(EQ_PRESETS.Flat, "Flat")}
            className="text-xs font-semibold text-white/45 hover:text-white transition flex items-center gap-1.5"
          >
            <Icon name="repeat" size={13} /> Reset
          </button>
        </div>

        <div className="flex flex-wrap gap-2 mb-4">
          {Object.keys(EQ_PRESETS).map((p) => (
            <button
              key={p}
              onClick={() => player.applyEqGains(EQ_PRESETS[p], p)}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition ${
                activePreset === p
                  ? "accent-bg text-white shadow-md shadow-accent/20"
                  : "bg-white/[.06] text-white/60 hover:bg-white/[.12]"
              }`}
            >
              {p}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-5 gap-2 pt-2 text-center">
          {EQ_FREQUENCIES.map((freq, i) => {
            const gain = currentGains[i] ?? 0;
            return (
              <div key={freq} className="flex flex-col items-center">
                <span className="text-[11px] font-bold tabular-nums text-accent2">
                  {gain > 0 ? `+${gain}` : gain}dB
                </span>
                <span className="text-[10px] text-white/45 mt-1 font-medium">
                  {formatFreq(freq)}Hz
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Clear Library */}
      <div className="bg-white/[.03] border border-white/[.07] rounded-2xl p-5 flex items-center justify-between">
        <div>
          <h3 className="font-display font-bold text-base text-white">Library Data</h3>
          <p className="text-xs text-white/50">Clear your liked songs, playlists, and history</p>
        </div>
        <button
          onClick={handleClearLibrary}
          className="text-xs font-bold px-4 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-400 transition flex items-center gap-1.5"
        >
          <Icon name="trash" size={14} /> Clear library
        </button>
      </div>

      {/* Clean Brand About Section */}
      <div className="bg-white/[.03] border border-white/[.07] rounded-2xl p-5">
        <div className="flex items-center gap-3 mb-2">
          <span className="w-10 h-10 rounded-xl bg-accent/15 text-accent2 grid place-items-center shrink-0 ring-1 ring-accent/20">
            <Icon name="user" size={19} />
          </span>
          <div>
            <h3 className="font-display font-bold text-base text-white">About</h3>
            <p className="text-xs text-white/50">{SITE_CONFIG.name} · {SITE_CONFIG.tagline}</p>
          </div>
        </div>
        <p className="text-sm text-white/60 mt-3 leading-relaxed">
          High-fidelity music streaming application with customized playlists, audio equalization, sleep timer, and synchronous Listen Together rooms.
        </p>
        <div className="text-white/35 text-xs mt-4">
          {SITE_CONFIG.name} · © {new Date().getFullYear()}
        </div>
      </div>

      {/* About Developer */}
      <DeveloperCredit variant="card" />
    </div>
  );
}
