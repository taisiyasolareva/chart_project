import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Read Supabase credentials from Next.js public environment variables.
// These must be defined in `.env.local` (or your deployment environment)
// as NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

// Fail fast in development if the required environment variables are missing.
if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Missing Supabase environment variables. ' +
      'Please set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in your environment.',
  );
}

// Create a typed Supabase client instance that can be reused across the app.
// For now we use the generic client; you can later pass a generated Database
// type here (from Supabase types) for end‑to‑end type safety.
export const supabase: SupabaseClient = createClient(supabaseUrl, supabaseAnonKey);

