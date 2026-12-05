import type { JobStatus } from '@pricepact/shared';
import { StyleSheet, Text, View } from 'react-native';

import { colors, font, space } from '@/lib/theme';

const STAGES: { key: string; label: string; statuses: JobStatus[] }[] = [
  { key: 'invite', label: 'Invite', statuses: ['draft', 'invited'] },
  { key: 'scope', label: 'Scope', statuses: ['scoping'] },
  { key: 'price', label: 'Fair price', statuses: ['pricing', 'negotiating'] },
  { key: 'sign', label: 'Sign', statuses: ['signing'] },
  { key: 'work', label: 'Work and pay', statuses: ['active'] },
  { key: 'done', label: 'Done', statuses: ['completed'] },
];

/** Shows where a job is in the deal, from invite to done. */
export function StageTracker({ status }: { status: JobStatus }) {
  const current = STAGES.findIndex((s) => s.statuses.includes(status));
  return (
    <View
      style={styles.row}
      accessibilityRole="progressbar"
      accessibilityLabel={`Step ${current + 1} of ${STAGES.length}: ${STAGES[current]?.label ?? ''}`}>
      {STAGES.map((s, i) => {
        const state = status === 'cancelled' ? 'todo' : i < current ? 'done' : i === current ? 'now' : 'todo';
        return (
          <View key={s.key} style={styles.step}>
            <View style={[styles.bar, state !== 'todo' && styles.barOn]} />
            <Text style={[styles.label, state === 'now' && styles.labelNow]} numberOfLines={1}>
              {s.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.xs },
  step: { flex: 1, gap: space.xs },
  bar: { height: 6, borderRadius: 3, backgroundColor: colors.border },
  barOn: { backgroundColor: colors.brand },
  label: { fontFamily: font, fontSize: 12, color: colors.textMuted },
  labelNow: { color: colors.brand, fontWeight: '700' },
});
