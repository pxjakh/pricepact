import { describe, expect, it } from 'vitest';

import {
  agreementZone,
  enforceOffer,
  fallbackOffer,
  hasConverged,
  MAX_ROUNDS,
  redactLimit,
  settlePrice,
  type Offer,
} from '../../../supabase/functions/_shared/negotiation';

const limits = { customerMaxCents: 1_000_000, contractorMinCents: 800_000 };
const range = { lowCents: 750_000, highCents: 1_100_000 };

describe('agreementZone', () => {
  it('finds the overlap', () => expect(agreementZone(limits)).toEqual({ low: 800_000, high: 1_000_000 }));
  it('is null when limits do not overlap', () =>
    expect(agreementZone({ customerMaxCents: 500_000, contractorMinCents: 600_000 })).toBeNull());
});

describe('enforceOffer', () => {
  it('never lets the customer go over their max', () => {
    expect(enforceOffer('customer', 2_000_000, limits, [])).toBe(1_000_000);
  });
  it('never lets the contractor go under their min', () => {
    expect(enforceOffer('contractor', 100_000, limits, [])).toBe(800_000);
  });
  it('stops a side from taking back a concession', () => {
    const history: Offer[] = [
      { round: 1, side: 'contractor', amountCents: 1_050_000 },
      { round: 1, side: 'customer', amountCents: 850_000 },
    ];
    expect(enforceOffer('customer', 820_000, limits, history)).toBe(850_000);
    expect(enforceOffer('contractor', 1_090_000, limits, history)).toBe(1_050_000);
  });
  it('does not let the customer offer more than the current ask', () => {
    const history: Offer[] = [{ round: 1, side: 'contractor', amountCents: 900_000 }];
    expect(enforceOffer('customer', 950_000, limits, history)).toBe(900_000);
  });
  it('handles garbage input safely', () => {
    expect(enforceOffer('customer', Number.NaN, limits, [])).toBe(1_000_000);
  });
});

describe('settling', () => {
  it('detects convergence when offers cross or are within 2%', () => {
    expect(
      hasConverged([
        { round: 1, side: 'contractor', amountCents: 900_000 },
        { round: 1, side: 'customer', amountCents: 890_000 },
      ]),
    ).toBe(true);
    expect(
      hasConverged([
        { round: 1, side: 'contractor', amountCents: 1_000_000 },
        { round: 1, side: 'customer', amountCents: 800_000 },
      ]),
    ).toBe(false);
  });
  it('settles at the rounded midpoint inside both limits', () => {
    const history: Offer[] = [
      { round: 1, side: 'contractor', amountCents: 905_000 },
      { round: 1, side: 'customer', amountCents: 890_000 },
    ];
    expect(settlePrice(history, limits)).toBe(897_500);
  });
  it('clamps into the zone even if offers sit outside it', () => {
    const history: Offer[] = [
      { round: 1, side: 'contractor', amountCents: 1_500_000 },
      { round: 1, side: 'customer', amountCents: 900_000 },
    ];
    expect(settlePrice(history, { customerMaxCents: 1_000_000, contractorMinCents: 800_000 })).toBe(1_000_000);
  });
});

describe('fallback strategy', () => {
  it('always reaches a deal inside both limits within the round cap', () => {
    for (const [max, min] of [
      [1_000_000, 800_000],
      [900_000, 899_500],
      [2_000_000, 100_000],
    ]) {
      const l = { customerMaxCents: max, contractorMinCents: min };
      const history: Offer[] = [];
      for (let round = 1; round <= MAX_ROUNDS && !hasConverged(history); round++) {
        history.push({ round, side: 'contractor', amountCents: fallbackOffer('contractor', round, l, range, history) });
        if (hasConverged(history)) break;
        history.push({ round, side: 'customer', amountCents: fallbackOffer('customer', round, l, range, history) });
      }
      const price = settlePrice(history, l);
      expect(price).toBeGreaterThanOrEqual(min);
      expect(price).toBeLessThanOrEqual(max);
      for (const o of history) {
        if (o.side === 'customer') expect(o.amountCents).toBeLessThanOrEqual(max);
        else expect(o.amountCents).toBeGreaterThanOrEqual(min);
      }
    }
  });
});

describe('redactLimit', () => {
  it('hides a message that reveals the limit', () => {
    expect(redactLimit('I can go up to $10,000 max', 1_000_000)).toBe('Here is my next offer.');
    expect(redactLimit('My budget is tight', 1_000_000)).toBe('Here is my next offer.');
  });
  it('keeps normal messages', () => {
    expect(redactLimit('We can include the trim work at this price.', 1_000_000)).toBe(
      'We can include the trim work at this price.',
    );
  });
});
