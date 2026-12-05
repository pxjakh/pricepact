import {
  enforceOffer,
  fallbackOffer,
  hasConverged,
  MAX_ROUNDS,
  redactLimit,
  settlePrice,
  type Limits,
  type Offer,
  type Side,
} from './negotiation.ts';

export type HistoryEntry = Offer & { message: string };

export interface NegotiationDeps {
  /** Asks an agent for its next offer. May throw; the engine falls back to a fixed strategy. */
  propose(side: Side, round: number, history: HistoryEntry[]): Promise<{ offerCents: number; message: string }>;
  saveOffer(offer: HistoryEntry & { automatic: boolean }): Promise<void>;
}

export interface NegotiationOutcome {
  priceCents: number;
  rounds: number;
  history: HistoryEntry[];
}

/**
 * Runs alternating offers (contractor first) until they meet or rounds run out,
 * then settles inside both limits. Every offer goes through enforceOffer, so an
 * agent can never break a limit, and every message goes through redactLimit.
 */
export async function negotiate(
  limits: Limits,
  range: { lowCents: number; highCents: number },
  deps: NegotiationDeps,
): Promise<NegotiationOutcome> {
  const history: HistoryEntry[] = [];
  for (let round = 1; round <= MAX_ROUNDS; round++) {
    for (const side of ['contractor', 'customer'] as Side[]) {
      const limit = side === 'customer' ? limits.customerMaxCents : limits.contractorMinCents;
      let amount: number;
      let message: string;
      let automatic = false;
      try {
        const proposal = await deps.propose(side, round, history);
        amount = enforceOffer(side, proposal.offerCents, limits, history);
        message = redactLimit(proposal.message, limit);
      } catch (e) {
        console.error(`${side} agent failed, using fallback`, e);
        amount = fallbackOffer(side, round, limits, range, history);
        message = 'Here is my next offer.';
        automatic = true;
      }
      const entry = { round, side, amountCents: amount, message };
      history.push(entry);
      await deps.saveOffer({ ...entry, automatic });
      if (hasConverged(history)) return { priceCents: settlePrice(history, limits), rounds: round, history };
    }
  }
  return { priceCents: settlePrice(history, limits), rounds: MAX_ROUNDS, history };
}
