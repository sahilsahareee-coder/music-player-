"use client";

import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  useRoom,
  RoomVisibility,
  ControlMode,
  SharedPlaylistItem,
} from "@/context/RoomContext";
import { usePlayer } from "@/context/PlayerContext";
import { useLibrary, getAvatarUrl, CustomPlaylist } from "@/context/LibraryContext";
import { useToast } from "@/context/ToastContext";
import { api, Song, getImage, formatTime } from "@/lib/api";
import { extractArray, normalizeSong, decodeHtmlEntities } from "@/lib/search";
import {
  downloadPlaylistJsonFile,
  parseAndValidatePlaylistJson,
  sharePlaylistNativeOrCopy,
  formatPlaylistDetailsText,
} from "@/lib/playlistShare";
import Icon from "@/lib/icons";

interface ListenTogetherModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ListenTogetherModal: React.FC<ListenTogetherModalProps> = ({
  isOpen,
  onClose,
}) => {
  const room = useRoom();
  const player = usePlayer();
  const library = useLibrary();
  const toast = useToast();

  const [tab, setTab] = useState<"local-create" | "local-join" | "p2p">("local-create");
  const [roomTab, setRoomTab] = useState<"queue" | "playlists" | "people" | "settings">(
    "queue"
  );

  // Local Room Create form
  const [createName, setCreateName] = useState("");
  const [createVis, setCreateVis] = useState<RoomVisibility>("public");
  const [createCtrl, setCreateCtrl] = useState<ControlMode>("everyone");
  const [createAllowQ, setCreateAllowQ] = useState(true);

  // Local Room Join form
  const [joinCode, setJoinCode] = useState("");

  // WebRTC P2P manual signaling state
  const [p2pSubTab, setP2pSubTab] = useState<"host" | "join">("host");
  const [p2pName, setP2pName] = useState("");
  const [p2pOfferInput, setP2pOfferInput] = useState("");
  const [p2pAnswerInput, setP2pAnswerInput] = useState("");

  // In-room UI state
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [sharePickerOpen, setSharePickerOpen] = useState(false);
  const [selectedPlaylist, setSelectedPlaylist] = useState<CustomPlaylist | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Quick add song to shared queue
  const [queueSearch, setQueueSearch] = useState("");
  const [queueResults, setQueueResults] = useState<Song[]>([]);
  const [searchingQueue, setSearchingQueue] = useState(false);

  useEffect(() => {
    if (isOpen && !room.inRoom && tab === "local-join") {
      room.refreshLocalRooms();
    }
  }, [isOpen, room.inRoom, tab, room.refreshLocalRooms]);

  useEffect(() => {
    if (room.notice) {
      toast.showToast(room.notice);
      room.clearNotice();
    }
  }, [room.notice, toast, room]);

  const handleCreateLocal = async () => {
    setLoading(true);
    const res = await room.createRoom({
      roomName: createName,
      visibility: createVis,
      controlMode: createCtrl,
      allowMemberQueue: createAllowQ,
    });
    setLoading(false);
    if (res.code) {
      toast.showToast(`Local Room ${res.code} created`);
    }
  };

  const handleJoinLocal = async (targetCode = joinCode) => {
    if (!targetCode.trim()) return;
    setLoading(true);
    const res = await room.joinRoom(targetCode);
    setLoading(false);
    if (!res.error) {
      toast.showToast(`Joined Local Room ${res.code}`);
    }
  };

  const handleAcceptInvite = async () => {
    setLoading(true);
    const res = await room.acceptInvite();
    setLoading(false);
    if (!res.error && res.code) {
      toast.showToast(`Joined Local Room ${res.code}`);
    }
  };

  const handleCopyRoomId = () => {
    room.copyRoomId();
    setCopiedId(true);
    toast.showToast("Room ID copied!");
    setTimeout(() => setCopiedId(false), 2000);
  };

  const handleCopyLink = () => {
    room.copyLink();
    setCopiedLink(true);
    toast.showToast("Local invite link copied!");
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleCopySignal = (text: string) => {
    if (text && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text);
      toast.showToast("Connection code copied!");
    }
  };

  const handleQueueSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!queueSearch.trim()) return;
    setSearchingQueue(true);
    try {
      const data = await api.searchSongs(queueSearch.trim(), 1, 6);
      const list = extractArray(data, "songs")
        .map(normalizeSong)
        .filter(Boolean) as Song[];
      setQueueResults(list);
    } catch {
      setQueueResults([]);
    }
    setSearchingQueue(false);
  };

  const handleSharePlaylistToRoom = (pl: CustomPlaylist) => {
    room.sharePlaylistToRoom(pl);
    toast.showToast(`Shared "${pl.name}" to the room`);
    setSharePickerOpen(false);
    setSelectedPlaylist(null);
    setRoomTab("playlists");
  };

  const handleNativeSharePlaylist = async (pl: CustomPlaylist) => {
    const result = await sharePlaylistNativeOrCopy(pl);
    if (result === "shared") toast.showToast("Playlist shared!");
    else if (result === "copied") toast.showToast("Playlist details copied to clipboard!");
    else if (result === "failed") toast.showToast("Could not share playlist");
  };

  const handleCopyPlaylistDetails = (pl: CustomPlaylist) => {
    const text = formatPlaylistDetailsText(pl);
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text);
      toast.showToast("Playlist details copied!");
    }
  };

  const handleImportJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    try {
      const text = await file.text();
      const res = parseAndValidatePlaylistJson(text);
      if ("error" in res) {
        setImportError(res.error);
        return;
      }
      library.importPlaylist(res.name, res.tracks);
      toast.showToast(`Imported "${res.name}" (${res.tracks.length} tracks)`);
      if (room.inRoom) {
        room.sharePlaylistToRoom({
          id: `imp_${Date.now()}`,
          name: res.name,
          songs: res.tracks,
        });
      }
    } catch {
      setImportError("Failed to read playlist file.");
    }
  };

  const handleSaveSharedPlaylist = (item: SharedPlaylistItem) => {
    room.importSharedPlaylist(item);
    toast.showToast(`Saved "${item.name}" to your library`);
  };

  const handleQueueSharedPlaylist = (item: SharedPlaylistItem) => {
    const added = room.addSharedPlaylistToQueue(item);
    toast.showToast(
      added > 0
        ? `Added ${added} track${added === 1 ? "" : "s"} to shared queue`
        : "All tracks are already in the queue"
    );
  };

  if (typeof document === "undefined") return null;

  // Pending Local Room Invite Prompt
  if (room.pendingInvite && !room.inRoom) {
    return createPortal(
      <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/75 backdrop-blur-md p-4 animate-fade-in">
        <div className="w-full max-w-md bg-[#14141e] border border-white/10 rounded-2xl shadow-2xl p-6 animate-slide-up">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-accent/20 text-accent2 grid place-items-center">
                <Icon name="wifi" size={18} />
              </span>
              <div>
                <h3 className="font-display font-bold text-lg text-white">
                  Local Listening Room
                </h3>
                <p className="text-xs text-white/50">Code: {room.pendingInvite.code}</p>
              </div>
            </div>
            <button
              onClick={room.dismissInvite}
              className="w-8 h-8 grid place-items-center rounded-full bg-white/[.06] text-white/60 hover:text-white"
            >
              <Icon name="close" size={16} />
            </button>
          </div>

          <p className="text-xs text-white/60 mb-5">
            Join this Local Listening Room to synchronize playback across tabs in this browser.
          </p>

          <div className="flex gap-2.5">
            <button
              onClick={room.dismissInvite}
              className="px-4 py-2.5 rounded-xl bg-white/[.06] hover:bg-white/[.12] text-white/75 text-sm font-semibold transition"
            >
              Dismiss
            </button>
            <button
              onClick={handleAcceptInvite}
              disabled={loading}
              className="flex-1 accent-bg text-white font-bold py-2.5 rounded-xl text-sm shadow-lg shadow-accent/30 hover:scale-[1.01] transition"
            >
              {loading ? "Joining…" : "Join Local Room"}
            </button>
          </div>
        </div>
      </div>,
      document.body
    );
  }

  if (!isOpen) return null;

  const song = player.current;
  const progressPercent = player.duration
    ? Math.min(100, Math.max(0, (player.progress / player.duration) * 100))
    : 0;

  const availablePlaylists: CustomPlaylist[] = [
    ...(library.favorites.length > 0
      ? [{ id: "liked_songs", name: "Liked Songs", songs: library.favorites }]
      : []),
    ...library.playlists,
  ];

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 backdrop-blur-md p-2 sm:p-4 animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full bg-[#14141e] border border-white/10 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-slide-up ${
          room.inRoom ? "max-w-3xl" : "max-w-lg"
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[.08] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-accent/20 text-accent2 grid place-items-center shrink-0">
              <Icon name="wifi" size={18} />
            </span>
            <div className="min-w-0">
              <h3 className="font-display font-bold text-base sm:text-lg text-white truncate">
                {room.inRoom ? room.roomName || "Listening Room" : "Listen Together"}
              </h3>
              {room.inRoom ? (
                <div className="flex flex-wrap items-center gap-2 text-xs text-white/50">
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 font-semibold text-[10px]">
                    {room.roomMode === "p2p"
                      ? `P2P WebRTC • ${room.p2pStatus}`
                      : "Local Listening Room"}
                  </span>
                  <span className="font-mono font-bold text-accent2">{room.code}</span>
                  <span className="capitalize">• {room.visibility}</span>
                </div>
              ) : (
                <p className="text-[11px] text-white/45">
                  Local tab sync &amp; manual WebRTC Peer-to-Peer
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {room.inRoom && (
              <>
                <button
                  type="button"
                  onClick={handleCopyRoomId}
                  className="px-2.5 py-1.5 rounded-full bg-white/[.06] hover:bg-white/[.12] text-white/80 text-xs font-semibold transition"
                  title="Copy Room ID"
                >
                  {copiedId ? "ID Copied" : "Copy ID"}
                </button>
                {room.roomMode === "local" && (
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full accent-bg text-white text-xs font-bold shadow-md shadow-accent/25 transition"
                  >
                    <Icon name={copiedLink ? "check" : "copy"} size={13} />
                    <span>{copiedLink ? "Copied" : "Copy Link"}</span>
                  </button>
                )}
              </>
            )}
            <button
              onClick={onClose}
              className="w-8 h-8 grid place-items-center rounded-full bg-white/[.06] text-white/60 hover:text-white"
              aria-label="Close"
            >
              <Icon name="close" size={16} />
            </button>
          </div>
        </div>

        {/* Hidden file input for JSON playlist import */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleImportJsonFile}
          className="hidden"
        />

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {room.inRoom ? (
            <>
              {/* Autoplay Restriction Banner */}
              {player.autoplayBlocked && (
                <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-between gap-3">
                  <div className="text-xs text-amber-200">
                    Browser paused autoplay. Tap to sync and start listening.
                  </div>
                  <button
                    type="button"
                    onClick={player.resumeBlockedPlayback}
                    className="shrink-0 px-3.5 py-1.5 rounded-lg accent-bg text-white text-xs font-bold shadow"
                  >
                    Tap to start listening
                  </button>
                </div>
              )}

              {/* Now Playing Sync Card */}
              <div className="p-4 rounded-2xl bg-white/[.04] border border-white/[.08] space-y-3.5">
                {song ? (
                  <div className="flex items-center gap-3.5">
                    <img
                      src={getImage(song, "150x150")}
                      alt=""
                      className="w-14 h-14 rounded-xl object-cover shadow-md shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] uppercase tracking-wider font-bold text-accent2">
                        Now Playing
                      </div>
                      <div className="font-display font-bold text-sm sm:text-base text-white truncate">
                        {decodeHtmlEntities(song.name)}
                      </div>
                      <div className="text-xs text-white/55 truncate">
                        {decodeHtmlEntities(song.primaryArtists || song.album?.name || "")}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={!room.canControlPlayback}
                        onClick={player.prev}
                        className="w-8 h-8 rounded-full bg-white/[.06] grid place-items-center text-white/80 hover:text-white disabled:opacity-35"
                        title="Previous"
                      >
                        <Icon name="prev" size={15} fill="currentColor" />
                      </button>
                      <button
                        type="button"
                        disabled={!room.canControlPlayback}
                        onClick={player.togglePlay}
                        className="w-10 h-10 rounded-full accent-bg text-white grid place-items-center shadow-md disabled:opacity-45"
                        title={player.playing ? "Pause" : "Play"}
                      >
                        <Icon
                          name={player.playing ? "pause" : "play"}
                          size={17}
                          fill="currentColor"
                        />
                      </button>
                      <button
                        type="button"
                        disabled={!room.canControlPlayback}
                        onClick={player.next}
                        className="w-8 h-8 rounded-full bg-white/[.06] grid place-items-center text-white/80 hover:text-white disabled:opacity-35"
                        title="Next"
                      >
                        <Icon name="nextt" size={15} fill="currentColor" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-white/50 py-2 text-center">
                    No track playing yet. Play any song to sync across connected sessions!
                  </div>
                )}

                {song && (
                  <div className="flex items-center gap-2.5 text-[11px] text-white/50 tabular-nums">
                    <span className="w-8 text-right">{formatTime(player.progress)}</span>
                    <div className="relative flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
                      <div
                        className="h-full accent-bg rounded-full"
                        style={{ width: `${progressPercent}%` }}
                      />
                      {room.canControlPlayback && (
                        <input
                          type="range"
                          min="0"
                          max={player.duration || 100}
                          step="0.5"
                          value={player.progress}
                          onChange={(e) => player.seek(Number(e.target.value))}
                          className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                        />
                      )}
                    </div>
                    <span className="w-8">{formatTime(player.duration)}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/[.06] text-[11px] text-white/45">
                  <span>
                    {room.roomMode === "local"
                      ? "Syncing tabs on this browser via BroadcastChannel"
                      : `WebRTC DataChannel (${room.p2pStatus})`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSharePickerOpen(true)}
                    className="px-2.5 py-1 rounded-lg bg-white/[.06] hover:bg-white/[.12] text-white/85 font-semibold transition"
                  >
                    Share Playlist
                  </button>
                </div>
              </div>

              {/* Room Sub-Tabs */}
              <div className="flex gap-1.5 rounded-xl bg-white/[.05] p-1">
                {(
                  [
                    { id: "queue", label: `Queue (${player.queue.length})` },
                    { id: "playlists", label: `Playlists (${room.sharedPlaylists.length})` },
                    { id: "people", label: `Participants (${room.count})` },
                    ...(room.isHost && room.roomMode === "local"
                      ? [{ id: "settings" as const, label: "Host Controls" }]
                      : []),
                  ] satisfies Array<{
                    id: "queue" | "playlists" | "people" | "settings";
                    label: string;
                  }>
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setRoomTab(t.id)}
                    className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-bold transition ${
                      roomTab === t.id
                        ? "accent-bg text-white shadow"
                        : "text-white/60 hover:text-white"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* Tab: Shared Queue */}
              {roomTab === "queue" && (
                <div className="space-y-3">
                  {room.canModifyQueue && (
                    <form onSubmit={handleQueueSearch} className="flex gap-2">
                      <input
                        type="text"
                        value={queueSearch}
                        onChange={(e) => setQueueSearch(e.target.value)}
                        placeholder="Search a song to add to shared queue…"
                        className="flex-1 bg-white/[.06] border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white outline-none focus:border-accent"
                      />
                      <button
                        type="submit"
                        disabled={searchingQueue}
                        className="px-3.5 py-2 rounded-xl accent-bg text-white text-xs font-bold"
                      >
                        {searchingQueue ? "…" : "Search"}
                      </button>
                    </form>
                  )}

                  {queueResults.length > 0 && (
                    <div className="p-2.5 rounded-xl bg-white/[.04] border border-white/[.08] space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] text-white/45 px-1">
                        <span>Search Results</span>
                        <button
                          type="button"
                          onClick={() => setQueueResults([])}
                          className="hover:text-white"
                        >
                          Clear
                        </button>
                      </div>
                      {queueResults.map((s) => (
                        <div
                          key={s.id}
                          className="flex items-center gap-2.5 p-1.5 rounded-lg hover:bg-white/[.06]"
                        >
                          <img
                            src={getImage(s, "150x150")}
                            alt=""
                            className="w-8 h-8 rounded object-cover"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-white truncate">
                              {s.name}
                            </div>
                            <div className="text-[11px] text-white/50 truncate">
                              {s.primaryArtists}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              room.addTrackToRoomQueue(s);
                              toast.showToast(`Added "${s.name}" to queue`);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-white/[.08] hover:bg-white/[.15] text-xs font-bold text-white"
                          >
                            + Add
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="space-y-1 max-h-56 overflow-y-auto">
                    {player.queue.length === 0 ? (
                      <div className="text-xs text-white/45 text-center py-6">
                        Shared queue is empty.
                      </div>
                    ) : (
                      player.queue.map((qSong, idx) => {
                        const isCur = idx === player.index;
                        return (
                          <div
                            key={`${qSong.id}-${idx}`}
                            className={`flex items-center gap-3 p-2 rounded-xl transition ${
                              isCur
                                ? "bg-accent/15 border border-accent/30"
                                : "hover:bg-white/[.05]"
                            }`}
                          >
                            <img
                              src={getImage(qSong, "150x150")}
                              alt=""
                              className="w-9 h-9 rounded-lg object-cover shrink-0"
                            />
                            <div
                              onClick={() => {
                                if (room.canControlPlayback) {
                                  player.playList(player.queue, idx);
                                }
                              }}
                              className={`min-w-0 flex-1 ${
                                room.canControlPlayback ? "cursor-pointer" : ""
                              }`}
                            >
                              <div className="text-xs font-semibold text-white truncate">
                                {decodeHtmlEntities(qSong.name)}
                              </div>
                              <div className="text-[11px] text-white/50 truncate">
                                {decodeHtmlEntities(qSong.primaryArtists || "")}
                              </div>
                            </div>
                            {room.canControlPlayback && (
                              <button
                                type="button"
                                onClick={() => player.removeFromQueue(idx)}
                                className="p-1.5 text-white/40 hover:text-red-400"
                                title="Remove"
                              >
                                <Icon name="close" size={14} />
                              </button>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {/* Tab: Shared Playlists & JSON Export/Import */}
              {roomTab === "playlists" && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-white/55">
                      Share playlists locally or export/import JSON files
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="px-3 py-1.5 rounded-lg bg-white/[.08] hover:bg-white/[.15] text-white text-xs font-semibold"
                      >
                        Import JSON
                      </button>
                      <button
                        type="button"
                        onClick={() => setSharePickerOpen(true)}
                        className="px-3 py-1.5 rounded-lg accent-bg text-white text-xs font-bold"
                      >
                        + Share Playlist
                      </button>
                    </div>
                  </div>

                  {importError && (
                    <div className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 p-2.5 rounded-xl">
                      {importError}
                    </div>
                  )}

                  {room.sharedPlaylists.length === 0 ? (
                    <div className="text-xs text-white/45 text-center py-6 bg-white/[.03] rounded-xl">
                      No playlists shared in this room yet.
                    </div>
                  ) : (
                    <div className="space-y-2.5 max-h-60 overflow-y-auto">
                      {room.sharedPlaylists.map((sp) => (
                        <div
                          key={sp.id}
                          className="p-3 rounded-xl bg-white/[.04] border border-white/[.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-white truncate">{sp.name}</div>
                            <div className="text-xs text-white/50">
                              Shared by {sp.sharedBy} • {sp.tracks.length} tracks
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                downloadPlaylistJsonFile({
                                  id: sp.id,
                                  name: sp.name,
                                  songs: sp.tracks,
                                })
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-white/[.08] hover:bg-white/[.15] text-xs font-semibold text-white"
                            >
                              Export JSON
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSaveSharedPlaylist(sp)}
                              className="px-2.5 py-1.5 rounded-lg bg-white/[.08] hover:bg-white/[.15] text-xs font-semibold text-white"
                            >
                              Save
                            </button>
                            {room.canModifyQueue && (
                              <button
                                type="button"
                                onClick={() => handleQueueSharedPlaylist(sp)}
                                className="px-2.5 py-1.5 rounded-lg accent-bg text-white text-xs font-bold"
                              >
                                + Queue
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Tab: Participants */}
              {roomTab === "people" && (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {room.members.map((m, idx) => {
                    const memberIsHost = m.id === room.hostId;
                    return (
                      <div
                        key={m.key || idx}
                        className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-white/[.04] border border-white/[.06]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src={getAvatarUrl(m.seed || "anon")}
                            alt=""
                            className="w-8 h-8 rounded-full object-cover bg-white/5"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-white truncate">
                              <span>{m.name || "Listener"}</span>
                              {m.id === room.myId && (
                                <span className="text-[10px] text-accent2">(You)</span>
                              )}
                              {memberIsHost && (
                                <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300">
                                  <Icon name="crown" size={10} />
                                  Host
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Tab: Host Controls */}
              {roomTab === "settings" && room.isHost && (
                <div className="space-y-3 p-4 rounded-xl bg-white/[.04] border border-white/[.08]">
                  <div>
                    <div className="text-xs font-bold text-white mb-1.5">
                      Playback Control Permission
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {(["host-only", "everyone"] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => room.updatePermissions({ controlMode: mode })}
                          className={`py-2 px-3 rounded-xl text-xs font-bold border transition ${
                            room.controlMode === mode
                              ? "border-accent bg-accent/20 text-white"
                              : "border-white/10 bg-white/[.04] text-white/60"
                          }`}
                        >
                          {mode === "host-only" ? "Host Only" : "Everyone Can Control"}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-white/[.06]">
                    <div>
                      <div className="text-xs font-bold text-white">Shared Queue Access</div>
                      <div className="text-[11px] text-white/50">
                        Allow connected tabs to add songs to queue
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        room.updatePermissions({ allowMemberQueue: !room.allowMemberQueue })
                      }
                      className={`relative w-11 h-6 rounded-full transition-colors ${
                        room.allowMemberQueue ? "accent-bg" : "bg-white/15"
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                          room.allowMemberQueue ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>
                </div>
              )}

              {/* Footer Leave / End Room */}
              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-white/[.08]">
                <button
                  type="button"
                  onClick={room.leaveRoom}
                  className="px-4 py-2 rounded-xl bg-white/[.06] hover:bg-white/[.12] text-white/80 text-xs font-bold transition"
                >
                  Leave Room
                </button>
                {room.isHost && (
                  <button
                    type="button"
                    onClick={room.endRoom}
                    className="px-4 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-400 text-xs font-bold transition"
                  >
                    End Room
                  </button>
                )}
              </div>

              {/* Share Playlist Picker Sub-Panel */}
              {sharePickerOpen && (
                <div className="p-4 rounded-2xl bg-[#0e0e16] border border-white/15 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-display font-bold text-sm text-white">
                      Share or Export Playlist
                    </h4>
                    <button
                      type="button"
                      onClick={() => {
                        setSharePickerOpen(false);
                        setSelectedPlaylist(null);
                      }}
                      className="text-xs text-white/50 hover:text-white"
                    >
                      Cancel
                    </button>
                  </div>

                  {availablePlaylists.length === 0 ? (
                    <p className="text-xs text-white/50 py-3">
                      You don&apos;t have any playlists or liked songs yet.
                    </p>
                  ) : selectedPlaylist ? (
                    <div className="space-y-3">
                      <div className="p-3 rounded-xl bg-white/[.04] border border-white/[.08]">
                        <div className="font-bold text-sm text-white">{selectedPlaylist.name}</div>
                        <div className="text-xs text-white/50">
                          {selectedPlaylist.songs.length} tracks • No server upload
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => handleSharePlaylistToRoom(selectedPlaylist)}
                          className="flex-1 py-2 px-3 rounded-xl accent-bg text-white text-xs font-bold"
                        >
                          Share to Room
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadPlaylistJsonFile(selectedPlaylist)}
                          className="py-2 px-3 rounded-xl bg-white/[.08] text-white text-xs font-semibold"
                        >
                          Export JSON
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyPlaylistDetails(selectedPlaylist)}
                          className="py-2 px-3 rounded-xl bg-white/[.08] text-white text-xs font-semibold"
                        >
                          Copy Text
                        </button>
                        <button
                          type="button"
                          onClick={() => handleNativeSharePlaylist(selectedPlaylist)}
                          className="py-2 px-3 rounded-xl bg-white/[.08] text-white text-xs font-semibold"
                        >
                          Share
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto">
                      {availablePlaylists.map((pl) => (
                        <button
                          key={pl.id}
                          type="button"
                          onClick={() => setSelectedPlaylist(pl)}
                          className="w-full flex items-center justify-between p-2.5 rounded-xl bg-white/[.04] hover:bg-white/[.08] text-left transition"
                        >
                          <span className="text-xs font-bold text-white truncate">{pl.name}</span>
                          <span className="text-[11px] text-white/50">
                            {pl.songs.length} tracks
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <div>
              {/* Mode Tabs */}
              <div className="flex rounded-xl bg-white/[.06] p-1 mb-5">
                <button
                  onClick={() => {
                    setTab("local-create");
                    room.setError(null);
                  }}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition ${
                    tab === "local-create"
                      ? "accent-bg text-white shadow"
                      : "text-white/60 hover:text-white"
                  }`}
                >
                  Local Create
                </button>
                <button
                  onClick={() => {
                    setTab("local-join");
                    room.setError(null);
                  }}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition ${
                    tab === "local-join"
                      ? "accent-bg text-white shadow"
                      : "text-white/60 hover:text-white"
                  }`}
                >
                  Local Join
                </button>
                <button
                  onClick={() => {
                    setTab("p2p");
                    room.setError(null);
                  }}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition ${
                    tab === "p2p"
                      ? "accent-bg text-white shadow"
                      : "text-white/60 hover:text-white"
                  }`}
                >
                  P2P (WebRTC)
                </button>
              </div>

              {room.error && (
                <div className="mb-4 text-xs text-red-400 bg-red-500/10 border border-red-500/20 p-2.5 rounded-xl">
                  {room.error}
                </div>
              )}

              {tab === "local-create" && (
                <div className="space-y-3.5">
                  <div className="p-2.5 rounded-xl bg-white/[.04] border border-white/[.08] text-[11px] text-white/60">
                    <strong className="text-white">Local Listening Room:</strong> Syncs playback
                    across multiple tabs/windows in this browser using BroadcastChannel &amp;
                    localStorage.
                  </div>

                  <div>
                    <label className="text-xs text-white/50 block mb-1">Room Name</label>
                    <input
                      type="text"
                      value={createName}
                      onChange={(e) => setCreateName(e.target.value)}
                      placeholder="e.g. Local Chill Session"
                      className="w-full bg-white/[.06] border border-white/10 rounded-xl px-3.5 py-2 text-sm text-white outline-none focus:border-accent"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-white/50 block mb-1">
                      Visual Visibility Setting
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {(["public", "private"] as const).map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setCreateVis(v)}
                          className={`py-1.5 rounded-xl text-xs font-bold border capitalize transition ${
                            createVis === v
                              ? "border-accent bg-accent/20 text-white"
                              : "border-white/10 bg-white/[.04] text-white/60"
                          }`}
                        >
                          {v}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-white/[.04] border border-white/[.08] space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-white/70 font-semibold">Playback Control</span>
                      <select
                        value={createCtrl}
                        onChange={(e) => setCreateCtrl(e.target.value as ControlMode)}
                        className="bg-white/[.08] border border-white/10 rounded-lg px-2 py-1 text-xs text-white outline-none"
                      >
                        <option value="everyone" className="bg-[#14141e]">
                          Everyone
                        </option>
                        <option value="host-only" className="bg-[#14141e]">
                          Host Only
                        </option>
                      </select>
                    </div>
                    <label className="flex items-center justify-between text-xs cursor-pointer">
                      <span className="text-white/70 font-semibold">
                        Tabs can add to queue
                      </span>
                      <input
                        type="checkbox"
                        checked={createAllowQ}
                        onChange={(e) => setCreateAllowQ(e.target.checked)}
                        className="accent-violet-500 w-4 h-4"
                      />
                    </label>
                  </div>

                  <button
                    onClick={handleCreateLocal}
                    disabled={loading}
                    className="w-full mt-2 accent-bg text-white font-bold py-2.5 rounded-xl hover:scale-[1.02] transition shadow-lg shadow-accent/30 text-sm"
                  >
                    {loading ? "Creating…" : "Create Local Listening Room"}
                  </button>
                </div>
              )}

              {tab === "local-join" && (
                <div className="space-y-4">
                  <div className="space-y-2.5">
                    <label className="text-xs text-white/50 block">Local Room Code</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={joinCode}
                        onChange={(e) => setJoinCode(e.target.value)}
                        placeholder="e.g. CHILL-49XY"
                        className="flex-1 uppercase tracking-wider bg-white/[.06] border border-white/10 rounded-xl px-3.5 py-2 text-sm text-white outline-none focus:border-accent"
                      />
                      <button
                        type="button"
                        onClick={() => handleJoinLocal()}
                        disabled={loading || !joinCode.trim()}
                        className="px-4 rounded-xl accent-bg text-white text-xs font-bold disabled:opacity-40"
                      >
                        Join
                      </button>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-white/[.08]">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-white/45">
                        Saved Local Rooms (This Browser)
                      </span>
                      <button
                        type="button"
                        onClick={room.refreshLocalRooms}
                        className="text-xs text-accent2 hover:underline"
                      >
                        Refresh
                      </button>
                    </div>

                    {room.localRooms.length === 0 ? (
                      <p className="text-xs text-white/40 py-2">
                        No local rooms created in this browser yet.
                      </p>
                    ) : (
                      <div className="space-y-2 max-h-44 overflow-y-auto">
                        {room.localRooms.map((r) => (
                          <div
                            key={r.code}
                            className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white/[.04] border border-white/[.06]"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-white truncate">{r.name}</div>
                              <div className="text-[11px] text-white/50 truncate">
                                {r.code} • {r.visibility} • Host: {r.hostName}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleJoinLocal(r.code)}
                              className="px-3 py-1 rounded-lg accent-bg text-white text-xs font-bold shrink-0"
                            >
                              Join
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {tab === "p2p" && (
                <div className="space-y-3.5">
                  <div className="p-2.5 rounded-xl bg-white/[.04] border border-white/[.08] text-[11px] text-white/60">
                    <strong className="text-white">Peer-to-Peer Mode (WebRTC):</strong> Connects two
                    devices directly without a server. Requires manually exchanging Offer &amp;
                    Answer codes.
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setP2pSubTab("host")}
                      className={`flex-1 py-1.5 rounded-lg text-xs font-bold border ${
                        p2pSubTab === "host"
                          ? "border-accent bg-accent/20 text-white"
                          : "border-white/10 text-white/60"
                      }`}
                    >
                      1. Host P2P Room
                    </button>
                    <button
                      type="button"
                      onClick={() => setP2pSubTab("join")}
                      className={`flex-1 py-1.5 rounded-lg text-xs font-bold border ${
                        p2pSubTab === "join"
                          ? "border-accent bg-accent/20 text-white"
                          : "border-white/10 text-white/60"
                      }`}
                    >
                      2. Join via Offer
                    </button>
                  </div>

                  {p2pSubTab === "host" ? (
                    <div className="space-y-3">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={p2pName}
                          onChange={(e) => setP2pName(e.target.value)}
                          placeholder="P2P Room Name (optional)"
                          className="flex-1 bg-white/[.06] border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => room.startP2PHost(p2pName || "P2P Jam")}
                          className="px-3.5 py-2 rounded-xl accent-bg text-white text-xs font-bold"
                        >
                          Generate Offer
                        </button>
                      </div>

                      {room.p2pSignalText && room.p2pStatus === "waiting-answer" && (
                        <div className="space-y-2 p-3 rounded-xl bg-white/[.04] border border-white/[.08]">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-white">
                              Step 1: Send this Offer Code to your friend
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopySignal(room.p2pSignalText)}
                              className="text-accent2 font-semibold hover:underline"
                            >
                              Copy Offer
                            </button>
                          </div>
                          <textarea
                            readOnly
                            rows={2}
                            value={room.p2pSignalText}
                            className="w-full bg-black/20 border border-white/10 rounded-lg p-2 text-[10px] font-mono text-white/75"
                          />

                          <div className="text-xs font-bold text-white pt-1">
                            Step 2: Paste your friend&apos;s Answer Code
                          </div>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={p2pAnswerInput}
                              onChange={(e) => setP2pAnswerInput(e.target.value)}
                              placeholder="Paste Answer Code here…"
                              className="flex-1 bg-white/[.06] border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => room.completeP2PAnswer(p2pAnswerInput)}
                              disabled={!p2pAnswerInput.trim()}
                              className="px-3 py-1.5 rounded-lg accent-bg text-white text-xs font-bold disabled:opacity-40"
                            >
                              Connect
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div>
                        <label className="text-xs text-white/50 block mb-1">
                          Step 1: Paste Host&apos;s Offer Code
                        </label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={p2pOfferInput}
                            onChange={(e) => setP2pOfferInput(e.target.value)}
                            placeholder="Paste Offer Code here…"
                            className="flex-1 bg-white/[.06] border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => room.joinP2PWithOffer(p2pOfferInput)}
                            disabled={!p2pOfferInput.trim()}
                            className="px-3.5 py-2 rounded-xl accent-bg text-white text-xs font-bold disabled:opacity-40"
                          >
                            Create Answer
                          </button>
                        </div>
                      </div>

                      {room.p2pSignalText && room.p2pStatus === "connecting" && (
                        <div className="space-y-2 p-3 rounded-xl bg-white/[.04] border border-white/[.08]">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-white">
                              Step 2: Send this Answer Code back to Host
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopySignal(room.p2pSignalText)}
                              className="text-accent2 font-semibold hover:underline"
                            >
                              Copy Answer
                            </button>
                          </div>
                          <textarea
                            readOnly
                            rows={2}
                            value={room.p2pSignalText}
                            className="w-full bg-black/20 border border-white/10 rounded-lg p-2 text-[10px] font-mono text-white/75"
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default ListenTogetherModal;
