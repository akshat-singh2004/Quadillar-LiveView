// lib/supabase/server.ts
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { createNoopSupabaseClient } from "@/lib/supabase/noopClient";

export async function createClient() {
  const cookieStore = await cookies();

  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const supabaseAnonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;

  const makeServerClient = () =>
    createServerClient(supabaseUrl || "", supabaseAnonKey || "", {
      cookies: {
        get(name: string) {
          return cookieStore.get(name)?.value;
        },
        set(name: string, value: string, options: CookieOptions) {
          try {
            cookieStore.set({ name, value, ...options });
          } catch {
            // Ignored when called from a Server Component
          }
        },
        remove(name: string, options: CookieOptions) {
          try {
            cookieStore.set({ name, value: "", ...options, maxAge: 0 });
          } catch {
            // Ignored when called from a Server Component
          }
        },
      },
    });

  if (!supabaseUrl || !supabaseAnonKey || process.env.NEXT_PUBLIC_APP_MODE === "sandbox") {
    return createNoopSupabaseClient() as unknown as ReturnType<typeof makeServerClient>;
  }

  return makeServerClient();
}
