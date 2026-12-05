import { validateEmail, validatePassword, validateRequired } from '@pricepact/shared';
import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { Body, Button, Field, Heading, Notice, Screen } from '@/components/ui';
import { appUrl } from '@/lib/links';
import { readableError, supabase } from '@/lib/supabase';

export default function SignUp() {
  const router = useRouter();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [checkEmail, setCheckEmail] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit() {
    const nextErrors = {
      name: validateRequired(name, 'your full name', 2, 120),
      email: validateEmail(email),
      password: validatePassword(password),
    };
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;
    setBusy(true);
    setFormError(null);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { full_name: name.trim() }, emailRedirectTo: appUrl(next || '/') },
    });
    setBusy(false);
    if (error) return setFormError(readableError(error));
    if (!data.session) return setCheckEmail(true);
    router.replace((next as never) || '/');
  }

  if (checkEmail) {
    return (
      <Screen title="Check your email">
        <Heading>Confirm your email</Heading>
        <Body>
          We sent a link to {email.trim()}. Open it on this device to finish creating your account.
        </Body>
      </Screen>
    );
  }

  return (
    <Screen title="Create account">
      <Heading>Create your account</Heading>
      {next?.startsWith('/invite/') ? (
        <Notice title="You were invited to a job">Create an account to see the job and respond.</Notice>
      ) : null}
      <Field label="Full name" value={name} onChangeText={setName} autoComplete="name" error={errors.name} />
      <Field
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        error={errors.email}
      />
      <Field
        label="Password"
        hint="At least 8 characters"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
        error={errors.password}
        onSubmitEditing={submit}
      />
      {formError ? <Notice tone="danger">{formError}</Notice> : null}
      <Button label="Create account" onPress={submit} loading={busy} />
      <Body muted>
        Already have an account?{' '}
        <Link href={{ pathname: '/sign-in', params: next ? { next } : {} }} style={{ fontWeight: '600' }}>
          Sign in
        </Link>
      </Body>
    </Screen>
  );
}
