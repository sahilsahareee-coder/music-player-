"use client";

import React, {
  createContext,
  useContext,
  useState,
  useRef,
  useEffect,
  useCallback,
} from "react";
import { Song } from "@/lib/api";
import { usePlayer } from "./PlayerContext";
import { useLibrary, CustomPlaylist } from "./LibraryContext";
import { SITE_CONFIG } from "@/lib/config";

const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const randomChoice = (arr: string) => arr[Math.floor(Math.random() * arr.length)];

const generateRoomCode = () => {
  const parts = [
    randomChoice(LETTERS),
    randomChoice(LETTERS),
    randomChoice(DIGITS),
    randomChoice(DIGITS),
  ];
  for (let i = parts.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [parts[i], parts[j]] = [parts[j], parts[i]];
  }
  return `${SITE_CONFIG.roomPrefix}-${parts.join("")}`;
};

const LOCAL_ROOMS_KEY = "chill:local_rooms";
const LOCAL_PLAYLIST_URL_PARAM = "pl";

export type RoomMode = "local" | "p2p";
export type RoomVisibility = "public" | "private";
export type ControlMode = "host-only" | "everyone";
export type P2PStatus =
  | "idle"
  | "creating-offer"
  | "waiting-answer"
  | "creating-answer"
  | "connecting"
  | "connected"
  | "disconnected"
  | "failed";

export interface RoomMember {
  key: string;
  id: string;
  name: string;
  seed?: string;
  role: "host" | "member";
  joinedAt: number;
  lastSeen: number;
}

export interface SharedPlaylistItem {
  id: string;
  name: string;
  sharedBy: string;
  sharedById: string;
  tracks: Song[];
  sharedAt: number;
}

export interface LocalRoomRecord {
  code: string;
  name: string;
  visibility: RoomVisibility;
  hostId: string;
  hostName: string;
  controlMode: ControlMode;
  allowMemberQueue: boolean;
  createdAt: number;
}

export interface CreateRoomOptions {
  roomName?: string;
  visibility?: RoomVisibility;
  controlMode?: ControlMode;
  allowMemberQueue?: boolean;
}

function readLocalRooms(): Record<string, LocalRoomRecord> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(LOCAL_ROOMS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalRooms(map: Record<string, LocalRoomRecord>) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LOCAL_ROOMS_KEY, JSON.stringify(map));
  } catch {}
}

function encodeSignal(obj: any): string {
  const json = JSON.stringify(obj);
  const bytes = new TextEncoder().encode(json);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function decodeSignal(code: string): any | null {
  try {
    const bin = atob(code.trim());
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    return JSON.parse(json);
  } catch {
    return null;
  }
}

interface RoomContextValue {
  configured: boolean;
  inRoom: boolean;
  roomMode: RoomMode | null;
  code: string | null;
  roomName: string;
  visibility: RoomVisibility;
  hostId: string;
  isHost: boolean;
  controlMode: ControlMode;
  allowMemberQueue: boolean;
  canControlPlayback: boolean;
  canModifyQueue: boolean;
  count: number;
  members: RoomMember[];
  sharedPlaylists: SharedPlaylistItem[];
  localRooms: LocalRoomRecord[];
  myId: string;
  error: string | null;
  notice: string | null;
  pendingInvite: { code: string } | null;
  p2pStatus: P2PStatus;
  p2pSignalText: string;
  acceptInvite: () => Promise<{ code?: string; error?: string }>;
  dismissInvite: () => void;
  createRoom: (opts?: CreateRoomOptions) => Promise<{ code?: string; error?: string }>;
  joinRoom: (code: string) => Promise<{ code?: string; error?: string }>;
  refreshLocalRooms: () => void;
  leaveRoom: () => void;
  endRoom: () => void;
  updatePermissions: (opts: { controlMode?: ControlMode; allowMemberQueue?: boolean }) => void;
  addTrackToRoomQueue: (song: Song) => void;
  sharePlaylistToRoom: (playlist: CustomPlaylist) => void;
  importSharedPlaylist: (item: SharedPlaylistItem) => string;
  addSharedPlaylistToQueue: (item: SharedPlaylistItem) => number;
  copyLink: () => void;
  copyRoomId: () => void;
  link: () => string;
  setError: (err: string | null) => void;
  clearNotice: () => void;
  // WebRTC P2P manual signaling
  startP2PHost: (roomName?: string) => Promise<void>;
  joinP2PWithOffer: (offerCode: string, roomName?: string) => Promise<{ error?: string }>;
  completeP2PAnswer: (answerCode: string) => Promise<{ error?: string }>;
}

const RoomContext = createContext<RoomContextValue | null>(null);

export const useRoom = () => {
  const ctx = useContext(RoomContext);
  if (!ctx) throw new Error("useRoom must be used within RoomProvider");
  return ctx;
};

export const RoomProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const player = usePlayer();
  const playerRef = useRef(player);
  playerRef.current = player;

  const { profile, importPlaylist } = useLibrary();
  const profileRef = useRef(profile);
  profileRef.current = profile;

  const myIdRef = useRef(
    typeof window !== "undefined"
      ? sessionStorage.getItem("chill:tab_uid") ||
          (() => {
            const uid = `tab_${Math.random().toString(36).slice(2, 10)}`;
            try {
              sessionStorage.setItem("chill:tab_uid", uid);
            } catch {}
            return uid;
          })()
      : `tab_${Math.random().toString(36).slice(2, 10)}`
  );

  const bcRef = useRef<BroadcastChannel | null>(null);
  const presenceTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const heartbeatRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // WebRTC refs
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const dcRef = useRef<RTCDataChannel | null>(null);

  const [inRoom, setInRoom] = useState(false);
  const [roomMode, setRoomMode] = useState<RoomMode | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [roomName, setRoomName] = useState("");
  const [visibility, setVisibility] = useState<RoomVisibility>("public");
  const [hostId, setHostId] = useState("");
  const [controlMode, setControlMode] = useState<ControlMode>("everyone");
  const [allowMemberQueue, setAllowMemberQueue] = useState(true);
  const [members, setMembers] = useState<RoomMember[]>([]);
  const [sharedPlaylists, setSharedPlaylists] = useState<SharedPlaylistItem[]>([]);
  const [localRooms, setLocalRooms] = useState<LocalRoomRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingInvite, setPendingInvite] = useState<{ code: string } | null>(null);

  const [p2pStatus, setP2pStatus] = useState<P2PStatus>("idle");
  const [p2pSignalText, setP2pSignalText] = useState("");

  const hostIdRef = useRef(hostId);
  hostIdRef.current = hostId;
  const controlModeRef = useRef(controlMode);
  controlModeRef.current = controlMode;
  const allowMemberQueueRef = useRef(allowMemberQueue);
  allowMemberQueueRef.current = allowMemberQueue;
  const codeRef = useRef(code);
  codeRef.current = code;
  const roomModeRef = useRef(roomMode);
  roomModeRef.current = roomMode;

  const isHost = Boolean(inRoom && hostId && hostId === myIdRef.current);
  const canControlPlayback = isHost || controlMode === "everyone";
  const canModifyQueue = isHost || allowMemberQueue;

  const clearNotice = useCallback(() => setNotice(null), []);

  const refreshLocalRooms = useCallback(() => {
    const map = readLocalRooms();
    const list = Object.values(map).sort((a, b) => b.createdAt - a.createdAt);
    setLocalRooms(list);
  }, []);

  const cleanupConnections = useCallback(() => {
    if (presenceTimerRef.current) {
      clearInterval(presenceTimerRef.current);
      presenceTimerRef.current = null;
    }
    if (heartbeatRef.current) {
      clearInterval(heartbeatRef.current);
      heartbeatRef.current = null;
    }
    if (bcRef.current) {
      try {
        bcRef.current.postMessage({ type: "leave", senderId: myIdRef.current });
        bcRef.current.close();
      } catch {}
      bcRef.current = null;
    }
    if (dcRef.current) {
      try {
        dcRef.current.close();
      } catch {}
      dcRef.current = null;
    }
    if (pcRef.current) {
      try {
        pcRef.current.close();
      } catch {}
      pcRef.current = null;
    }
    playerRef.current.registerBroadcaster(null);
    setP2pStatus("idle");
    setP2pSignalText("");
  }, []);

  const sendRoomMessage = useCallback((msg: any) => {
    if (roomModeRef.current === "local" && bcRef.current) {
      try {
        bcRef.current.postMessage(msg);
      } catch {}
    } else if (roomModeRef.current === "p2p" && dcRef.current?.readyState === "open") {
      try {
        dcRef.current.send(JSON.stringify(msg));
      } catch {}
    }
  }, []);

  const handleIncomingMessage = useCallback(
    (msg: any) => {
      if (!msg || typeof msg !== "object") return;
      if (msg.senderId && msg.senderId === myIdRef.current) return;

      switch (msg.type) {
        case "state": {
          const payload = msg.payload;
          if (!payload) return;
          if (
            controlModeRef.current === "host-only" &&
            hostIdRef.current &&
            msg.senderId !== hostIdRef.current
          ) {
            return;
          }
          playerRef.current.applyRemoteState(payload);
          break;
        }
        case "sync-request": {
          if (hostIdRef.current === myIdRef.current) {
            const syncState = playerRef.current.getSyncState();
            if (syncState?.song) {
              sendRoomMessage({
                type: "state",
                senderId: myIdRef.current,
                payload: { ...syncState, sentAt: Date.now() },
              });
            }
          }
          break;
        }
        case "permissions": {
          if (msg.controlMode) setControlMode(msg.controlMode);
          if (typeof msg.allowMemberQueue === "boolean") {
            setAllowMemberQueue(msg.allowMemberQueue);
          }
          break;
        }
        case "queue-add": {
          const song = msg.song;
          if (
            song?.id &&
            (allowMemberQueueRef.current || msg.senderId === hostIdRef.current)
          ) {
            playerRef.current.addToQueue(song);
          }
          break;
        }
        case "shared-playlist": {
          const item: SharedPlaylistItem | undefined = msg.item;
          if (item?.id && Array.isArray(item.tracks)) {
            setSharedPlaylists((prev) =>
              prev.some((p) => p.id === item.id) ? prev : [item, ...prev]
            );
            setNotice(`${item.sharedBy} shared playlist "${item.name}"`);
          }
          break;
        }
        case "presence-ping": {
          const m = msg.member as RoomMember | undefined;
          if (!m?.id) return;
          setMembers((prev) => {
            const now = Date.now();
            const existing = prev.find((x) => x.id === m.id);
            const updated = existing
              ? prev.map((x) => (x.id === m.id ? { ...x, ...m, lastSeen: now } : x))
              : [...prev, { ...m, lastSeen: now }];
            return updated.filter((x) => now - x.lastSeen < 10000);
          });
          break;
        }
        case "leave": {
          const leftId = msg.senderId;
          if (!leftId) return;
          setMembers((prev) => {
            const next = prev.filter((x) => x.id !== leftId);
            if (leftId === hostIdRef.current && next.length > 0) {
              const sorted = [...next].sort((a, b) => a.joinedAt - b.joinedAt);
              const promoted = sorted[0];
              setHostId(promoted.id);
              if (promoted.id === myIdRef.current) {
                setNotice("Host tab closed — you are now the room host.");
              }
            }
            return next;
          });
          break;
        }
        case "room-ended": {
          cleanupConnections();
          setInRoom(false);
          setRoomMode(null);
          setCode(null);
          setMembers([]);
          setNotice("The host ended the listening room.");
          break;
        }
      }
    },
    [cleanupConnections, sendRoomMessage]
  );

  const connectLocalRoom = useCallback(
    (
      roomCode: string,
      opts: CreateRoomOptions & { asHost?: boolean; knownHostId?: string } = {}
    ) => {
      if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
        setError("BroadcastChannel is not supported in this browser.");
        return false;
      }

      cleanupConnections();

      const rName = (opts.roomName || "").trim() || "Local Chill Room";
      const rVis: RoomVisibility = opts.visibility || "public";
      const rCtrl: ControlMode = opts.controlMode || "everyone";
      const rAllowQ = opts.allowMemberQueue !== false;
      const initialHost = opts.asHost ? myIdRef.current : opts.knownHostId || "";
      const joinedAt = Date.now();

      const bc = new BroadcastChannel(`chill_local_room_${roomCode}`);
      bcRef.current = bc;
      roomModeRef.current = "local";

      bc.onmessage = (evt) => handleIncomingMessage(evt.data);

      const broadcastState = (state: any) => {
        const amHost = hostIdRef.current === myIdRef.current;
        if (!amHost && controlModeRef.current !== "everyone") return;
        bc.postMessage({
          type: "state",
          senderId: myIdRef.current,
          payload: { ...state, sentAt: Date.now() },
        });
      };

      playerRef.current.registerBroadcaster(broadcastState);

      const myMember: RoomMember = {
        key: myIdRef.current,
        id: myIdRef.current,
        name: profileRef.current.name,
        seed: profileRef.current.seed,
        role: opts.asHost ? "host" : "member",
        joinedAt,
        lastSeen: Date.now(),
      };

      setMembers([myMember]);
      setCode(roomCode);
      setRoomName(rName);
      setVisibility(rVis);
      setHostId(initialHost);
      setControlMode(rCtrl);
      setAllowMemberQueue(rAllowQ);
      setSharedPlaylists([]);
      setRoomMode("local");
      setInRoom(true);
      setError(null);

      // Announce presence and request current playback state
      bc.postMessage({ type: "presence-ping", senderId: myIdRef.current, member: myMember });
      if (!opts.asHost) {
        bc.postMessage({ type: "sync-request", senderId: myIdRef.current });
      }

      presenceTimerRef.current = setInterval(() => {
        const now = Date.now();
        const pingMember: RoomMember = {
          key: myIdRef.current,
          id: myIdRef.current,
          name: profileRef.current.name,
          seed: profileRef.current.seed,
          role: hostIdRef.current === myIdRef.current ? "host" : "member",
          joinedAt,
          lastSeen: now,
        };
        bc.postMessage({
          type: "presence-ping",
          senderId: myIdRef.current,
          member: pingMember,
        });
        setMembers((prev) => {
          const withSelf = prev.some((m) => m.id === myIdRef.current)
            ? prev.map((m) => (m.id === myIdRef.current ? pingMember : m))
            : [...prev, pingMember];
          return withSelf.filter((m) => now - m.lastSeen < 10000);
        });
      }, 3000);

      heartbeatRef.current = setInterval(() => {
        if (hostIdRef.current === myIdRef.current) {
          const syncState = playerRef.current.getSyncState();
          if (syncState?.song && syncState.isPlaying) {
            bc.postMessage({
              type: "state",
              senderId: myIdRef.current,
              payload: { ...syncState, sentAt: Date.now() },
            });
          }
        }
      }, 4000);

      return true;
    },
    [cleanupConnections, handleIncomingMessage]
  );

  const createRoom = useCallback(
    async (opts: CreateRoomOptions = {}) => {
      const newCode = generateRoomCode();
      const record: LocalRoomRecord = {
        code: newCode,
        name: (opts.roomName || "").trim() || "Local Chill Room",
        visibility: opts.visibility || "public",
        hostId: myIdRef.current,
        hostName: profileRef.current.name,
        controlMode: opts.controlMode || "everyone",
        allowMemberQueue: opts.allowMemberQueue !== false,
        createdAt: Date.now(),
      };

      const map = readLocalRooms();
      map[newCode] = record;
      writeLocalRooms(map);
      refreshLocalRooms();

      const ok = connectLocalRoom(newCode, { ...opts, asHost: true });
      return ok ? { code: newCode } : { error: "Failed to create local room" };
    },
    [connectLocalRoom, refreshLocalRooms]
  );

  const joinRoom = useCallback(
    async (targetCode: string) => {
      const formatted = (targetCode || "").toUpperCase().trim();
      if (!formatted) {
        setError("Enter a valid room code");
        return { error: "Enter a valid room code" };
      }

      const map = readLocalRooms();
      const existing = map[formatted];

      const ok = connectLocalRoom(formatted, {
        asHost: false,
        knownHostId: existing?.hostId,
        roomName: existing?.name || `Room ${formatted}`,
        visibility: existing?.visibility || "public",
        controlMode: existing?.controlMode || "everyone",
        allowMemberQueue: existing?.allowMemberQueue ?? true,
      });

      return ok ? { code: formatted } : { error: "Could not join local room" };
    },
    [connectLocalRoom]
  );

  // WebRTC P2P Setup
  const setupDataChannel = useCallback(
    (dc: RTCDataChannel, asHost: boolean, rName: string, p2pCode: string) => {
      dcRef.current = dc;
      roomModeRef.current = "p2p";

      const broadcastState = (state: any) => {
        if (dc.readyState !== "open") return;
        const amHost = hostIdRef.current === myIdRef.current;
        if (!amHost && controlModeRef.current !== "everyone") return;
        dc.send(
          JSON.stringify({
            type: "state",
            senderId: myIdRef.current,
            payload: { ...state, sentAt: Date.now() },
          })
        );
      };

      dc.onopen = () => {
        setP2pStatus("connected");
        setRoomMode("p2p");
        setInRoom(true);
        setCode(p2pCode);
        setRoomName(rName || "P2P Listening Room");
        setHostId(asHost ? myIdRef.current : "peer_host");
        setControlMode("everyone");
        setAllowMemberQueue(true);
        setError(null);
        playerRef.current.registerBroadcaster(broadcastState);

        const selfMember: RoomMember = {
          key: myIdRef.current,
          id: myIdRef.current,
          name: profileRef.current.name,
          seed: profileRef.current.seed,
          role: asHost ? "host" : "member",
          joinedAt: Date.now(),
          lastSeen: Date.now(),
        };
        setMembers([selfMember]);

        dc.send(
          JSON.stringify({
            type: "presence-ping",
            senderId: myIdRef.current,
            member: selfMember,
          })
        );
        if (!asHost) {
          dc.send(JSON.stringify({ type: "sync-request", senderId: myIdRef.current }));
        }
      };

      dc.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          handleIncomingMessage(msg);
        } catch {}
      };

      dc.onclose = () => {
        setP2pStatus("disconnected");
        setNotice("Peer-to-peer connection closed.");
      };
    },
    [handleIncomingMessage]
  );

  const waitForIceGathering = (pc: RTCPeerConnection) =>
    new Promise<void>((resolve) => {
      if (pc.iceGatheringState === "complete") {
        resolve();
        return;
      }
      const timer = setTimeout(() => resolve(), 2500);
      const onChange = () => {
        if (pc.iceGatheringState === "complete") {
          clearTimeout(timer);
          pc.removeEventListener("icegatheringstatechange", onChange);
          resolve();
        }
      };
      pc.addEventListener("icegatheringstatechange", onChange);
    });

  const startP2PHost = useCallback(
    async (customName = "P2P Jam") => {
      if (typeof RTCPeerConnection === "undefined") {
        setError("WebRTC is not supported in this browser.");
        return;
      }
      cleanupConnections();
      setError(null);
      setP2pStatus("creating-offer");

      try {
        const pc = new RTCPeerConnection({
          iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
        });
        pcRef.current = pc;

        pc.onconnectionstatechange = () => {
          if (pc.connectionState === "disconnected" || pc.connectionState === "failed") {
            setP2pStatus(pc.connectionState);
          }
        };

        const dc = pc.createDataChannel("chill-sync");
        const p2pCode = generateRoomCode();
        setupDataChannel(dc, true, customName, p2pCode);

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await waitForIceGathering(pc);

        if (pc.localDescription) {
          setP2pSignalText(
            encodeSignal({
              type: "offer",
              sdp: pc.localDescription,
              roomName: customName,
              code: p2pCode,
            })
          );
          setP2pStatus("waiting-answer");
        }
      } catch (e: any) {
        setP2pStatus("failed");
        setError(e?.message || "Failed to create P2P offer");
      }
    },
    [cleanupConnections, setupDataChannel]
  );

  const joinP2PWithOffer = useCallback(
    async (offerCode: string, customName = "P2P Jam") => {
      if (typeof RTCPeerConnection === "undefined") {
        return { error: "WebRTC is not supported in this browser." };
      }
      const decoded = decodeSignal(offerCode);
      if (!decoded || decoded.type !== "offer" || !decoded.sdp) {
        const msg = "Invalid P2P Offer code.";
        setError(msg);
        return { error: msg };
      }

      cleanupConnections();
      setError(null);
      setP2pStatus("creating-answer");

      try {
        const pc = new RTCPeerConnection({
          iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
        });
        pcRef.current = pc;

        pc.ondatachannel = (evt) => {
          setupDataChannel(
            evt.channel,
            false,
            decoded.roomName || customName,
            decoded.code || generateRoomCode()
          );
        };

        pc.onconnectionstatechange = () => {
          if (pc.connectionState === "disconnected" || pc.connectionState === "failed") {
            setP2pStatus(pc.connectionState);
          }
        };

        await pc.setRemoteDescription(new RTCSessionDescription(decoded.sdp));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await waitForIceGathering(pc);

        if (pc.localDescription) {
          setP2pSignalText(
            encodeSignal({
              type: "answer",
              sdp: pc.localDescription,
            })
          );
          setP2pStatus("connecting");
        }
        return {};
      } catch (e: any) {
        setP2pStatus("failed");
        const msg = e?.message || "Failed to process P2P offer";
        setError(msg);
        return { error: msg };
      }
    },
    [cleanupConnections, setupDataChannel]
  );

  const completeP2PAnswer = useCallback(async (answerCode: string) => {
    const pc = pcRef.current;
    if (!pc) return { error: "No active P2P host session." };
    const decoded = decodeSignal(answerCode);
    if (!decoded || decoded.type !== "answer" || !decoded.sdp) {
      const msg = "Invalid P2P Answer code.";
      setError(msg);
      return { error: msg };
    }
    try {
      setP2pStatus("connecting");
      await pc.setRemoteDescription(new RTCSessionDescription(decoded.sdp));
      return {};
    } catch (e: any) {
      setP2pStatus("failed");
      const msg = e?.message || "Failed to complete P2P connection";
      setError(msg);
      return { error: msg };
    }
  }, []);

  const leaveRoom = useCallback(() => {
    cleanupConnections();
    setInRoom(false);
    setRoomMode(null);
    setCode(null);
    setRoomName("");
    setHostId("");
    setMembers([]);
    setSharedPlaylists([]);
  }, [cleanupConnections]);

  const endRoom = useCallback(() => {
    if (codeRef.current) {
      sendRoomMessage({ type: "room-ended", senderId: myIdRef.current });
      const map = readLocalRooms();
      delete map[codeRef.current];
      writeLocalRooms(map);
      refreshLocalRooms();
    }
    cleanupConnections();
    setInRoom(false);
    setRoomMode(null);
    setCode(null);
    setRoomName("");
    setHostId("");
    setMembers([]);
    setSharedPlaylists([]);
  }, [cleanupConnections, refreshLocalRooms, sendRoomMessage]);

  const updatePermissions = useCallback(
    (opts: { controlMode?: ControlMode; allowMemberQueue?: boolean }) => {
      if (!isHost) return;
      const nextCtrl = opts.controlMode ?? controlMode;
      const nextAllowQ = opts.allowMemberQueue ?? allowMemberQueue;
      setControlMode(nextCtrl);
      setAllowMemberQueue(nextAllowQ);

      if (codeRef.current) {
        const map = readLocalRooms();
        if (map[codeRef.current]) {
          map[codeRef.current] = {
            ...map[codeRef.current],
            controlMode: nextCtrl,
            allowMemberQueue: nextAllowQ,
          };
          writeLocalRooms(map);
        }
      }

      sendRoomMessage({
        type: "permissions",
        senderId: myIdRef.current,
        controlMode: nextCtrl,
        allowMemberQueue: nextAllowQ,
      });
    },
    [isHost, controlMode, allowMemberQueue, sendRoomMessage]
  );

  const addTrackToRoomQueue = useCallback(
    (song: Song) => {
      if (!canModifyQueue) return;
      playerRef.current.addToQueue(song);
      if (!canControlPlayback) {
        sendRoomMessage({ type: "queue-add", senderId: myIdRef.current, song });
      }
    },
    [canModifyQueue, canControlPlayback, sendRoomMessage]
  );

  const sharePlaylistToRoom = useCallback(
    (playlist: CustomPlaylist) => {
      if (!inRoom) return;
      const item: SharedPlaylistItem = {
        id: `sp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: playlist.name,
        sharedBy: profileRef.current.name,
        sharedById: myIdRef.current,
        tracks: playlist.songs,
        sharedAt: Date.now(),
      };
      setSharedPlaylists((prev) => [item, ...prev]);
      sendRoomMessage({ type: "shared-playlist", senderId: myIdRef.current, item });
    },
    [inRoom, sendRoomMessage]
  );

  const importSharedPlaylist = useCallback(
    (item: SharedPlaylistItem) => {
      return importPlaylist(`${item.name} (Shared)`, item.tracks);
    },
    [importPlaylist]
  );

  const addSharedPlaylistToQueue = useCallback(
    (item: SharedPlaylistItem) => {
      if (!canModifyQueue) return 0;
      const added = playerRef.current.addSongsToQueue(item.tracks);
      if (!canControlPlayback) {
        for (const s of item.tracks) {
          sendRoomMessage({ type: "queue-add", senderId: myIdRef.current, song: s });
        }
      }
      return added;
    },
    [canModifyQueue, canControlPlayback, sendRoomMessage]
  );

  const link = useCallback(() => {
    if (!code) return "";
    return `${typeof window !== "undefined" ? window.location.origin : ""}/?room=${code}`;
  }, [code]);

  const copyLink = useCallback(() => {
    const l = link();
    if (l && typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(l);
    }
  }, [link]);

  const copyRoomId = useCallback(() => {
    if (code && typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(code);
    }
  }, [code]);

  // Check URL params for local room invite
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get("room");
    if (roomParam) {
      setPendingInvite({ code: roomParam.toUpperCase() });
      const url = new URL(window.location.href);
      url.searchParams.delete("room");
      url.searchParams.delete("lock");
      url.searchParams.delete("pw");
      url.searchParams.delete(LOCAL_PLAYLIST_URL_PARAM);
      window.history.replaceState({}, "", url.toString());
    }
  }, []);

  const acceptInvite = useCallback(async () => {
    if (!pendingInvite) return { error: "No invite" };
    const res = await joinRoom(pendingInvite.code);
    if (!res.error) setPendingInvite(null);
    return res;
  }, [pendingInvite, joinRoom]);

  const dismissInvite = useCallback(() => {
    setPendingInvite(null);
  }, []);

  useEffect(() => {
    const onBeforeUnload = () => {
      if (bcRef.current) {
        try {
          bcRef.current.postMessage({ type: "leave", senderId: myIdRef.current });
        } catch {}
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      cleanupConnections();
    };
  }, [cleanupConnections]);

  return (
    <RoomContext.Provider
      value={{
        configured: true,
        inRoom,
        roomMode,
        code,
        roomName,
        visibility,
        hostId,
        isHost,
        controlMode,
        allowMemberQueue,
        canControlPlayback,
        canModifyQueue,
        count: members.length || 1,
        members,
        sharedPlaylists,
        localRooms,
        myId: myIdRef.current,
        error,
        notice,
        pendingInvite,
        p2pStatus,
        p2pSignalText,
        acceptInvite,
        dismissInvite,
        createRoom,
        joinRoom,
        refreshLocalRooms,
        leaveRoom,
        endRoom,
        updatePermissions,
        addTrackToRoomQueue,
        sharePlaylistToRoom,
        importSharedPlaylist,
        addSharedPlaylistToQueue,
        copyLink,
        copyRoomId,
        link,
        setError,
        clearNotice,
        startP2PHost,
        joinP2PWithOffer,
        completeP2PAnswer,
      }}
    >
      {children}
    </RoomContext.Provider>
  );
};
