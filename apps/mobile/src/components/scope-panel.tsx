import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge, Body, Button, Card, Field, Heading, Notice } from '@/components/ui';
import { confirmScope, draftScope, getScope, updateScope, type Scope, type ScopeItem } from '@/lib/api';
import { readableError } from '@/lib/supabase';
import { colors, font, space } from '@/lib/theme';

export function ScopePanel({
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
  const [scope, setScope] = useState<Scope | null | undefined>(undefined);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getScope(jobId)
      .then(setScope)
      .catch((e) => setError(readableError(e)));
    // Refresh every few seconds so each side sees the other's edits and confirmation.
    const timer = setInterval(() => {
      getScope(jobId).then((s) => setScope((old) => (s && old && s.version === old.version && s.updated_at === old.updated_at ? old : s)));
    }, 5000);
    return () => clearInterval(timer);
  }, [jobId]);

  if (scope === undefined) return null;

  if (!scope || editing) {
    return (
      <DescribeForm
        jobId={jobId}
        side={side}
        otherName={otherName}
        initial={scope}
        onDone={(s) => {
          setScope(s);
          setEditing(false);
        }}
        onCancel={scope ? () => setEditing(false) : undefined}
      />
    );
  }

  return (
    <ScopeReview
      scope={scope}
      side={side}
      otherName={otherName}
      onChange={setScope}
      onRedo={() => setEditing(true)}
      onAdvance={onAdvance}
      error={error}
      setError={setError}
    />
  );
}

function DescribeForm({
  jobId,
  side,
  otherName,
  initial,
  onDone,
  onCancel,
}: {
  jobId: string;
  side: 'contractor' | 'customer';
  otherName: string;
  initial: Scope | null;
  onDone: (s: Scope) => void;
  onCancel?: () => void;
}) {
  const [request, setRequest] = useState(initial?.customer_request ?? '');
  const [timeline, setTimeline] = useState(initial?.timeline ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (request.trim().length < 20) return setError('Describe the project in at least a sentence or two.');
    setBusy(true);
    setError(null);
    try {
      onDone(await draftScope(jobId, request, timeline));
    } catch (e) {
      setError(readableError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <Heading level={2}>Describe the project</Heading>
      <Body muted>
        {side === 'customer'
          ? 'Say what you want done in your own words: rooms, sizes, materials, anything you already picked out. The Scope Agent turns it into a clear checklist you both confirm.'
          : `Usually ${otherName} describes the project. You can also write it up from your site visit, and they’ll review it.`}
      </Body>
      <Field
        label="What do you want done?"
        placeholder="Replace the bathroom vanity with a 36 inch one, retile the floor (about 40 sq ft), and paint the walls…"
        value={request}
        onChangeText={setRequest}
        multiline
      />
      <Field label="When (optional)" placeholder="Before March, weekdays only" value={timeline} onChangeText={setTimeline} />
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Button label={busy ? 'The Scope Agent is writing…' : 'Write the scope with AI'} onPress={submit} loading={busy} />
      {onCancel ? <Button label="Cancel" variant="ghost" onPress={onCancel} /> : null}
    </Card>
  );
}

function ScopeReview({
  scope,
  side,
  otherName,
  onChange,
  onRedo,
  onAdvance,
  error,
  setError,
}: {
  scope: Scope;
  side: 'contractor' | 'customer';
  otherName: string;
  onChange: (s: Scope) => void;
  onRedo: () => void;
  onAdvance: () => void;
  error: string | null;
  setError: (e: string | null) => void;
}) {
  const [newTask, setNewTask] = useState('');
  const [newDetails, setNewDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const mine = side === 'contractor' ? scope.contractor_confirmed_at : scope.customer_confirmed_at;
  const theirs = side === 'contractor' ? scope.customer_confirmed_at : scope.contractor_confirmed_at;

  async function save(items: ScopeItem[]) {
    setBusy(true);
    setError(null);
    try {
      onChange(await updateScope(scope.job_id, { items, exclusions: scope.exclusions }));
    } catch (e) {
      setError(readableError(e));
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      const result = await confirmScope(scope.job_id, scope.version);
      if (result === 'pricing') onAdvance();
      else onChange({ ...scope, [side === 'contractor' ? 'contractor_confirmed_at' : 'customer_confirmed_at']: new Date().toISOString() });
    } catch (e) {
      setError(readableError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <Heading level={2}>Scope of work</Heading>
      <Body>{scope.summary}</Body>
      <View style={styles.list}>
        {scope.items.map((item, i) => (
          <View key={`${i}-${item.task}`} style={styles.item}>
            <View style={{ flex: 1 }}>
              <Text style={styles.itemTitle}>
                {i + 1}. {item.task}
              </Text>
              <Text style={styles.itemMeta}>
                {item.area}
                {item.details ? ` · ${item.details}` : ''}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remove ${item.task}`}
              disabled={busy || scope.items.length <= 1}
              onPress={() => save(scope.items.filter((_, n) => n !== i))}
              style={styles.remove}>
              <Text style={styles.removeText}>Remove</Text>
            </Pressable>
          </View>
        ))}
      </View>
      <Field label="Add an item" placeholder="Install new towel bars" value={newTask} onChangeText={setNewTask} />
      {newTask.trim() ? (
        <>
          <Field label="Details (optional)" placeholder="Brushed nickel, 2 bars" value={newDetails} onChangeText={setNewDetails} />
          <Button
            label="Add to scope"
            variant="secondary"
            loading={busy}
            onPress={async () => {
              await save([...scope.items, { area: scope.items[0]?.area ?? 'Home', task: newTask.trim(), details: newDetails.trim() }]);
              setNewTask('');
              setNewDetails('');
            }}
          />
        </>
      ) : null}
      {scope.exclusions.length ? (
        <>
          <Text style={styles.subhead}>Not included</Text>
          {scope.exclusions.map((x) => (
            <Body key={x} muted>
              • {x}
            </Body>
          ))}
        </>
      ) : null}
      {scope.questions.length ? (
        <Notice tone="warning" title="Settle these before you confirm">
          {scope.questions.map((q) => `• ${q}`).join('\n')}
        </Notice>
      ) : null}
      <View style={styles.badges}>
        <Badge label={mine ? 'You confirmed' : 'You haven’t confirmed'} tone={mine ? 'brand' : 'warning'} />
        <Badge label={theirs ? `${otherName} confirmed` : `${otherName} hasn’t confirmed`} tone={theirs ? 'brand' : 'warning'} />
      </View>
      <Body muted style={{ fontSize: 13 }}>
        Any change clears both confirmations, so you always confirm the same list.
      </Body>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {!mine ? <Button label="This scope is right, confirm it" onPress={confirm} loading={busy} /> : null}
      <Button label="Rewrite with AI" variant="ghost" onPress={onRedo} />
    </Card>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.sm },
  item: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.sm,
    paddingVertical: space.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  itemTitle: { fontFamily: font, fontSize: 16, fontWeight: '600', color: colors.text },
  itemMeta: { fontFamily: font, fontSize: 14, color: colors.textMuted, marginTop: 2 },
  remove: { paddingHorizontal: space.sm, paddingVertical: space.xs },
  removeText: { fontFamily: font, color: colors.danger, fontSize: 14 },
  subhead: { fontFamily: font, fontSize: 15, fontWeight: '700', color: colors.text, marginTop: space.sm },
  badges: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
});
