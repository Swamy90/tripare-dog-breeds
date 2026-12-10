import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { Appearance } from 'react-native';
import { createThemeStore, isThemeMode, useThemeStore, type ThemeStorage } from '@/theme/themeStore';
import { ThemeToggle } from '@/theme/ThemeToggle';
import { darkTheme, lightTheme, useTheme } from '@/theme/useTheme';

function memoryStorage(initial: string | null = null): ThemeStorage & { value: string | null } {
  const s = {
    value: initial,
    get: () => s.value,
    set: (v: string) => {
      s.value = v;
    },
  };
  return s;
}

describe('theme store', () => {
  let setColorScheme: jest.SpyInstance;
  beforeEach(() => {
    setColorScheme = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => undefined);
  });
  afterEach(() => setColorScheme.mockRestore());

  it('defaults to dark and applies it to the native appearance', () => {
    const store = createThemeStore(memoryStorage(), 'dark');
    expect(store.getState().mode).toBe('dark');
    expect(setColorScheme).toHaveBeenCalledWith('dark');
  });

  it('a saved choice wins over the default', () => {
    expect(createThemeStore(memoryStorage('light'), 'dark').getState().mode).toBe('light');
  });

  it('ignores an invalid saved value', () => {
    expect(createThemeStore(memoryStorage('purple'), 'dark').getState().mode).toBe('dark');
  });

  it('survives storage that throws', () => {
    const broken: ThemeStorage = {
      get: () => {
        throw new Error('disk');
      },
      set: () => {
        throw new Error('disk');
      },
    };
    const store = createThemeStore(broken, 'dark');
    expect(store.getState().mode).toBe('dark');
    store.getState().setMode('light');
    expect(store.getState().mode).toBe('light');
  });

  it('toggle flips and persists the choice', () => {
    const storage = memoryStorage();
    const store = createThemeStore(storage, 'dark');
    store.getState().toggle(true);
    expect(store.getState().mode).toBe('light');
    expect(storage.value).toBe('light');
    expect(setColorScheme).toHaveBeenLastCalledWith('light');
    store.getState().toggle(false);
    expect(storage.value).toBe('dark');
  });

  it('system mode clears the native override', () => {
    createThemeStore(memoryStorage(), 'dark').getState().setMode('system');
    expect(setColorScheme).toHaveBeenLastCalledWith('unspecified');
  });

  it('isThemeMode narrows unknown values', () => {
    expect(['dark', 'light', 'system', 'auto', null, 1].map(isThemeMode)).toEqual([true, true, true, false, false, false]);
  });
});

describe('useTheme + ThemeToggle', () => {
  afterEach(async () => {
    await act(() => useThemeStore.getState().setMode('dark'));
  });

  it('uses the dark palette by default', async () => {
    const { result } = await renderHook(() => useTheme());
    expect(result.current).toBe(darkTheme);
  });

  it('the header toggle switches to light and back', async () => {
    await render(<ThemeToggle />);
    await fireEvent.press(screen.getByLabelText('Switch to light theme'));
    expect(useThemeStore.getState().mode).toBe('light');
    await fireEvent.press(screen.getByLabelText('Switch to dark theme'));
    expect(useThemeStore.getState().mode).toBe('dark');
  });

  it('switches palette when the mode changes', async () => {
    const { result } = await renderHook(() => useTheme());
    await act(() => useThemeStore.getState().setMode('light'));
    expect(result.current).toBe(lightTheme);
  });
});
