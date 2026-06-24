import { createClient } from "@supabase/supabase-js";

const supabaseUrl = (import.meta as any).env?.VITE_SUPABASE_URL || "https://budqgrtgbimhtnljxraa.supabase.co";
const supabaseAnonKey = (import.meta as any).env?.VITE_SUPABASE_ANON_KEY || "sb_publishable_rhv__-fM1qOU9D8w0uEaGg_K_9lHGi9";

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
