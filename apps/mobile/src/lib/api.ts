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
