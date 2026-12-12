import { useEffect, useState } from 'react';

export function useTheme() {
  const [sombre, setSombre] = useState(() => document.documentElement.classList.contains('dark'));
  useEffect(() => {
    document.documentElement.classList.toggle('dark', sombre);
    localStorage.setItem('gusto:theme', sombre ? 'sombre' : 'clair');
  }, [sombre]);
  return { sombre, basculer: () => setSombre((s) => !s) };
}
