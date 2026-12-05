import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

import { UserError } from './cors.ts';

const url = Deno.env.get('SUPABASE_URL')!;
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

/** Server client that bypasses row-level security. Never send its data back unfiltered. */
export const admin: SupabaseClient = createClient(url, serviceKey, { auth: { persistSession: false } });

/** Returns the signed-in user's id, or throws 401. */
export async function requireUser(req: Request): Promise<string> {
  const authorization = req.headers.get('Authorization') ?? '';
  const client = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) throw new UserError('Please sign in again.', 401);
  return data.user.id;
}

export interface JobRow {
  id: string;
  title: string;
  description: string;
  address: string;
  trade: string;
  status: string;
  contractor_id: string;
  customer_id: string | null;
}

/** Loads a job and checks the caller is one of its two people. */
export async function requireJobParty(jobId: string, userId: string): Promise<{ job: JobRow; side: 'contractor' | 'customer' }> {
  if (typeof jobId !== 'string' || !/^[0-9a-f-]{36}$/i.test(jobId)) throw new UserError('Missing job.');
  const { data, error } = await admin.from('jobs').select('*').eq('id', jobId).maybeSingle();
  if (error) throw error;
  if (!data) throw new UserError('Job not found.', 404);
  const job = data as JobRow;
  if (job.contractor_id === userId) return { job, side: 'contractor' };
  if (job.customer_id === userId) return { job, side: 'customer' };
  throw new UserError('You are not part of this job.', 403);
}

/** Simple per-person daily cap on AI calls. */
export async function checkRateLimit(userId: string, maxPerDay = 60) {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count, error } = await admin
    .from('ai_runs')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('created_at', since);
  if (error) throw error;
  if ((count ?? 0) >= maxPerDay) throw new UserError('You’ve hit today’s limit for AI help. Try again tomorrow.', 429);
}

export async function logRun(entry: {
  job_id: string;
  user_id: string | null;
  agent: string;
  input_tokens?: number;
  output_tokens?: number;
  ok?: boolean;
}) {
  await admin.from('ai_runs').insert({ ok: true, ...entry });
}

export async function readBody<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new UserError('Invalid request.');
  }
}
