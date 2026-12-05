import type { RiskFlag } from '@pricepact/shared';
import { Stack } from 'expo-router';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, font, maxWidth, radius, space } from '@/lib/theme';

/** Page wrapper: scrolls, keeps content centred and readable on desktop. */
export function Screen({ title, children, scroll = true }: { title?: string; children: ReactNode; scroll?: boolean }) {
  const body = <View style={styles.inner}>{children}</View>;
  return (
    <SafeAreaView style={styles.safe} edges={['bottom', 'left', 'right']}>
      {title ? <Stack.Screen options={{ title }} /> : null}
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {scroll ? (
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            {body}
          </ScrollView>
        ) : (
          <View style={styles.scroll}>{body}</View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function Heading({ children, level = 1 }: { children: ReactNode; level?: 1 | 2 }) {
  return (
    <Text accessibilityRole="header" style={level === 1 ? styles.h1 : styles.h2}>
      {children}
    </Text>
  );
}

export function Body({
  children,
  muted,
  style,
  selectable,
}: {
  children: ReactNode;
  muted?: boolean;
  style?: object;
  selectable?: boolean;
}) {
  return (
    <Text selectable={selectable} style={[styles.body, muted && styles.muted, style]}>
      {children}
    </Text>
  );
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  loading,
  disabled,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
}) {
  const isDisabled = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        styles[`button_${variant}`],
        pressed && { opacity: 0.85 },
        isDisabled && { opacity: 0.5 },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={variant === 'primary' || variant === 'danger' ? colors.brandText : colors.brand} />
      ) : (
        <Text style={[styles.buttonText, styles[`buttonText_${variant}`]]}>{label}</Text>
      )}
    </Pressable>
  );
}

export function Field({
  label,
  hint,
  error,
  ...input
}: TextInputProps & { label: string; hint?: string; error?: string | null }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.textMuted}
        {...input}
        style={[styles.input, input.multiline && styles.inputMultiline, error ? styles.inputError : null]}
      />
      {error ? (
        <Text accessibilityLiveRegion="polite" style={styles.errorText}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

/** A row of pill buttons for picking one option. */
export function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly T[];
  value: T | null;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.pills} accessibilityRole="radiogroup">
        {options.map((o) => {
          const selected = o === value;
          return (
            <Pressable
              key={o}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => onChange(o)}
              style={[styles.pill, selected && styles.pillSelected]}>
              <Text style={[styles.pillText, selected && styles.pillTextSelected]}>{o}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Card({ children, onPress, style }: { children: ReactNode; onPress?: () => void; style?: ViewStyle }) {
  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [styles.card, pressed && { backgroundColor: colors.brandSoft }, style]}>
        {children}
      </Pressable>
    );
  }
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: 'neutral' | 'brand' | 'warning' }) {
  return (
    <View style={[styles.badge, styles[`badge_${tone}`]]}>
      <Text style={[styles.badgeText, tone === 'brand' && { color: colors.brand }, tone === 'warning' && { color: colors.warning }]}>
        {label}
      </Text>
    </View>
  );
}

export function Notice({ tone = 'info', title, children }: { tone?: 'info' | 'warning' | 'danger'; title?: string; children: ReactNode }) {
  const bg = { info: colors.infoSoft, warning: colors.warningSoft, danger: colors.dangerSoft }[tone];
  const fg = { info: colors.info, warning: colors.warning, danger: colors.danger }[tone];
  return (
    <View accessibilityRole={tone === 'info' ? undefined : 'alert'} style={[styles.notice, { backgroundColor: bg, borderColor: fg }]}>
      {title ? <Text style={[styles.noticeTitle, { color: fg }]}>{title}</Text> : null}
      <Text style={styles.body}>{children}</Text>
    </View>
  );
}

export function RiskFlagCard({ flag }: { flag: RiskFlag }) {
  const tone = flag.severity === 'danger' ? 'danger' : flag.severity === 'warning' ? 'warning' : 'info';
  return (
    <Notice tone={tone} title={flag.title}>
      {flag.detail}
    </Notice>
  );
}

export function Loading() {
  return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={colors.brand} />
    </View>
  );
}

export function Gap({ size = 'md' }: { size?: keyof typeof space }) {
  return <View style={{ height: space[size] }} />;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  scroll: { flexGrow: 1, padding: space.md, alignItems: 'center' },
  inner: { width: '100%', maxWidth, gap: space.md },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  h1: { fontFamily: font, fontSize: 28, fontWeight: '700', color: colors.text, lineHeight: 34 },
  h2: { fontFamily: font, fontSize: 20, fontWeight: '600', color: colors.text, lineHeight: 26 },
  body: { fontFamily: font, fontSize: 16, lineHeight: 23, color: colors.text },
  muted: { color: colors.textMuted },
  button: {
    minHeight: 48,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  button_primary: { backgroundColor: colors.brand },
  button_secondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.brand },
  button_danger: { backgroundColor: colors.danger },
  button_ghost: { backgroundColor: 'transparent' },
  buttonText: { fontFamily: font, fontSize: 16, fontWeight: '600' },
  buttonText_primary: { color: colors.brandText },
  buttonText_secondary: { color: colors.brand },
  buttonText_danger: { color: colors.brandText },
  buttonText_ghost: { color: colors.brand },
  field: { gap: space.xs },
  label: { fontFamily: font, fontSize: 15, fontWeight: '600', color: colors.text },
  hint: { fontFamily: font, fontSize: 14, color: colors.textMuted },
  input: {
    fontFamily: font,
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    fontSize: 16,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  inputMultiline: { minHeight: 110, textAlignVertical: 'top' },
  inputError: { borderColor: colors.danger },
  errorText: { fontFamily: font, fontSize: 14, color: colors.danger },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  pill: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    backgroundColor: colors.surface,
  },
  pillSelected: { backgroundColor: colors.brand, borderColor: colors.brand },
  pillText: { fontFamily: font, fontSize: 15, color: colors.text },
  pillTextSelected: { color: colors.brandText, fontWeight: '600' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.md,
    gap: space.sm,
  },
  badge: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  badge_neutral: { backgroundColor: '#EEF1F4' },
  badge_brand: { backgroundColor: colors.brandSoft },
  badge_warning: { backgroundColor: colors.warningSoft },
  badgeText: { fontFamily: font, fontSize: 13, fontWeight: '600', color: colors.textMuted },
  notice: { borderLeftWidth: 4, borderRadius: radius.sm, padding: space.md, gap: space.xs },
  noticeTitle: { fontFamily: font, fontSize: 15, fontWeight: '700' },
});
