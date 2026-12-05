import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import { Platform } from 'react-native';

/** Full, shareable URL for a path inside the app, e.g. "/invite/abc". */
export function appUrl(path: string): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const base = (Constants.expoConfig?.experiments?.baseUrl ?? '').replace(/\/$/, '');
    return `${window.location.origin}${base}${path}`;
  }
  return Linking.createURL(path);
}
