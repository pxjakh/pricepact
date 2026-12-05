import type { Business, Invite, Job, Profile, Role, Trade } from '@pricepact/shared';

import { supabase } from './supabase';

function unwrap<T>(result: { data: T | null; error: unknown }): T {
  if (result.error) throw result.error;
  return result.data as T;
}

export async function setRole(userId: string, role: Role, fullName: string) {
  unwrap(await supabase.from('profiles').update({ role, full_name: fullName.trim() }).eq('id', userId).select().single());
}

export async function updateProfile(userId: string, fields: Partial<Pick<Profile, 'full_name' | 'phone'>>) {
  unwrap(await supabase.from('profiles').update(fields).eq('id', userId).select().single());
}

export async function getMyBusiness(userId: string): Promise<Business | null> {
  return unwrap(await supabase.from('businesses').select('*').eq('owner_id', userId).maybeSingle()) as Business | null;
}

export type BusinessInput = Pick<
  Business,
  'name' | 'trade' | 'service_area' | 'license_number' | 'insurance_provider' | 'crew'
>;

export async function saveBusiness(userId: string, input: BusinessInput): Promise<Business> {
  return unwrap(
    await supabase
      .from('businesses')
      .upsert({ owner_id: userId, ...input }, { onConflict: 'owner_id' })
      .select()
      .single(),
  ) as Business;
}

export interface JobWithPeople extends Job {
  business: Pick<Business, 'name' | 'license_number' | 'insurance_provider'> | null;
  contractor: Pick<Profile, 'full_name'> | null;
  customer: Pick<Profile, 'full_name'> | null;
}

const JOB_SELECT =
  '*, business:businesses(name, license_number, insurance_provider), contractor:profiles!jobs_contractor_id_fkey(full_name), customer:profiles!jobs_customer_id_fkey(full_name)';

export async function listMyJobs(): Promise<JobWithPeople[]> {
  return unwrap(
    await supabase.from('jobs').select(JOB_SELECT).order('updated_at', { ascending: false }),
  ) as JobWithPeople[];
}

export async function getJob(id: string): Promise<JobWithPeople | null> {
  return unwrap(await supabase.from('jobs').select(JOB_SELECT).eq('id', id).maybeSingle()) as JobWithPeople | null;
}

export async function createJob(input: {
  businessId: string;
  contractorId: string;
  title: string;
  description: string;
  address: string;
  trade: Trade;
}): Promise<Job> {
  return unwrap(
    await supabase
      .from('jobs')
      .insert({
        business_id: input.businessId,
        contractor_id: input.contractorId,
        title: input.title.trim(),
        description: input.description.trim(),
        address: input.address.trim(),
        trade: input.trade,
      })
      .select()
      .single(),
  ) as Job;
}

export async function deleteDraftJob(id: string) {
  unwrap(await supabase.from('jobs').delete().eq('id', id).select());
}

export async function listInvites(jobId: string): Promise<Invite[]> {
  return unwrap(
    await supabase.from('invites').select('*').eq('job_id', jobId).order('created_at', { ascending: false }),
  ) as Invite[];
}

export async function createInvite(jobId: string, customerEmail: string | null): Promise<Invite> {
  return unwrap(
    await supabase.from('invites').insert({ job_id: jobId, customer_email: customerEmail }).select().single(),
  ) as Invite;
}

export interface InvitePreview {
  job_title: string;
  job_trade: string;
  job_address: string;
  business_name: string;
  contractor_name: string;
  license_number: string | null;
  insurance_provider: string | null;
  state: 'open' | 'accepted' | 'expired' | 'cancelled';
}

export async function getInvitePreview(token: string): Promise<InvitePreview | null> {
  const rows = unwrap(await supabase.rpc('get_invite', { p_token: token })) as InvitePreview[];
  return rows[0] ?? null;
}

export async function acceptInvite(token: string): Promise<string> {
  return unwrap(await supabase.rpc('accept_invite', { p_token: token })) as string;
}

// ---------------------------------------------------------------------------
// Phase 2: scope, price range, private limits, negotiation
// ---------------------------------------------------------------------------

export interface ScopeItem {
  area: string;
  task: string;
  details: string;
}

export interface Scope {
  job_id: string;
  customer_request: string;
  timeline: string;
  summary: string;
  items: ScopeItem[];
  exclusions: string[];
  questions: string[];
  contractor_confirmed_at: string | null;
  customer_confirmed_at: string | null;
  version: number;
  updated_at: string;
}

export interface PriceRange {
  job_id: string;
  low_cents: number;
  high_cents: number;
  breakdown: { label: string; low_cents: number; high_cents: number }[];
  rationale: string;
  assumptions: string[];
}

export type NegotiationStatus = 'running' | 'agreed' | 'no_overlap' | 'failed' | 'approved' | 'declined';

export interface Negotiation {
  id: string;
  job_id: string;
  status: NegotiationStatus;
  final_cents: number | null;
  summary: string;
  contractor_approved_at: string | null;
  customer_approved_at: string | null;
  created_at: string;
}

export interface OfferRow {
  id: string;
  round: number;
  side: 'contractor' | 'customer';
  amount_cents: number;
  message: string;
  automatic: boolean;
  created_at: string;
}

/** Calls a server function and turns its error body into a readable Error. */
export async function callFunction<T>(name: string, body: object): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    let message = error.message;
    const context = (error as { context?: Response }).context;
    if (context && typeof context.json === 'function') {
      try {
        const parsed = await context.json();
        if (parsed?.error) message = parsed.error;
      } catch {
        // keep the default message
      }
    }
    throw new Error(message);
  }
  return data as T;
}

export async function getScope(jobId: string): Promise<Scope | null> {
  return unwrap(await supabase.from('scopes').select('*').eq('job_id', jobId).maybeSingle()) as Scope | null;
}

export async function draftScope(jobId: string, request: string, timeline: string): Promise<Scope> {
  const res = await callFunction<{ scope: Scope }>('scope-agent', { job_id: jobId, request, timeline });
  return res.scope;
}

export async function updateScope(jobId: string, fields: Pick<Scope, 'items' | 'exclusions'>): Promise<Scope> {
  return unwrap(await supabase.from('scopes').update(fields).eq('job_id', jobId).select().single()) as Scope;
}

export async function confirmScope(jobId: string, version: number): Promise<'pricing' | 'waiting'> {
  return unwrap(await supabase.rpc('confirm_scope', { p_job_id: jobId, p_version: version })) as 'pricing' | 'waiting';
}

export async function getPriceRange(jobId: string): Promise<PriceRange | null> {
  return unwrap(await supabase.from('price_ranges').select('*').eq('job_id', jobId).maybeSingle()) as PriceRange | null;
}

export async function requestPriceRange(jobId: string): Promise<PriceRange> {
  const res = await callFunction<{ range: PriceRange }>('price-advisor', { job_id: jobId });
  return res.range;
}

export async function getMyLimit(jobId: string): Promise<number | null> {
  const row = unwrap(
    await supabase.from('private_limits').select('limit_cents').eq('job_id', jobId).maybeSingle(),
  ) as { limit_cents: number } | null;
  return row ? Number(row.limit_cents) : null;
}

/** Saves your private limit. Returns true when both sides have set one. */
export async function setMyLimit(jobId: string, cents: number): Promise<boolean> {
  return unwrap(await supabase.rpc('set_private_limit', { p_job_id: jobId, p_limit_cents: cents })) as boolean;
}

export async function startNegotiation(jobId: string): Promise<Negotiation> {
  const res = await callFunction<{ negotiation: Negotiation }>('negotiate', { job_id: jobId });
  return res.negotiation;
}

export async function getLatestNegotiation(jobId: string): Promise<Negotiation | null> {
  return unwrap(
    await supabase
      .from('negotiations')
      .select('*')
      .eq('job_id', jobId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ) as Negotiation | null;
}

export async function listOffers(negotiationId: string): Promise<OfferRow[]> {
  return unwrap(
    await supabase.from('offers').select('*').eq('negotiation_id', negotiationId).order('created_at'),
  ) as OfferRow[];
}

export async function approveDeal(negotiationId: string): Promise<'approved' | 'waiting'> {
  return unwrap(await supabase.rpc('approve_deal', { p_negotiation_id: negotiationId })) as 'approved' | 'waiting';
}

export async function declineDeal(negotiationId: string): Promise<void> {
  unwrap(await supabase.rpc('decline_deal', { p_negotiation_id: negotiationId }));
}
