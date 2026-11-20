"use client";

import React, { useState } from "react";
import { createPortal } from "react-dom";
import { useRoom } from "@/context/RoomContext";
import { getAvatarUrl } from "@/context/LibraryContext";
import Icon from "@/lib/icons";

interface ListenTogetherModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ListenTogetherModal: React.FC<ListenTogetherModalProps> = ({ isOpen, onClose }) => {
  const room = useRoom();
  const [tab, setTab] = useState<"create" | "join">("create");

  const [createName, setCreateName] = useState("");
  const [createPw, setCreatePw] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [joinPw, setJoinPw] = useState("");

  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!isOpen || typeof document === "undefined") return null;

  const handleCreate = async () => {
    setLoading(true);
    await room.createRoom({ roomName: createName, password: createPw });
    setLoading(false);
  };

  const handleJoin = async () => {
    if (!joinCode.trim()) return;
    setLoading(true);
    const res = await room.joinRoom(joinCode, joinPw);
    setLoading(false);
    if (!res.error) {
      onClose();
    }
  };

  const handleCopy = () => {
    room.copyLink();
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 backdrop-blur-md p-4 animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-[#14141e] border border-white/10 rounded-2xl shadow-2xl p-6 animate-slide-up"
      >
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-accent/20 text-accent2 grid place-items-center">
              <Icon name="wifi" size={18} />
            </span>
            <h3 className="font-display font-bold text-lg text-white">Listen Together</h3>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 grid place-items-center rounded-full bg-white/[.06] text-white/60 hover:text-white"
          >
            <Icon name="close" size={16} />
          </button>
        </div>

        {room.inRoom ? (
          <div className="space-y-5">
            <div className="p-4 rounded-xl bg-white/[.04] border border-white/[.08] text-center">
              <div className="text-xs uppercase tracking-wider text-white/40 font-semibold mb-1">
                Room Code
              </div>
              <div className="font-display font-extrabold text-3xl tracking-widest text-accent2 select-all">
                {room.code}
              </div>
              {room.roomName && (
                <div className="text-sm font-semibold text-white/80 mt-1">{room.roomName}</div>
              )}
            </div>

            <div className="flex gap-2.5">
              <button
                onClick={handleCopy}
                className="flex-1 accent-bg text-white font-bold py-2.5 rounded-xl flex items-center justify-center gap-2 hover:scale-[1.02] transition shadow-lg shadow-accent/30 text-sm"
              >
                <Icon name={copied ? "check" : "copy"} size={16} />
                {copied ? "Link Copied!" : "Invite Friends"}
              </button>
              <button
                onClick={room.leaveRoom}
                className="px-4 py-2.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-400 font-bold text-sm transition"
              >
                Leave
              </button>
            </div>

            <div>
              <div className="text-xs font-semibold text-white/50 mb-2">
                Listening Now ({room.count})
              </div>
              <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto">
                {room.members.map((m, idx) => (
                  <div
                    key={m.key || idx}
                    className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white/[.06] border border-white/[.06] text-xs font-medium text-white/90"
                  >
                    <img
                      src={getAvatarUrl(m.seed || "anon")}
                      alt=""
                      className="w-5 h-5 rounded-full object-cover"
                    />
                    <span>{m.name || "Listener"}</span>
                    {m.id === room.myId && <span className="text-[10px] text-accent2">(You)</span>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div>
            {/* Tabs */}
            <div className="flex rounded-xl bg-white/[.06] p-1 mb-5">
              <button
                onClick={() => setTab("create")}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition ${
                  tab === "create" ? "accent-bg text-white shadow-md shadow-accent/20" : "text-white/60 hover:text-white"
                }`}
              >
                Create Room
              </button>
              <button
                onClick={() => setTab("join")}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition ${
                  tab === "join" ? "accent-bg text-white shadow-md shadow-accent/20" : "text-white/60 hover:text-white"
                }`}
              >
                Join Room
              </button>
            </div>

            {room.error && (
              <div className="mb-4 text-xs text-red-400 bg-red-500/10 border border-red-500/20 p-2.5 rounded-xl">
                {room.error}
              </div>
            )}

            {tab === "create" ? (
              <div className="space-y-3.5">
                <div>
                  <label className="text-xs text-white/50 block mb-1">Room name (optional)</label>
                  <input
                    type="text"
                    value={createName}
                    onChange={(e) => setCreateName(e.target.value)}
                    placeholder="e.g. Chill Session"
                    className="w-full bg-white/[.06] border border-white/10 rounded-xl px-3.5 py-2 text-sm text-white placeholder-white/30 outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="text-xs text-white/50 block mb-1">Password (optional)</label>
                  <input
                    type="password"
                    value={createPw}
                    onChange={(e) => setCreatePw(e.target.value)}
                    placeholder="Leave blank for public room"
                    className="w-full bg-white/[.06] border border-white/10 rounded-xl px-3.5 py-2 text-sm text-white placeholder-white/30 outline-none focus:border-accent"
                  />
                </div>
                <button
                  onClick={handleCreate}
                  disabled={loading}
                  className="w-full mt-2 accent-bg text-white font-bold py-2.5 rounded-xl hover:scale-[1.02] transition shadow-lg shadow-accent/30 text-sm disabled:opacity-50"
                >
                  {loading ? "Creating…" : "Start Listening Together"}
                </button>
              </div>
            ) : (
              <div className="space-y-3.5">
                <div>
                  <label className="text-xs text-white/50 block mb-1">Room Code</label>
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value)}
                    placeholder="e.g. CHILL-49XY"
                    className="w-full uppercase tracking-wider bg-white/[.06] border border-white/10 rounded-xl px-3.5 py-2 text-sm text-white placeholder-white/30 outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="text-xs text-white/50 block mb-1">Password (if locked)</label>
                  <input
                    type="password"
                    value={joinPw}
                    onChange={(e) => setJoinPw(e.target.value)}
                    placeholder="Room password"
                    className="w-full bg-white/[.06] border border-white/10 rounded-xl px-3.5 py-2 text-sm text-white placeholder-white/30 outline-none focus:border-accent"
                  />
                </div>
                <button
                  onClick={handleJoin}
                  disabled={loading || !joinCode.trim()}
                  className="w-full mt-2 accent-bg text-white font-bold py-2.5 rounded-xl hover:scale-[1.02] transition shadow-lg shadow-accent/30 text-sm disabled:opacity-50"
                >
                  {loading ? "Joining…" : "Join Room"}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};

export default ListenTogetherModal;
