'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

export type TillFXTheme = 'light' | 'dark';

interface ThemeContextValue {
  theme: TillFXTheme;
  mounted: boolean;
  setTheme: (next: TillFXTheme) => void;
  toggleTheme: () => void;
}

const STORAGE_KEY = 'tillfx_theme';

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'light',
  mounted: false,
  setTheme: () => {},
  toggleTheme: () => {},
});

function applyThemeToDom(theme: TillFXTheme) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
    root.setAttribute('data-theme', 'dark');
    root.style.colorScheme = 'dark';
  } else {
    root.classList.remove('dark');
    root.setAttribute('data-theme', 'light');
    root.style.colorScheme = 'light';
  }
}

export function TillFXThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<TillFXTheme>('light');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      const initial: TillFXTheme =
        saved === 'dark' || saved === 'light'
          ? saved
          : document.documentElement.classList.contains('dark')
            ? 'dark'
            : 'light';
      setThemeState(initial);
      applyThemeToDom(initial);
    } catch {
      // Ignore storage errors
    } finally {
      setMounted(true);
    }
  }, []);

  const setTheme = useCallback((next: TillFXTheme) => {
    setThemeState(next);
    applyThemeToDom(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next: TillFXTheme = prev === 'dark' ? 'light' : 'dark';
      applyThemeToDom(next);
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, mounted, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTillFXTheme() {
  return useContext(ThemeContext);
}
