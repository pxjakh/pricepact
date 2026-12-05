import { Platform } from 'react-native';

export const colors = {
  brand: '#0F5132',
  brandSoft: '#E8F3EC',
  brandText: '#FFFFFF',
  text: '#11181C',
  textMuted: '#5B6670',
  border: '#D9DEE3',
  surface: '#FFFFFF',
  background: '#F6F8F7',
  danger: '#B42318',
  dangerSoft: '#FEF3F2',
  warning: '#B54708',
  warningSoft: '#FFFAEB',
  info: '#175CD3',
  infoSoft: '#EFF8FF',
} as const;

export const space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;
export const radius = { sm: 8, md: 12, lg: 16 } as const;

/** Content never stretches wider than this on desktop. */
export const maxWidth = 720;

export const font = Platform.select({
  web: 'Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
  default: undefined,
});
