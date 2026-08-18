import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { dbStore, SUPABASE_SQL_SCHEMA } from './supabase-client';

export const getSupabase = (): SupabaseClient | null => {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    '';

  if (!url || !key) return null;
  return createClient(url, key);
};

export { dbStore, SUPABASE_SQL_SCHEMA };
export default dbStore;
