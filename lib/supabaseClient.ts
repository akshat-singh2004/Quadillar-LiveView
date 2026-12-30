import { createBrowserClient } from "@supabase/ssr";
import { createNoopSupabaseClient } from "@/lib/supabase/noopClient";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const isSandbox = process.env.NEXT_PUBLIC_APP_MODE === "sandbox";

export const hasSupabaseConfig = Boolean(supabaseUrl && supabaseAnonKey && !isSandbox);

function makeBrowserClient() {
  return createBrowserClient(supabaseUrl as string, supabaseAnonKey as string);
}

export const supabase: ReturnType<typeof makeBrowserClient> = hasSupabaseConfig
  ? makeBrowserClient()
  : (createNoopSupabaseClient() as unknown as ReturnType<typeof makeBrowserClient>);

export default supabase;
