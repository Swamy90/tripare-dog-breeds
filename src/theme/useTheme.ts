import { useColorScheme } from 'react-native';
import { useThemeStore } from './themeStore';

export interface Theme {
  dark: boolean;
  background: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  text: string;
  textMuted: string;
  primary: string;
  primaryText: string;
  skeleton: string;
  warningBg: string;
  warningText: string;
  errorBg: string;
  errorText: string;
  infoBg: string;
  infoText: string;
  scaleEmpty: string;
}

export const lightTheme: Theme = {
  dark: false,
  background: '#F6F7F9',
  surface: '#FFFFFF',
  surfaceAlt: '#EEF1F5',
  border: '#DCE1E8',
  text: '#14181F',
  textMuted: '#5B6573',
  primary: '#2F6FED',
  primaryText: '#FFFFFF',
  skeleton: '#E3E7ED',
  warningBg: '#FFF4D6',
  warningText: '#6B4E00',
  errorBg: '#FDE2E1',
  errorText: '#8A1C17',
  infoBg: '#E3EDFF',
  infoText: '#1D3F8A',
  scaleEmpty: '#DCE1E8',
};

export const darkTheme: Theme = {
  dark: true,
  background: '#0E1116',
  surface: '#171B22',
  surfaceAlt: '#1F252E',
  border: '#2A313C',
  text: '#ECEFF4',
  textMuted: '#9AA4B2',
  primary: '#6E9BFF',
  primaryText: '#0E1116',
  skeleton: '#232A34',
  warningBg: '#3A2F0B',
  warningText: '#FFD978',
  errorBg: '#3D1614',
  errorText: '#FFB4AE',
  infoBg: '#14233F',
  infoText: '#AFC8FF',
  scaleEmpty: '#2A313C',
};

/** Dark by default (EXPO_PUBLIC_DEFAULT_THEME); the header toggle's choice is remembered. */
export function useTheme(): Theme {
  const mode = useThemeStore((s) => s.mode);
  const system = useColorScheme();
  const dark = mode === 'system' ? system !== 'light' : mode === 'dark';
  return dark ? darkTheme : lightTheme;
}
