import { createContext, useCallback, useEffect, useMemo, useState } from 'react';

export const THEME_STORAGE_KEY = 'devlayers-theme';

export const ThemeContext = createContext(null);

function readStoredTheme() {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null; // storage blocked: fall back to the system preference
  }
}

function readSystemTheme() {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/**
 * Theme = the user's saved choice if there is one, otherwise the system
 * preference (which is followed live until the user picks). index.html applies
 * the same logic before first paint, so there is no flash.
 */
export function ThemeProvider({ children }) {
  const [stored, setStored] = useState(readStoredTheme);
  const [system, setSystem] = useState(readSystemTheme);
  const theme = stored ?? system;

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    const query = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!query) return undefined;
    const onChange = (event) => setSystem(event.matches ? 'dark' : 'light');
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  const toggleTheme = useCallback(() => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setStored(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      /* not persisted, still applied for this session */
    }
  }, [theme]);

  const value = useMemo(() => ({ theme, toggleTheme }), [theme, toggleTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
