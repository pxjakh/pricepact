import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { JobCard } from '@/components/job-card';
import { Body, Button, Card, Heading, Loading, Notice, Screen } from '@/components/ui';
import { getMyBusiness, listMyJobs, type JobWithPeople } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { readableError } from '@/lib/supabase';
import { colors, font, space } from '@/lib/theme';

export default function Dashboard() {
  const router = useRouter();
  const { session, profile } = useAuth();
  const [jobs, setJobs] = useState<JobWithPeople[] | null>(null);
  const [businessName, setBusinessName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isContractor = profile?.role === 'contractor';

  const load = useCallback(async () => {
    if (!session || !profile) return;
    if (!profile.role) {
      router.replace('/onboarding/role');
      return;
    }
    try {
      if (profile.role === 'contractor') {
        const business = await getMyBusiness(session.user.id);
        if (!business) {
          router.replace('/onboarding/business');
          return;
        }
        setBusinessName(business.name);
      }
      setJobs(await listMyJobs());
      setError(null);
    } catch (e) {
      setError(readableError(e));
    }
  }, [session, profile, router]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!jobs && !error) return <Loading />;

  const active = (jobs ?? []).filter((j) => j.status !== 'completed' && j.status !== 'cancelled');
  const done = (jobs ?? []).filter((j) => j.status === 'completed' || j.status === 'cancelled');
  const firstName = profile?.full_name.split(' ')[0] || 'there';

  return (
    <Screen>
      <View style={styles.top}>
        <View style={{ flex: 1 }}>
          <Heading>Hi, {firstName}</Heading>
          <Body muted>{isContractor ? businessName : 'Your renovation jobs'}</Body>
        </View>
        <Pressable accessibilityRole="button" onPress={() => router.push('/account')} style={styles.account}>
          <Text style={styles.accountText}>Account</Text>
        </Pressable>
      </View>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {isContractor ? <Button label="+ New job" onPress={() => router.push('/jobs/new')} /> : null}
      <Heading level={2}>Active jobs</Heading>
      {active.length === 0 ? (
        <Card>
          <Body muted>
            {isContractor
              ? 'No jobs yet. Create one, then send the invite link to your customer.'
              : 'No jobs yet. When a contractor sends you an invite link, open it and the job will show up here.'}
          </Body>
        </Card>
      ) : (
        active.map((job) => <JobCard key={job.id} job={job} viewer={isContractor ? 'contractor' : 'customer'} />)
      )}
      {done.length > 0 ? (
        <>
          <Heading level={2}>Past jobs</Heading>
          {done.map((job) => (
            <JobCard key={job.id} job={job} viewer={isContractor ? 'contractor' : 'customer'} />
          ))}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  account: { paddingVertical: space.sm, paddingHorizontal: space.md },
  accountText: { fontFamily: font, color: colors.brand, fontWeight: '600', fontSize: 16 },
});
