"use client";

import React, {
  createContext,
  useContext,
  useState,
  useRef,
  useEffect,
  useCallback,
} from "react";
import { RealtimeChannel } from "@supabase/supabase-js";
import { getSupabase, hasSupabase } from "@/lib/supabase";
import { usePlayer } from "./PlayerContext";
import { useLibrary } from "./LibraryContext";
import { SITE_CONFIG } from "@/lib/config";

const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const randomChoice = (arr: string) => arr[Math.floor(Math.random() * arr.length)];

const generateRoomCode = () => {
  const parts = [randomChoice(LETTERS), randomChoice(LETTERS), randomChoice(DIGITS), randomChoice(DIGITS)];
  for (let i = parts.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [parts[i], parts[j]] = [parts[j], parts[i]];
  }
  return `${SITE_CONFIG.roomPrefix}-${parts.join("")}`;
};

const hashPw = (str: string) => {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash + str.charCodeAt(i)) >>> 0;
  }
  return hash.toString(36);
};

const channelName = (code: string, pw?: string) =>
  pw ? `chill:${code}:${hashPw(pw)}` : `chill:${code}`;

interface RoomMember {
  key: string;
  name?: string;
  seed?: string;
  id?: string;
  roomName?: string;
}

interface RoomContextValue {
  configured: boolean;
  inRoom: boolean;
  code: string | null;
  roomName: string;
  locked: boolean;
  count: number;
  members: RoomMember[];
  myId: string;
  error: string | null;
  pendingInvite: { code: string; locked: boolean } | null;
  acceptInvite: (password?: string) => void;
  dismissInvite: () => void;
  createRoom: (opts?: { roomName?: string; password?: string }) => Promise<{ code?: string; error?: string }>;
  joinRoom: (code: string, password?: string) => Promise<{ code?: string; error?: string }>;
  leaveRoom: () => void;
  copyLink: () => void;
  link: () => string;
  setError: (err: string | null) => void;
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

  const { profile } = useLibrary();
  const myIdRef = useRef(Math.random().toString(36).slice(2));
  const channelRef = useRef<RealtimeChannel | null>(null);
  const passwordRef = useRef<string>("");

  const [inRoom, setInRoom] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const [roomName, setRoomName] = useState("");
  const [locked, setLocked] = useState(false);
  const [members, setMembers] = useState<RoomMember[]>([]);
  const [count, setCount] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [pendingInvite, setPendingInvite] = useState<{ code: string; locked: boolean } | null>(null);

  const cleanupChannel = useCallback(() => {
    const supabase = getSupabase();
    if (supabase && channelRef.current) {
      supabase.removeChannel(channelRef.current);
    }
    channelRef.current = null;
    playerRef.current.registerBroadcaster(null);
  }, []);

  const connectToRoom = useCallback(
    (roomCode: string, opts: { roomName?: string; password?: string } = {}) => {
      const supabase = getSupabase();
      if (!supabase) {
        setError("Listen Together not configured");
        return false;
      }

      cleanupChannel();

      const pw = opts.password || "";
      passwordRef.current = pw;
      const rName = opts.roomName || "";

      const ch = supabase.channel(channelName(roomCode, pw), {
        config: {
          broadcast: { self: false },
          presence: { key: myIdRef.current },
        },
      });

      const broadcastState = (state: any) => {
        ch.send({
          type: "broadcast",
          event: "state",
          payload: { ...state, at: Date.now() },
        });
      };

      ch.on("broadcast", { event: "state" }, (evt: any) => {
        playerRef.current.applyRemoteState(evt.payload);
      })
        .on("broadcast", { event: "sync-request" }, () => {
          const syncState = playerRef.current.getSyncState();
          if (syncState) broadcastState(syncState);
        })
        .on("presence", { event: "sync" }, () => {
          const state = ch.presenceState();
          const list = Object.entries(state).map(([k, v]) => ({
            key: k,
            ...((v[0] as any) || {}),
          }));
          setMembers(list);
          setCount(list.length || 1);
          const foundName = list.find((m) => m.roomName)?.roomName;
          if (foundName) setRoomName(foundName);
        })
        .subscribe((status) => {
          if (status === "SUBSCRIBED") {
            ch.track({
              name: profile.name,
              seed: profile.seed,
              id: myIdRef.current,
              roomName: rName || undefined,
            });
            playerRef.current.registerBroadcaster(broadcastState);
            ch.send({ type: "broadcast", event: "sync-request", payload: {} });
          }
        });

      channelRef.current = ch;
      setCode(roomCode);
      setRoomName(rName);
      setLocked(!!pw);
      setInRoom(true);
      setError(null);
      return true;
    },
    [cleanupChannel, profile.name, profile.seed]
  );

  const createRoom = useCallback(
    async (opts: { roomName?: string; password?: string } = {}) => {
      const newCode = generateRoomCode();
      const ok = connectToRoom(newCode, opts);
      return ok ? { code: newCode } : { error: "Failed to create room" };
    },
    [connectToRoom]
  );

  const joinRoom = useCallback(
    async (targetCode: string, password = "") => {
      const formatted = (targetCode || "").toUpperCase().trim();
      if (!formatted) return { error: "Enter a valid code" };
      const ok = connectToRoom(formatted, { password });
      return ok ? { code: formatted } : { error: "Enter a valid code" };
    },
    [connectToRoom]
  );

  const leaveRoom = useCallback(() => {
    cleanupChannel();
    passwordRef.current = "";
    setInRoom(false);
    setCode(null);
    setRoomName("");
    setLocked(false);
    setCount(1);
    setMembers([]);
  }, [cleanupChannel]);

  const link = useCallback(() => {
    if (!code) return "";
    const base = `${typeof window !== "undefined" ? window.location.origin : ""}/?room=${code}`;
    return passwordRef.current ? `${base}&lock=1` : base;
  }, [code]);

  const copyLink = useCallback(() => {
    const l = link();
    if (l && typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(l);
    }
  }, [link]);

  // Check URL params for room invite
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get("room");
    if (roomParam) {
      setPendingInvite({
        code: roomParam.toUpperCase(),
        locked: params.get("lock") === "1",
      });
      const url = new URL(window.location.href);
      url.searchParams.delete("room");
      url.searchParams.delete("lock");
      url.searchParams.delete("pw");
      window.history.replaceState({}, "", url.toString());
    }
  }, []);

  const acceptInvite = useCallback(
    (password = "") => {
      if (pendingInvite) {
        joinRoom(pendingInvite.code, password);
        setPendingInvite(null);
      }
    },
    [pendingInvite, joinRoom]
  );

  const dismissInvite = useCallback(() => {
    setPendingInvite(null);
  }, []);

  useEffect(() => {
    return () => cleanupChannel();
  }, [cleanupChannel]);

  return (
    <RoomContext.Provider
      value={{
        configured: hasSupabase,
        inRoom,
        code,
        roomName,
        locked,
        count,
        members,
        myId: myIdRef.current,
        error,
        pendingInvite,
        acceptInvite,
        dismissInvite,
        createRoom,
        joinRoom,
        leaveRoom,
        copyLink,
        link,
        setError,
      }}
    >
      {children}
    </RoomContext.Provider>
  );
};
