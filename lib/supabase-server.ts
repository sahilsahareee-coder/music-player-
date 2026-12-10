import { createClient, SupabaseClient } from "@supabase/supabase-js";
import crypto from "crypto";

const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL || "https://syijjofpczybwukcwetg.supabase.co";
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN5aWpqb2ZwY3p5Ynd1a2N3ZXRnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE2OTIxODAsImV4cCI6MjA5NzI2ODE4MH0.XOMItKqS2U99NaqnHyp8aDqu1mkcwhJ6aHbno8p8-Us";

export function getServerSupabase(): SupabaseClient | null {
  if (!SUPABASE_URL || !SUPABASE_KEY) return null;
  return createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: false },
  });
}

export function hashRoomPassword(password?: string | null): string | null {
  const trimmed = (password || "").trim();
  if (!trimmed) return null;
  return crypto.createHash("sha256").update(trimmed).digest("hex");
}

export function verifyRoomPassword(password: string | undefined, hash: string | null): boolean {
  if (!hash) return true;
  if (!password) return false;
  return hashRoomPassword(password) === hash;
}
