import { validateEmail } from '@pricepact/shared';
import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { Body, Button, Field, Heading, Notice, Screen } from '@/components/ui';
import { appUrl } from '@/lib/links';
import { readableError, supabase } from '@/lib/supabase';

export default function SignIn() {
  const router = useRouter();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    const emailError = validateEmail(email);
    if (emailError) return setError(emailError);
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (err) return setError(readableError(err));
    router.replace((next as never) || '/');
  }

  async function resetPassword() {
    const emailError = validateEmail(email);
    if (emailError) return setError('Enter your email above first, then tap “Forgot password”.');
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: appUrl('/account') });
    if (err) return setError(readableError(err));
    setError(null);
    setInfo(`If an account exists for ${email.trim()}, a reset link is on its way.`);
  }

  return (
    <Screen title="Sign in">
      <Heading>Welcome back</Heading>
      <Field
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
      />
      <Field
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="current-password"
        onSubmitEditing={submit}
      />
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {info ? <Notice>{info}</Notice> : null}
      <Button label="Sign in" onPress={submit} loading={busy} />
      <Button label="Forgot password" variant="ghost" onPress={resetPassword} />
      <Body muted>
        New here?{' '}
        <Link href={{ pathname: '/sign-up', params: next ? { next } : {} }} style={{ fontWeight: '600' }}>
          Create an account
        </Link>
      </Body>
    </Screen>
  );
}
