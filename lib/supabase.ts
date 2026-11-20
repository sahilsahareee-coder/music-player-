import { createClient, SupabaseClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://syijjofpczybwukcwetg.supabase.co";
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN5aWpqb2ZwY3p5Ynd1a2N3ZXRnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE2OTIxODAsImV4cCI6MjA5NzI2ODE4MH0.XOMItKqS2U99NaqnHyp8aDqu1mkcwhJ6aHbno8p8-Us";

let supabaseInstance: SupabaseClient | null = null;

export const hasSupabase = !!(SUPABASE_URL && SUPABASE_ANON_KEY);

export function getSupabase(): SupabaseClient | null {
  if (!hasSupabase) return null;
  if (!supabaseInstance) {
    supabaseInstance = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false },
    });
  }
  return supabaseInstance;
}
