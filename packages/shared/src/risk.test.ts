import { describe, expect, it } from 'vitest';
import { checkPriceOutlier, checkUpfront, scanMessage } from './risk';
import { formatCents, parseDollarsToCents } from './money';

describe('scanMessage', () => {
  it('flags payment outside the app', () => {
    const flags = scanMessage('Just send it on Venmo and I will give a cash discount', { agreementSigned: true });
    expect(flags.map((f) => f.code)).toContain('off_app_payment');
  });
  it('flags pressure tactics', () => {
    expect(scanMessage('This price is today only', { agreementSigned: true })[0]?.code).toBe('pressure');
  });
  it('flags contact swaps only before signing', () => {
    expect(scanMessage('call me at 555-123-4567', { agreementSigned: false })[0]?.code).toBe('early_contact_swap');
    expect(scanMessage('call me at 555-123-4567', { agreementSigned: true })).toHaveLength(0);
  });
  it('leaves normal messages alone', () => {
    expect(scanMessage('Can we start Monday at 9?', { agreementSigned: false })).toHaveLength(0);
  });
});

describe('checkUpfront', () => {
  it('is quiet for a 10% deposit', () => {
    expect(checkUpfront(1_000_000, 100_000)).toBeNull();
  });
  it('warns above 30%', () => {
    expect(checkUpfront(1_000_000, 500_000)?.severity).toBe('warning');
  });
  it('is danger at 100%', () => {
    expect(checkUpfront(1_000_000, 1_000_000)?.severity).toBe('danger');
  });
});

describe('checkPriceOutlier', () => {
  const range = { lowCents: 800_000, highCents: 1_200_000 };
  it('accepts prices in range', () => expect(checkPriceOutlier(1_000_000, range)).toBeNull());
  it('flags high prices', () => expect(checkPriceOutlier(1_600_000, range)?.title).toMatch(/above/));
  it('flags low prices', () => expect(checkPriceOutlier(500_000, range)?.title).toMatch(/below/));
});

describe('money', () => {
  it('parses dollar input', () => {
    expect(parseDollarsToCents('$1,250.50')).toBe(125050);
    expect(parseDollarsToCents('abc')).toBeNull();
  });
  it('formats cents', () => expect(formatCents(125050)).toBe('$1,250.50'));
});
