import { JOB_STATUS_LABELS, type Invite, validateEmail } from '@pricepact/shared';
import * as Clipboard from 'expo-clipboard';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Platform, Share, StyleSheet, View } from 'react-native';

import { NegotiationPanel } from '@/components/negotiation-panel';
import { PricePanel } from '@/components/price-panel';
import { ScopePanel } from '@/components/scope-panel';
import { StageTracker } from '@/components/stage-tracker';
import { Badge, Body, Button, Card, Field, Heading, Loading, Notice, Screen } from '@/components/ui';
import { createInvite, deleteDraftJob, getJob, listInvites, type JobWithPeople } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { appUrl } from '@/lib/links';
import { readableError } from '@/lib/supabase';
import { space } from '@/lib/theme';

export default function JobDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { session } = useAuth();
  const [job, setJob] = useState<JobWithPeople | null | undefined>(undefined);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [error, setError] = useState<string | null>(null);

  const isContractor = !!job && job.contractor_id === session?.user.id;

  const load = useCallback(async () => {
    try {
      const j = await getJob(id);
      setJob(j);
      if (j && j.contractor_id === session?.user.id) setInvites(await listInvites(j.id));
    } catch (e) {
      setError(readableError(e));
      setJob(null);
    }
  }, [id, session?.user.id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (job === undefined) return <Loading />;
  if (job === null) {
    return (
      <Screen title="Job">
        <Notice tone="danger" title="Job not found">
          {error ?? 'This job doesn’t exist or you don’t have access to it.'}
        </Notice>
        <Button label="Back to jobs" onPress={() => router.replace('/dashboard')} />
      </Screen>
    );
  }

  return (
    <Screen title={job.title}>
      <Heading>{job.title}</Heading>
      <Badge label={JOB_STATUS_LABELS[job.status]} tone="brand" />
      <StageTracker status={job.status} />
      {job.customer_id ? <DealStage job={job} side={isContractor ? 'contractor' : 'customer'} onChange={load} /> : null}


      <Card>
        <Heading level={2}>Job details</Heading>
        <Row label="Type of work" value={job.trade} />
        <Row label="Address" value={job.address || '—'} />
        <Row label="Contractor" value={`${job.business?.name ?? ''} (${job.contractor?.full_name ?? ''})`} />
        <Row label="Customer" value={job.customer?.full_name ?? 'Not joined yet'} />
        {job.business?.license_number ? <Row label="License" value={`${job.business.license_number} (not verified)`} /> : null}
        {job.business?.insurance_provider ? (
          <Row label="Insurance" value={`${job.business.insurance_provider} (not verified)`} />
        ) : null}
        {job.description ? <Row label="Notes" value={job.description} /> : null}
      </Card>

      {isContractor && !job.customer_id ? (
        <InviteSection jobId={job.id} invites={invites} onChange={load} />
      ) : null}


      {isContractor && !job.customer_id ? (
        <Button
          label="Delete this job"
          variant="ghost"
          onPress={async () => {
            try {
              await deleteDraftJob(job.id);
              router.replace('/dashboard');
            } catch (e) {
              setError(readableError(e));
            }
          }}
        />
      ) : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}
    </Screen>
  );
}

function DealStage({
  job,
  side,
  onChange,
}: {
  job: JobWithPeople;
  side: 'contractor' | 'customer';
  onChange: () => void;
}) {
  const otherName =
    side === 'contractor' ? job.customer?.full_name || 'the customer' : job.business?.name || 'the contractor';
  switch (job.status) {
    case 'scoping':
      return <ScopePanel jobId={job.id} side={side} otherName={otherName} onAdvance={onChange} />;
    case 'pricing':
      return <PricePanel jobId={job.id} side={side} otherName={otherName} onAdvance={onChange} />;
    case 'negotiating':
      return <NegotiationPanel jobId={job.id} side={side} otherName={otherName} onChange={onChange} />;
    case 'signing':
      return (
        <>
          <NegotiationPanel jobId={job.id} side={side} otherName={otherName} onChange={() => {}} />
          <Card>
            <Heading level={2}>Next: sign the agreement</Heading>
            <Body muted>
              The Contract Agent will write a plain-language agreement from the confirmed scope and this price. You’ll
              both review and e-sign it. This step is being built now.
            </Body>
          </Card>
        </>
      );
    default:
      return null;
  }
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Body muted style={styles.rowLabel}>
        {label}
      </Body>
      <Body style={styles.rowValue}>{value}</Body>
    </View>
  );
}

function InviteSection({ jobId, invites, onChange }: { jobId: string; invites: Invite[]; onChange: () => void }) {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const live = invites.find((i) => !i.accepted_at && new Date(i.expires_at) > new Date());
  const link = live ? appUrl(`/invite/${live.token}`) : null;

  async function create() {
    if (email.trim() && validateEmail(email)) return setError(validateEmail(email));
    setBusy(true);
    setError(null);
    try {
      await createInvite(jobId, email.trim() || null);
      onChange();
    } catch (e) {
      setError(readableError(e));
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!link) return;
    await Clipboard.setStringAsync(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <Card>
      <Heading level={2}>Invite your customer</Heading>
      {link ? (
        <>
          <Body muted>Send this link to your customer. It works once and expires in 14 days.</Body>
          <Body selectable style={styles.link}>
            {link}
          </Body>
          <View style={styles.buttons}>
            <Button label={copied ? 'Copied' : 'Copy link'} onPress={copy} style={styles.flex} />
            {Platform.OS !== 'web' ? (
              <Button
                label="Share"
                variant="secondary"
                style={styles.flex}
                onPress={() => Share.share({ message: `Here’s our job on PricePact: ${link}` })}
              />
            ) : null}
          </View>
        </>
      ) : (
        <>
          <Body muted>Create a link your customer opens to join this job.</Body>
          <Field
            label="Customer email (optional)"
            hint="Just for your records. We don’t email it yet."
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
          />
          <Button label="Create invite link" onPress={create} loading={busy} />
        </>
      )}
      {error ? <Notice tone="danger">{error}</Notice> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { gap: 2, paddingVertical: space.xs },
  rowLabel: { fontSize: 13 },
  rowValue: {},
  link: { fontSize: 14, padding: space.sm, backgroundColor: '#F1F3F5', borderRadius: 8 },
  buttons: { flexDirection: 'row', gap: space.sm },
  flex: { flex: 1 },
});
