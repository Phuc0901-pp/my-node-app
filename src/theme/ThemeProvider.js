import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Appearance } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'APP_THEME_V1';

const defaultLight = {
  primary: '#3b82f6',
  bg: '#ffffff',
  text: '#111827',
  card: '#f3f4f6',
  border: '#e5e7eb',
};
const defaultDark = {
  primary: '#60a5fa',
  bg: '#0b0b0b',
  text: '#e5e5e5',
  card: '#151515',
  border: '#262626',
};

const ThemeContext = createContext({
  theme: defaultDark,
  setTheme: () => {},
  resetTheme: () => {},
});

export function ThemeProvider({ children }) {
  const colorScheme = Appearance.getColorScheme();
  const base = colorScheme === 'dark' ? defaultDark : defaultLight;
  const [theme, setThemeState] = useState(base);

  useEffect(() => {
    AsyncStorage.getItem(KEY).then((raw) => {
      if (!raw) return;
      try {
        const saved = JSON.parse(raw);
        setThemeState({ ...base, ...saved });
      } catch {}
    });
  }, []);

  const setTheme = async (partial) => {
    const next = { ...theme, ...partial };
    setThemeState(next);
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
  };
  const resetTheme = async () => {
    const next = base;
    setThemeState(next);
    await AsyncStorage.removeItem(KEY);
  };

  const value = useMemo(() => ({ theme, setTheme, resetTheme }), [theme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
