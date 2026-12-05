/** Shared domain types. These mirror the tables in supabase/migrations. */

export type Role = 'contractor' | 'customer';

export const TRADES = [
  'General remodeling',
  'Kitchen',
  'Bathroom',
  'Flooring',
  'Painting',
  'Roofing',
  'Decks and fences',
  'Electrical',
  'Plumbing',
  'Other',
] as const;
export type Trade = (typeof TRADES)[number];

/** Where a job is in its life. Later phases add steps after `invited`. */
export const JOB_STATUSES = [
  'draft',
  'invited',
  'scoping',
  'pricing',
  'negotiating',
  'signing',
  'active',
  'completed',
  'cancelled',
] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const JOB_STATUS_LABELS: Record<JobStatus, string> = {
  draft: 'Draft',
  invited: 'Waiting for customer',
  scoping: 'Defining scope',
  pricing: 'Pricing',
  negotiating: 'Negotiating',
  signing: 'Ready to sign',
  active: 'Work in progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export interface Profile {
  id: string;
  full_name: string;
  role: Role | null;
  phone: string | null;
  created_at: string;
}

export interface Business {
  id: string;
  owner_id: string;
  name: string;
  trade: Trade;
  service_area: string;
  license_number: string | null;
  insurance_provider: string | null;
  crew: string[];
  created_at: string;
}

export interface Job {
  id: string;
  business_id: string;
  contractor_id: string;
  customer_id: string | null;
  title: string;
  description: string;
  address: string;
  trade: Trade;
  status: JobStatus;
  created_at: string;
}

export interface Invite {
  id: string;
  job_id: string;
  token: string;
  customer_email: string | null;
  expires_at: string;
  accepted_at: string | null;
}
