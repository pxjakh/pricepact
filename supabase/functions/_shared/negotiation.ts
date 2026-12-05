/**
 * The negotiation engine. Pure functions, no I/O, so they run the same in the
 * Edge Function (Deno) and in unit tests (Vitest).
 *
 * The AI agents only *suggest* offers. This code decides what is allowed:
 * - A customer offer is never above the customer's private max.
 * - A contractor offer is never below the contractor's private min.
 * - Each side only moves toward the other (no taking back a concession).
 * - The final price always sits inside both limits.
 */

export type Side = 'contractor' | 'customer';

export interface Limits {
  customerMaxCents: number;
  contractorMinCents: number;
}

export interface Offer {
  round: number;
  side: Side;
  amountCents: number;
}

export const MAX_ROUNDS = 6;
/** Offers this close (as a share of the price) count as agreement. */
export const CLOSE_ENOUGH = 0.02;
/** Prices are rounded to the nearest $5. */
export const ROUND_TO_CENTS = 500;

/** The zone where a deal is possible, or null if the limits don't overlap. */
export function agreementZone(limits: Limits): { low: number; high: number } | null {
  if (limits.contractorMinCents > limits.customerMaxCents) return null;
  return { low: limits.contractorMinCents, high: limits.customerMaxCents };
}

export function roundPrice(cents: number): number {
  return Math.round(cents / ROUND_TO_CENTS) * ROUND_TO_CENTS;
}

function lastOffer(history: Offer[], side: Side): Offer | undefined {
  for (let i = history.length - 1; i >= 0; i--) if (history[i].side === side) return history[i];
  return undefined;
}

/**
 * Forces a proposed offer to obey the rules. Returns the allowed amount.
 */
export function enforceOffer(side: Side, proposedCents: number, limits: Limits, history: Offer[]): number {
  let amount = Number.isFinite(proposedCents) ? Math.round(proposedCents) : NaN;
  const own = lastOffer(history, side);
  const other = lastOffer(history, side === 'customer' ? 'contractor' : 'customer');

  if (side === 'customer') {
    if (Number.isNaN(amount)) amount = own ? own.amountCents : limits.customerMaxCents;
    if (own) amount = Math.max(amount, own.amountCents); // can't go back down
    if (other) amount = Math.min(amount, other.amountCents); // never offer more than asked
    amount = Math.min(amount, limits.customerMaxCents); // hard limit
  } else {
    if (Number.isNaN(amount)) amount = own ? own.amountCents : limits.contractorMinCents;
    if (own) amount = Math.min(amount, own.amountCents); // can't go back up
    if (other) amount = Math.max(amount, other.amountCents); // never ask less than offered
    amount = Math.max(amount, limits.contractorMinCents); // hard limit
  }
  return Math.max(100, Math.round(amount));
}

/** True when the latest offers from each side have met or crossed (or are within 2%). */
export function hasConverged(history: Offer[]): boolean {
  const ask = lastOffer(history, 'contractor');
  const bid = lastOffer(history, 'customer');
  if (!ask || !bid) return false;
  if (bid.amountCents >= ask.amountCents) return true;
  return (ask.amountCents - bid.amountCents) / ask.amountCents <= CLOSE_ENOUGH;
}

/**
 * The final price: the midpoint of the last two offers, rounded, and clamped
 * inside both limits. Only call when the zone exists.
 */
export function settlePrice(history: Offer[], limits: Limits): number {
  const zone = agreementZone(limits);
  if (!zone) throw new Error('No agreement zone');
  const ask = lastOffer(history, 'contractor')?.amountCents ?? zone.high;
  const bid = lastOffer(history, 'customer')?.amountCents ?? zone.low;
  const mid = roundPrice((ask + bid) / 2);
  return Math.min(zone.high, Math.max(zone.low, mid));
}

/**
 * A simple, predictable strategy used when the AI is unavailable: open near
 * the edge of the fair range and concede a share of the gap each round.
 */
export function fallbackOffer(
  side: Side,
  round: number,
  limits: Limits,
  range: { lowCents: number; highCents: number },
  history: Offer[],
): number {
  const own = lastOffer(history, side);
  const other = lastOffer(history, side === 'customer' ? 'contractor' : 'customer');
  if (!own) {
    const opening = side === 'contractor' ? range.highCents : range.lowCents;
    return enforceOffer(side, opening, limits, history);
  }
  const target = other ? other.amountCents : side === 'contractor' ? limits.contractorMinCents : limits.customerMaxCents;
  const step = 0.2 + 0.1 * Math.min(round, 6); // concede faster as rounds go on
  const next = own.amountCents + (target - own.amountCents) * step;
  return enforceOffer(side, roundPrice(next), limits, history);
}

/** Removes the side's own limit from a message, in case an agent slips. */
export function redactLimit(message: string, limitCents: number): string {
  const dollars = Math.round(limitCents / 100);
  const forms = [
    dollars.toLocaleString('en-US'),
    String(dollars),
    (limitCents / 100).toFixed(2),
    `${Math.round(dollars / 1000)}k`,
  ];
  const leaks = forms.some((f) => new RegExp(`(^|[^\\d])\\$?${f.replace(/[.,]/g, '\\$&')}(?![\\d])`, 'i').test(message));
  if (/\b(my|our)\s+(max|maximum|limit|minimum|min|floor|ceiling|budget)\b/i.test(message) || leaks) {
    return 'Here is my next offer.';
  }
  return message.slice(0, 600);
}
