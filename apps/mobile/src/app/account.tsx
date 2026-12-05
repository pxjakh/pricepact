import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Body, Button, Card, Field, Heading, Notice, Screen } from '@/components/ui';
import { updateProfile } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { readableError, supabase } from '@/lib/supabase';

export default function Account() {
  const router = useRouter();
  const { session, profile, refreshProfile, signOut } = useAuth();
  const [name, setName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<{ tone: 'info' | 'danger'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!session) return;
    setBusy(true);
    try {
      await updateProfile(session.user.id, { full_name: name.trim(), phone: phone.trim() || null });
      if (password) {
        if (password.length < 8) throw new Error('New password needs at least 8 characters');
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        setPassword('');
      }
      await refreshProfile();
      setMessage({ tone: 'info', text: 'Saved.' });
    } catch (e) {
      setMessage({ tone: 'danger', text: readableError(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title="Account">
      <Heading>Account</Heading>
      <Card>
        <Body muted>Signed in as {session?.user.email}</Body>
        <Body muted>Account type: {profile?.role === 'contractor' ? 'Contractor' : 'Customer'}</Body>
      </Card>
      <Field label="Full legal name" value={name} onChangeText={setName} />
      <Field label="Phone (optional)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      <Field
        label="New password (optional)"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
      />
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      <Button label="Save" onPress={save} loading={busy} />
      {profile?.role === 'contractor' ? (
        <Button label="Edit business details" variant="secondary" onPress={() => router.push('/onboarding/business')} />
      ) : null}
      <Button
        label="Sign out"
        variant="ghost"
        onPress={async () => {
          await signOut();
          router.replace('/welcome');
        }}
      />
    </Screen>
  );
}
