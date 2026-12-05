import { Redirect } from 'expo-router';

import { Loading } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { isConfigured } from '@/lib/supabase';

/** Sends each person to the right place based on where they are in setup. */
export default function Index() {
  const { loading, session, profile } = useAuth();
  if (!isConfigured) return <Redirect href="/setup-needed" />;
  if (loading || (session && !profile)) return <Loading />;
  if (!session) return <Redirect href="/welcome" />;
  if (!profile?.role) return <Redirect href="/onboarding/role" />;
  return <Redirect href="/dashboard" />;
}
