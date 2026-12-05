import { assert, assertEquals } from 'jsr:@std/assert@1';

import { negotiate, type HistoryEntry } from './run-negotiation.ts';

const limits = { customerMaxCents: 1_000_000, contractorMinCents: 800_000 };
const range = { lowCents: 750_000, highCents: 1_100_000 };

function check(history: HistoryEntry[], price: number) {
  assert(price >= limits.contractorMinCents && price <= limits.customerMaxCents, `price ${price} outside limits`);
  for (const o of history) {
    if (o.side === 'customer') assert(o.amountCents <= limits.customerMaxCents);
    else assert(o.amountCents >= limits.contractorMinCents);
  }
}

Deno.test('cooperative agents settle inside both limits', async () => {
  const saved: unknown[] = [];
  const out = await negotiate(limits, range, {
    propose: async (side, round) => ({
      offerCents: side === 'contractor' ? 1_100_000 - round * 40_000 : 750_000 + round * 40_000,
      message: 'A fair step toward the middle.',
    }),
    saveOffer: async (o) => void saved.push(o),
  });
  check(out.history, out.priceCents);
  assertEquals(saved.length, out.history.length);
});

Deno.test('greedy agents that try to break limits are held to them', async () => {
  const out = await negotiate(limits, range, {
    propose: async (side) => ({
      offerCents: side === 'contractor' ? 50_000 : 5_000_000, // contractor below min, customer above max
      message: 'whatever',
    }),
    saveOffer: async () => {},
  });
  check(out.history, out.priceCents);
});

Deno.test('a message that leaks the limit is replaced', async () => {
  const out = await negotiate(limits, range, {
    propose: async (side) => ({
      offerCents: side === 'contractor' ? 900_000 : 900_000,
      message: side === 'customer' ? 'I can only go to $10,000 max.' : 'Fair price.',
    }),
    saveOffer: async () => {},
  });
  const customerMsg = out.history.find((h) => h.side === 'customer')!.message;
  assert(!customerMsg.includes('10,000'), 'limit leaked');
});

Deno.test('a failing AI falls back to automatic offers and still settles', async () => {
  const out = await negotiate(limits, range, {
    propose: async () => {
      throw new Error('AI down');
    },
    saveOffer: async () => {},
  });
  check(out.history, out.priceCents);
});
