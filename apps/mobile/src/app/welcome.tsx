import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Body, Button, Card, Gap, Heading, Screen } from '@/components/ui';
import { colors, font, space } from '@/lib/theme';

const POINTS = [
  { title: 'Fair price, privately', body: 'Each side sets a private limit. AI agents find a fair price inside both.' },
  { title: 'A clear, locked agreement', body: 'Plain-language terms both of you e-sign. No one can quietly change it.' },
  { title: 'Money held until the work is done', body: 'Pay into a hold for each milestone. It’s released when the job is confirmed.' },
];

export default function Welcome() {
  const router = useRouter();
  return (
    <Screen>
      <Gap size="xl" />
      <Text style={styles.logo}>PricePact</Text>
      <Heading>Agree on the price. Get paid safely.</Heading>
      <Body muted>
        For home renovation jobs where quotes are vague, deposits disappear and honest contractors don’t get paid.
      </Body>
      <View style={styles.points}>
        {POINTS.map((p) => (
          <Card key={p.title}>
            <Heading level={2}>{p.title}</Heading>
            <Body muted>{p.body}</Body>
          </Card>
        ))}
      </View>
      <Button label="Create an account" onPress={() => router.push('/sign-up')} />
      <Button label="I already have an account" variant="secondary" onPress={() => router.push('/sign-in')} />
      <Gap />
      <Body muted style={styles.small}>
        PricePact is a student project for the Fiserv Future Techies 2027 challenge. Payments run in test mode, and
        nothing in the app is legal advice.
      </Body>
    </Screen>
  );
}

const styles = StyleSheet.create({
  logo: { fontFamily: font, fontSize: 18, fontWeight: '800', color: colors.brand, letterSpacing: 0.5 },
  points: { gap: space.sm },
  small: { fontSize: 13, lineHeight: 18 },
});
