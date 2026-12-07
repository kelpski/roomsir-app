import { useEffect, useState } from 'react';
export type Theme = 'light' | 'dark' | 'system';
export function applyTheme(t: Theme) {
  const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#0b1615' : '#123f3c');
}
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem('rs.theme') as Theme) || 'system');
  useEffect(() => {
    localStorage.setItem('rs.theme', theme);
    applyTheme(theme);
    if (theme !== 'system') return;
    const m = matchMedia('(prefers-color-scheme: dark)');
    const on = () => applyTheme('system');
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [theme]);
  return [theme, setTheme] as const;
}
