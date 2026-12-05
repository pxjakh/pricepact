import { JOB_STATUS_LABELS } from '@pricepact/shared';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Badge, Body, Card, Heading } from '@/components/ui';
import type { JobWithPeople } from '@/lib/api';

export function JobCard({ job, viewer }: { job: JobWithPeople; viewer: 'contractor' | 'customer' }) {
  const router = useRouter();
  const other =
    viewer === 'contractor'
      ? job.customer?.full_name || 'No customer yet'
      : job.business?.name || job.contractor?.full_name || 'Contractor';
  const waiting = job.status === 'draft' || job.status === 'invited';
  return (
    <Card onPress={() => router.push({ pathname: '/jobs/[id]', params: { id: job.id } })}>
      <View style={styles.row}>
        <Heading level={2}>{job.title}</Heading>
      </View>
      <Body muted>
        {job.trade} · {other}
      </Body>
      <Badge label={JOB_STATUS_LABELS[job.status]} tone={waiting ? 'warning' : 'brand'} />
    </Card>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', justifyContent: 'space-between' } });
