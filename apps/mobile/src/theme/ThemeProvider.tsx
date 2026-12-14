import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme, View } from 'react-native';
import { vars } from 'nativewind';
import { themeVars, themes, type Palette, type ThemeName } from '@sambhal/tokens';
import { usePrefs } from '@/prefs/store';

interface ThemeContextValue {
  name: ThemeName;
  palette: Palette;
  /** The colour variables as a style, for content drawn outside this tree (modals on the web) */
  vars: (typeof themeStyles)[ThemeName];
}

/** The palette in use, for the few places that need a colour value instead of a class (status bar, icons). */
export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}

// Turned into NativeWind style objects once, not on every render
const themeStyles = {
  light: vars(themeVars(themes.light)),
  dark: vars(themeVars(themes.dark)),
  highContrast: vars(themeVars(themes.highContrast)),
} satisfies Record<ThemeName, ReturnType<typeof vars>>;

const ThemeContext = createContext<ThemeContextValue>({
  name: 'light',
  palette: themes.light,
  vars: themeStyles.light,
});

/**
 * Sets the token colour variables for the whole app, so `bg-surface` or `text-ink-900` resolve to the
 * right theme: the Settings choice, or the phone's setting when that is "System" (FR-SET-3).
 */
export function ThemeProvider({ name, children }: { name?: ThemeName; children: ReactNode }) {
  const scheme = useColorScheme();
  const choice = usePrefs((s) => s.theme);
  const fromChoice: ThemeName =
    choice === 'system' ? (scheme === 'dark' ? 'dark' : 'light') : choice;
  const active: ThemeName = name ?? fromChoice;
  const value = useMemo(
    () => ({ name: active, palette: themes[active], vars: themeStyles[active] }),
    [active],
  );

  return (
    <ThemeContext.Provider value={value}>
      <View style={themeStyles[active]} className="flex-1 bg-canvas">
        {children}
      </View>
    </ThemeContext.Provider>
  );
}
