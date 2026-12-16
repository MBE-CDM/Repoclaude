import { useColorScheme } from 'react-native';
import { useSettings } from '@/store/settings';

/** Palette validée sur les maquettes : bleu marine, bleu foncé, blanc, rouge en accent. */
const light = {
  bg: '#F4F7FB',
  card: '#FFFFFF',
  text: '#0F1B2D',
  muted: '#5B6B80',
  line: '#E2E8F0',
  soft: '#EEF2F8',
  navy: '#0F2A4A',
  navyDeep: '#0A1F38',
  primary: '#163C80',
  primarySoft: '#E6EEFB',
  red: '#D62839',
  redDark: '#B91C2C',
  redSoft: '#FDECEE',
  up: '#15803D',
  down: '#B91C2C',
  onPrimary: '#FFFFFF',
  headerMuted: '#B9C8DE',
};

const dark: typeof light = {
  bg: '#0B1220',
  card: '#141D2E',
  text: '#EEF2F8',
  muted: '#A9B6CC',
  line: '#24314A',
  soft: '#1B263A',
  navy: '#0A1F38',
  navyDeep: '#06142A',
  primary: '#5B86DA',
  primarySoft: '#1B2B4A',
  red: '#F0505F',
  redDark: '#F2A3AD',
  redSoft: '#2A1A20',
  up: '#4ADE80',
  down: '#F2A3AD',
  onPrimary: '#FFFFFF',
  headerMuted: '#A9B6CC',
};

export type Colors = typeof light;

export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  display: 'SpaceGrotesk_700Bold',
};

export const radius = { sm: 10, md: 14, lg: 18, pill: 999 };
export const space = (n: number) => n * 4;

export function useTheme(): { c: Colors; isDark: boolean } {
  const system = useColorScheme();
  const pref = useSettings((s) => s.theme);
  const isDark = pref === 'dark' || (pref === 'system' && system === 'dark');
  return { c: isDark ? dark : light, isDark };
}
