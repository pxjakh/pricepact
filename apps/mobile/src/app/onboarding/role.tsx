import type { Role } from '@pricepact/shared';
import { validateRequired } from '@pricepact/shared';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { Body, Button, Card, Field, Heading, Notice, Screen } from '@/components/ui';
import { setRole } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { readableError } from '@/lib/supabase';
import { colors } from '@/lib/theme';

const ROLES: { role: Role; title: string; body: string }[] = [
  {
    role: 'contractor',
    title: 'I run a renovation business',
    body: 'Invite customers, agree on fair prices, and get paid as each milestone is confirmed.',
  },
  {
    role: 'customer',
    title: 'I’m hiring for my home',
    body: 'Usually you’ll join from a contractor’s invite link. Your money stays held until the work is done.',
  },
];

export default function ChooseRole() {
  const router = useRouter();
  const { session, profile, refreshProfile } = useAuth();
  const [name, setName] = useState(profile?.full_name ?? '');
  const [choice, setChoice] = useState<Role | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (profile?.role) router.replace('/');
  }, [profile?.role, router]);

  async function save() {
    const nameError = validateRequired(name, 'your full name', 2, 120);
    if (nameError) return setError(nameError);
    if (!choice || !session) return setError('Pick one option.');
    setBusy(true);
    try {
      await setRole(session.user.id, choice, name);
      await refreshProfile();
      router.replace(choice === 'contractor' ? '/onboarding/business' : '/dashboard');
    } catch (e) {
      setError(readableError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title="Get started">
      <Heading>How will you use PricePact?</Heading>
      <Body muted>You can’t switch this later, so each job always knows who is who.</Body>
      <Field label="Full legal name" hint="Used on agreements you sign" value={name} onChangeText={setName} />
      {ROLES.map((r) => (
        <Card
          key={r.role}
          onPress={() => setChoice(r.role)}
          style={choice === r.role ? { borderColor: colors.brand, borderWidth: 2 } : undefined}>
          <Heading level={2}>{r.title}</Heading>
          <Body muted>{r.body}</Body>
        </Card>
      ))}
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Button label="Continue" onPress={save} loading={busy} disabled={!choice} />
    </Screen>
  );
}
