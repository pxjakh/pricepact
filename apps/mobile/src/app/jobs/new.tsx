import { TRADES, type Trade, validateRequired } from '@pricepact/shared';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { Body, Button, Choice, Field, Heading, Notice, Screen } from '@/components/ui';
import { createJob, getMyBusiness } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { readableError } from '@/lib/supabase';

export default function NewJob() {
  const router = useRouter();
  const { session } = useAuth();
  const [businessId, setBusinessId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [trade, setTrade] = useState<Trade | null>(null);
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState('');
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!session) return;
    getMyBusiness(session.user.id).then((b) => {
      if (!b) router.replace('/onboarding/business');
      else {
        setBusinessId(b.id);
        setTrade((t) => t ?? b.trade);
      }
    });
  }, [session, router]);

  async function save() {
    const next = {
      title: validateRequired(title, 'a job title', 3, 120),
      address: validateRequired(address, 'the job address', 3, 300),
      trade: trade ? null : 'Pick the type of work.',
    };
    setErrors(next);
    if (Object.values(next).some(Boolean) || !session || !businessId || !trade) return;
    setBusy(true);
    try {
      const job = await createJob({
        businessId,
        contractorId: session.user.id,
        title,
        description,
        address,
        trade,
      });
      router.replace({ pathname: '/jobs/[id]', params: { id: job.id } });
    } catch (e) {
      setFormError(readableError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title="New job">
      <Heading>New job</Heading>
      <Body muted>Start with the basics. You and your customer will define the full scope together next.</Body>
      <Field
        label="Job title"
        placeholder="Kitchen remodel"
        value={title}
        onChangeText={setTitle}
        error={errors.title}
      />
      <Choice label="Type of work" options={TRADES} value={trade} onChange={setTrade} />
      {errors.trade ? <Notice tone="danger">{errors.trade}</Notice> : null}
      <Field
        label="Job address"
        placeholder="123 Main St, Austin, TX"
        value={address}
        onChangeText={setAddress}
        autoComplete="street-address"
        error={errors.address}
      />
      <Field
        label="Notes (optional)"
        hint="What you discussed so far. The customer will see this."
        value={description}
        onChangeText={setDescription}
        multiline
      />
      {formError ? <Notice tone="danger">{formError}</Notice> : null}
      <Button label="Create job" onPress={save} loading={busy} disabled={!businessId} />
    </Screen>
  );
}
