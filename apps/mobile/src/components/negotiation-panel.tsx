import { checkPriceOutlier, formatCents } from '@pricepact/shared';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Badge, Body, Button, Card, Heading, Notice, RiskFlagCard } from '@/components/ui';
import {
  approveDeal,
  declineDeal,
  getLatestNegotiation,
  getPriceRange,
  listOffers,
  type Negotiation,
  type OfferRow,
  type PriceRange,
} from '@/lib/api';
import { readableError } from '@/lib/supabase';
import { colors, font, radius, space } from '@/lib/theme';

export function NegotiationPanel({
  jobId,
  side,
  otherName,
  onChange,
}: {
  jobId: string;
  side: 'contractor' | 'customer';
  otherName: string;
  onChange: () => void;
}) {
  const [neg, setNeg] = useState<Negotiation | null>(null);
  const [offers, setOffers] = useState<OfferRow[]>([]);
  const [range, setRange] = useState<PriceRange | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const n = await getLatestNegotiation(jobId);
    setNeg(n);
    if (n) setOffers(await listOffers(n.id));
    return n;
  }, [jobId]);

  useEffect(() => {
    getPriceRange(jobId).then(setRange).catch(() => {});
    load().catch((e) => setError(readableError(e)));
    // Watch offers arrive while the agents are working, and the other side's approval after.
    const timer = setInterval(() => {
      load()
        .then((n) => {
          if (!n || n.status === 'failed' || n.status === 'declined' || n.status === 'approved') onChange();
        })
        .catch(() => {});
    }, 1500);
    return () => clearInterval(timer);
  }, [jobId, load, onChange]);

  if (!neg) return null;

  const mineApproved = side === 'contractor' ? neg.contractor_approved_at : neg.customer_approved_at;
  const theirsApproved = side === 'contractor' ? neg.customer_approved_at : neg.contractor_approved_at;
  const outlier =
    neg.final_cents && range ? checkPriceOutlier(neg.final_cents, { lowCents: range.low_cents, highCents: range.high_cents }) : null;

  async function act(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await load();
      onChange();
    } catch (e) {
      setError(readableError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Card>
        <Heading level={2}>Negotiation</Heading>
        <Body muted>
          Your agent and {otherName}’s agent trade offers. Each one only knows its own side’s private limit, and the app
          blocks any offer that would break it.
        </Body>
        <View style={styles.thread}>
          {offers.map((o) => {
            const mine = o.side === side;
            return (
              <View key={o.id} style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
                <Text style={styles.who}>
                  {o.side === 'contractor' ? 'Provider Agent' : 'Customer Agent'}
                  {mine ? ' (yours)' : ''} · round {o.round}
                </Text>
                <Text style={styles.amount}>{formatCents(o.amount_cents)}</Text>
                <Text style={styles.message}>{o.message}</Text>
                {o.automatic ? <Text style={styles.auto}>Automatic offer (AI was unavailable)</Text> : null}
              </View>
            );
          })}
          {neg.status === 'running' ? (
            <View style={styles.working}>
              <ActivityIndicator color={colors.brand} />
              <Body muted>The agents are negotiating…</Body>
            </View>
          ) : null}
        </View>
      </Card>

      {neg.status === 'agreed' || neg.status === 'approved' ? (
        <Card style={{ borderColor: colors.brand, borderWidth: 2 }}>
          <Heading level={2}>Proposed deal</Heading>
          <Text style={styles.final}>{formatCents(neg.final_cents ?? 0)}</Text>
          <Body muted>{neg.summary}</Body>
          {outlier ? <RiskFlagCard flag={outlier} /> : null}
          <View style={styles.badges}>
            <Badge label={mineApproved ? 'You approved' : 'Waiting for you'} tone={mineApproved ? 'brand' : 'warning'} />
            <Badge
              label={theirsApproved ? `${otherName} approved` : `Waiting for ${otherName}`}
              tone={theirsApproved ? 'brand' : 'warning'}
            />
          </View>
          {error ? <Notice tone="danger">{error}</Notice> : null}
          {neg.status === 'agreed' && !mineApproved ? (
            <>
              <Button label="Approve this price" onPress={() => act(() => approveDeal(neg.id))} loading={busy} />
              <Button label="Decline and renegotiate" variant="ghost" onPress={() => act(() => declineDeal(neg.id))} />
            </>
          ) : null}
          <Body muted style={{ fontSize: 13 }}>
            Approving the price doesn’t move any money. Next you’ll both review and sign the written agreement.
          </Body>
        </Card>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  thread: { gap: space.sm },
  bubble: { padding: space.md, borderRadius: radius.md, maxWidth: '88%', gap: 2 },
  mine: { alignSelf: 'flex-end', backgroundColor: colors.brandSoft },
  theirs: { alignSelf: 'flex-start', backgroundColor: '#F1F3F5' },
  who: { fontFamily: font, fontSize: 12, fontWeight: '600', color: colors.textMuted },
  amount: { fontFamily: font, fontSize: 20, fontWeight: '700', color: colors.text },
  message: { fontFamily: font, fontSize: 15, color: colors.text, lineHeight: 21 },
  auto: { fontFamily: font, fontSize: 12, color: colors.warning },
  working: { flexDirection: 'row', gap: space.sm, alignItems: 'center', paddingVertical: space.sm },
  final: { fontFamily: font, fontSize: 32, fontWeight: '800', color: colors.brand },
  badges: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
});
