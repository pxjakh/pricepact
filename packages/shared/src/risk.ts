/**
 * Rule-based red-flag checks. These run instantly on the device and on the server.
 * The Risk Agent (Claude) adds judgement on top of these, but never replaces them.
 */

export type Severity = 'info' | 'warning' | 'danger';

export interface RiskFlag {
  code: 'off_app_payment' | 'large_upfront' | 'pressure' | 'early_contact_swap' | 'price_outlier';
  severity: Severity;
  title: string;
  detail: string;
}

const OFF_APP_PATTERNS: RegExp[] = [
  /\bvenmo\b/i,
  /\bzelle\b/i,
  /\bcash\s?app\b/i,
  /\bpaypal\b/i,
  /\bwire\s+(transfer|the money|me)\b/i,
  /\bgift\s?cards?\b/i,
  /\b(bitcoin|crypto|usdt|btc)\b/i,
  /\bcash\s+(discount|only|upfront|up front)\b/i,
  /\bpay\s+(me\s+)?(directly|outside|off)\b/i,
  /\bcheck\s+made\s+out\s+to\s+me\b/i,
];

const PRESSURE_PATTERNS: RegExp[] = [
  /\btoday only\b/i,
  /\b(lose|losing) (your|the) (slot|spot|price)\b/i,
  /\bact (now|fast)\b/i,
  /\bprice (goes|will go) up (tomorrow|tonight)\b/i,
  /\bneed (the )?(money|payment|deposit) (now|today|right away)\b/i,
];

const CONTACT_PATTERNS: RegExp[] = [
  /\b\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/, // US phone number
  /[\w.+-]+@[\w-]+\.[\w.]+/, // email
];

/** Checks a chat message for scam signs. */
export function scanMessage(text: string, opts: { agreementSigned: boolean }): RiskFlag[] {
  const flags: RiskFlag[] = [];
  if (OFF_APP_PATTERNS.some((p) => p.test(text))) {
    flags.push({
      code: 'off_app_payment',
      severity: 'danger',
      title: 'Payment outside PricePact',
      detail:
        'This message mentions paying outside the app. Money paid outside PricePact is not held or protected, and it is the most common way people get scammed.',
    });
  }
  if (PRESSURE_PATTERNS.some((p) => p.test(text))) {
    flags.push({
      code: 'pressure',
      severity: 'warning',
      title: 'Pressure to decide fast',
      detail: 'Honest contractors rarely need you to pay or decide immediately. Take your time.',
    });
  }
  if (!opts.agreementSigned && CONTACT_PATTERNS.some((p) => p.test(text))) {
    flags.push({
      code: 'early_contact_swap',
      severity: 'info',
      title: 'Contact info shared before signing',
      detail: 'Keep talks in PricePact until the agreement is signed so there is a record if something goes wrong.',
    });
  }
  return flags;
}

/** Share of the total paid before any work is confirmed, above which we warn. */
export const UPFRONT_WARNING_SHARE = 0.3;

/** Checks how much of the price is due before any work happens. */
export function checkUpfront(totalCents: number, upfrontCents: number): RiskFlag | null {
  if (totalCents <= 0) return null;
  const share = upfrontCents / totalCents;
  if (share >= 0.999) {
    return {
      code: 'large_upfront',
      severity: 'danger',
      title: 'Full payment before any work',
      detail: 'Paying everything upfront leaves you no protection. Split the job into milestones instead.',
    };
  }
  if (share > UPFRONT_WARNING_SHARE) {
    return {
      code: 'large_upfront',
      severity: 'warning',
      title: `${Math.round(share * 100)}% due before work starts`,
      detail: `Deposits above ${Math.round(UPFRONT_WARNING_SHARE * 100)}% are a common red flag, and some states cap home improvement deposits. Consider a smaller first milestone.`,
    };
  }
  return null;
}

/** Warns when an agreed price is far outside the suggested fair range. */
export function checkPriceOutlier(
  priceCents: number,
  range: { lowCents: number; highCents: number },
  tolerance = 0.25,
): RiskFlag | null {
  if (priceCents > range.highCents * (1 + tolerance)) {
    return {
      code: 'price_outlier',
      severity: 'warning',
      title: 'Price is well above the fair range',
      detail: 'This price is more than 25% above the suggested range. Make sure the scope explains why.',
    };
  }
  if (priceCents < range.lowCents * (1 - tolerance)) {
    return {
      code: 'price_outlier',
      severity: 'warning',
      title: 'Price is well below the fair range',
      detail: 'Very low prices can mean missing scope or a bait-and-switch. Check what is included.',
    };
  }
  return null;
}
