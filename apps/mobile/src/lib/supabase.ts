import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/** False until the Supabase URL and anon key are set (see apps/mobile/.env.example). */
export const isConfigured = Boolean(url && anonKey);

export const supabase: SupabaseClient = createClient(
  url || 'https://not-configured.supabase.co',
  anonKey || 'not-configured',
  {
    auth: {
      storage: Platform.OS === 'web' ? undefined : AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: Platform.OS === 'web',
    },
  },
);

/** Turns a Supabase/Postgres error into a sentence a person can read. */
export function readableError(error: unknown): string {
  const message =
    typeof error === 'object' && error && 'message' in error ? String((error as { message: unknown }).message) : '';
  if (!message) return 'Something went wrong. Please try again.';
  if (/Invalid login credentials/i.test(message)) return 'That email and password don’t match.';
  if (/Email not confirmed/i.test(message)) return 'Check your inbox and confirm your email first.';
  if (/User already registered/i.test(message)) return 'An account with this email already exists. Try signing in.';
  if (/Failed to fetch|Network request failed/i.test(message)) return 'Can’t reach PricePact. Check your connection.';
  return message.endsWith('.') ? message : `${message}.`;
}
