import { checkPriceOutlier, formatCents, parseDollarsToCents } from '@pricepact/shared';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Body, Button, Card, Field, Heading, Notice, RiskFlagCard } from '@/components/ui';
import {
  getLatestNegotiation,
  getMyLimit,
  getPriceRange,
  requestPriceRange,
  setMyLimit,
  startNegotiation,
  type Negotiation,
  type PriceRange,
} from '@/lib/api';
import { readableError } from '@/lib/supabase';
import { colors, font, space } from '@/lib/theme';

export function PricePanel({
  jobId,
  side,
  otherName,
  onAdvance,
}: {
  jobId: string;
  side: 'contractor' | 'customer';
  otherName: string;
  onAdvance: () => void;
}) {
  const [range, setRange] = useState<PriceRange | null>(null);
  const [loadingRange, setLoadingRange] = useState(true);
  const [myLimit, setMyLimitState] = useState<number | null>(null);
  const [last, setLast] = useState<Negotiation | null>(null);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [r, limit, neg] = await Promise.all([getPriceRange(jobId), getMyLimit(jobId), getLatestNegotiation(jobId)]);
      setMyLimitState(limit);
      setLast(neg);
      if (limit != null) setInput(String(Math.round(limit / 100)));
      if (r) setRange(r);
      else setRange(await requestPriceRange(jobId)); // first visit: ask the Price Advisor
    } catch (e) {
      setError(readableError(e));
    } finally {
      setLoadingRange(false);
    }
  }, [jobId]);

  useEffect(() => {
    load();
  }, [load]);

  // Notice when the other side's limit starts the negotiation.
  useEffect(() => {
    if (myLimit == null) return;
    const timer = setInterval(async () => {
      const neg = await getLatestNegotiation(jobId).catch(() => null);
      if (neg && neg.id !== last?.id && (neg.status === 'running' || neg.status === 'agreed')) onAdvance();
      else if (neg && neg.id !== last?.id) setLast(neg);
    }, 4000);
    return () => clearInterval(timer);
  }, [jobId, myLimit, last?.id, onAdvance]);

  const cents = parseDollarsToCents(input);
  const outlier =
    range && cents
      ? checkPriceOutlier(cents, { lowCents: range.low_cents, highCents: range.high_cents })
      : null;

  async function saveLimit() {
    if (!cents) return setError('Enter a dollar amount, like 9500.');
    setBusy(true);
    setError(null);
    try {
      const bothSet = await setMyLimit(jobId, cents);
      setMyLimitState(cents);
      if (bothSet) {
        const neg = await startNegotiation(jobId);
        if (neg.status === 'no_overlap') setLast(neg);
        else onAdvance();
      }
    } catch (e) {
      setError(readableError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Card>
        <Heading level={2}>Fair price range</Heading>
        {loadingRange && !range ? (
          <Body muted>The Price Advisor is estimating a fair range for this scope…</Body>
        ) : range ? (
          <>
            <Text style={styles.range}>
              {formatCents(range.low_cents)} to {formatCents(range.high_cents)}
            </Text>
            <Body muted>{range.rationale}</Body>
            <View style={styles.table}>
              {range.breakdown.map((b) => (
                <View key={b.label} style={styles.row}>
                  <Text style={styles.cellLabel}>{b.label}</Text>
                  <Text style={styles.cellValue}>
                    {formatCents(b.low_cents)} to {formatCents(b.high_cents)}
                  </Text>
                </View>
              ))}
            </View>
            {range.assumptions.length ? (
              <Body muted style={styles.small}>
                Assumes: {range.assumptions.join('; ')}
              </Body>
            ) : null}
            <Body muted style={styles.small}>
              Estimated by AI from the confirmed scope and sample cost data. It’s a guide, not a quote.
            </Body>
          </>
        ) : null}
      </Card>

      {range ? (
        <Card>
          <Heading level={2}>{side === 'customer' ? 'Your private maximum' : 'Your private minimum'}</Heading>
          <Body muted>
            {side === 'customer'
              ? `The most you’re willing to pay. ${otherName} never sees this number. Your agent will try to get a lower price.`
              : `The least you’ll take for this job. ${otherName} never sees this number. Your agent will try to get a higher price.`}
          </Body>
          {last?.status === 'no_overlap' ? (
            <Notice tone="warning" title="No deal in range yet">
              {last.summary}
            </Notice>
          ) : null}
          {last?.status === 'declined' ? (
            <Notice tone="warning" title="The last deal was declined">
              Either of you can change your limit, and the agents will negotiate again once you both save.
            </Notice>
          ) : null}
          {last?.status === 'failed' ? <Notice tone="danger">{last.summary}</Notice> : null}
          <Field
            label="Amount in dollars"
            value={input}
            onChangeText={setInput}
            keyboardType="numeric"
            placeholder={side === 'customer' ? String(Math.round(range.high_cents / 100)) : String(Math.round(range.low_cents / 100))}
          />
          {outlier ? <RiskFlagCard flag={outlier} /> : null}
          {error ? <Notice tone="danger">{error}</Notice> : null}
          {myLimit != null ? (
            <Notice>
              Saved: {formatCents(myLimit)}. The negotiation starts when {otherName} saves theirs. Saving again
              updates your limit.
            </Notice>
          ) : null}
          <Button label={myLimit != null ? 'Update my limit' : 'Save my private limit'} onPress={saveLimit} loading={busy} />
        </Card>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  range: { fontFamily: font, fontSize: 26, fontWeight: '700', color: colors.brand },
  table: { borderTopWidth: 1, borderTopColor: colors.border },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: space.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: space.md,
  },
  cellLabel: { fontFamily: font, fontSize: 15, color: colors.text, flex: 1 },
  cellValue: { fontFamily: font, fontSize: 15, color: colors.textMuted },
  small: { fontSize: 13, lineHeight: 18 },
});
