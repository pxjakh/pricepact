import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { Body, Button, Card, Heading, Loading, Notice, Screen } from '@/components/ui';
import { acceptInvite, getInvitePreview, type InvitePreview } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { readableError } from '@/lib/supabase';

const STATE_MESSAGES: Record<Exclude<InvitePreview['state'], 'open'>, string> = {
  accepted: 'This invite was already used. If it was you, sign in to see the job.',
  expired: 'This invite has expired. Ask the contractor to send a new link.',
  cancelled: 'The contractor cancelled this job.',
};

export default function InviteLanding() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const router = useRouter();
  const { session, profile } = useAuth();
  const [invite, setInvite] = useState<InvitePreview | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const here = `/invite/${token}`;

  useEffect(() => {
    getInvitePreview(token)
      .then(setInvite)
      .catch((e) => {
        setError(readableError(e));
        setInvite(null);
      });
  }, [token]);

  async function accept() {
    setBusy(true);
    setError(null);
    try {
      const jobId = await acceptInvite(token);
      router.replace({ pathname: '/jobs/[id]', params: { id: jobId } });
    } catch (e) {
      setError(readableError(e));
    } finally {
      setBusy(false);
    }
  }

  if (invite === undefined) return <Loading />;
  if (invite === null) {
    return (
      <Screen title="Invite">
        <Notice tone="danger" title="Invite not found">
          {error ?? 'This link isn’t valid. Check that you copied the whole link.'}
        </Notice>
      </Screen>
    );
  }

  return (
    <Screen title="You’re invited">
      <Heading>{invite.business_name} invited you to a job</Heading>
      <Card>
        <Heading level={2}>{invite.job_title}</Heading>
        <Body muted>
          {invite.job_trade}
          {invite.job_address ? ` · ${invite.job_address}` : ''}
        </Body>
        <Body>Contractor: {invite.contractor_name}</Body>
        {invite.license_number ? <Body muted>License {invite.license_number} (as entered, not verified)</Body> : null}
        {invite.insurance_provider ? <Body muted>Insured with {invite.insurance_provider} (not verified)</Body> : null}
      </Card>
      <Card>
        <Heading level={2}>How PricePact protects you</Heading>
        <Body muted>
          You set a private maximum price that the contractor never sees. You both sign a plain-language agreement
          before any money moves, and your payments stay held until each part of the work is confirmed.
        </Body>
      </Card>
      {invite.state !== 'open' ? (
        <Notice tone="warning">{STATE_MESSAGES[invite.state]}</Notice>
      ) : !session ? (
        <>
          <Button label="Create an account to join" onPress={() => router.push({ pathname: '/sign-up', params: { next: here } })} />
          <Button
            label="I already have an account"
            variant="secondary"
            onPress={() => router.push({ pathname: '/sign-in', params: { next: here } })}
          />
        </>
      ) : profile?.role === 'contractor' ? (
        <Notice tone="warning">
          You’re signed in with a contractor account. Customers need their own account to join a job.
        </Notice>
      ) : (
        <Button label="Join this job" onPress={accept} loading={busy} />
      )}
      {error ? <Notice tone="danger">{error}</Notice> : null}
    </Screen>
  );
}
