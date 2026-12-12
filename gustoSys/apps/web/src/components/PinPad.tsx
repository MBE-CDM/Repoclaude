import { useEffect, useState } from 'react';
import { Pave } from './Pave';

/** Saisie d'un code PIN à 4 chiffres, validée automatiquement. Clavier physique accepté. */
export function PinPad({ onComplet, erreur, occupe }: { onComplet: (pin: string) => void | Promise<void>; erreur?: string | null; occupe?: boolean }) {
  const [pin, setPin] = useState('');
  useEffect(() => {
    if (pin.length === 4) {
      Promise.resolve(onComplet(pin)).finally(() => setPin(''));
    }
  }, [pin, onComplet]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) setPin((p) => (p.length < 4 ? p + e.key : p));
      if (e.key === 'Backspace') setPin((p) => p.slice(0, -1));
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  return (
    <div className="mx-auto w-full max-w-xs space-y-4">
      <div className="flex justify-center gap-4" aria-label={`${pin.length} chiffres saisis sur 4`}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`h-5 w-5 rounded-full ${i < pin.length ? 'bg-marque-600' : 'bg-slate-300 dark:bg-slate-700'} ${occupe ? 'animate-pulse' : ''}`} />
        ))}
      </div>
      <div className="min-h-6 text-center text-sm font-semibold text-red-600 dark:text-red-400" role="alert">{erreur}</div>
      <Pave onTouche={(t) => setPin((p) => (p.length < 4 ? p + t : p))} onEffacer={() => setPin((p) => p.slice(0, -1))} />
    </div>
  );
}
