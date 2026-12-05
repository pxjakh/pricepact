import { Body, Heading, Screen } from '@/components/ui';

export default function SetupNeeded() {
  return (
    <Screen title="Setup needed">
      <Heading>PricePact isn’t connected yet</Heading>
      <Body>
        This copy of the app has no backend settings. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY
        (see docs/SETUP.md in the repository), then restart the app.
      </Body>
    </Screen>
  );
}
