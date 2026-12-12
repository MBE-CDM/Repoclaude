import { Delete } from 'lucide-react';
import { formatEuro } from '@gustosys/shared';

/** Pavé numérique tactile. */
export function Pave({ onTouche, onEffacer, onValider, libelleValider, extra }: { onTouche: (t: string) => void; onEffacer: () => void; onValider?: () => void; libelleValider?: string; extra?: string }) {
  const touches = ['1', '2', '3', '4', '5', '6', '7', '8', '9', extra ?? '', '0'];
  return (
    <div className="grid grid-cols-3 gap-2">
      {touches.map((t, i) =>
        t ? (
          <button key={i} type="button" onClick={() => onTouche(t)} className="min-h-16 rounded-2xl bg-slate-100 text-2xl font-bold active:scale-95 active:bg-slate-300 dark:bg-slate-800 dark:active:bg-slate-700">
            {t}
          </button>
        ) : (
          <span key={i} />
        ),
      )}
      <button type="button" onClick={onEffacer} aria-label="Effacer" className="flex min-h-16 items-center justify-center rounded-2xl bg-slate-100 active:scale-95 dark:bg-slate-800">
        <Delete className="h-7 w-7" />
      </button>
      {onValider && (
        <button type="button" onClick={onValider} className="col-span-3 min-h-16 rounded-2xl bg-emerald-600 text-xl font-bold text-white active:scale-[0.98]">
          {libelleValider ?? 'Valider'}
        </button>
      )}
    </div>
  );
}

/** Saisie d'un montant en centimes au pavé (« 1 », « 2 », « 5 » → 1,25 €). */
export function SaisieMontant({ cents, onChange, onValider, libelleValider, raccourcis }: { cents: number; onChange: (c: number) => void; onValider?: () => void; libelleValider?: string; raccourcis?: number[] }) {
  return (
    <div className="space-y-3">
      <div className="chiffre rounded-2xl bg-slate-950 px-4 py-3 text-right text-4xl font-extrabold text-emerald-400" aria-live="polite">{formatEuro(cents)}</div>
      {raccourcis && raccourcis.length > 0 && (
        <div className="grid grid-cols-4 gap-2">
          {raccourcis.map((r) => (
            <button key={r} type="button" onClick={() => onChange(r)} className="min-h-tactile rounded-xl bg-blue-50 text-sm font-bold text-blue-900 ring-1 ring-blue-200 active:scale-95 dark:bg-blue-950 dark:text-blue-100 dark:ring-blue-900">
              {formatEuro(r)}
            </button>
          ))}
        </div>
      )}
      <Pave
        extra="00"
        onTouche={(t) => {
          const s = String(cents) + t;
          const v = parseInt(s, 10);
          if (v <= 9_999_999) onChange(v);
        }}
        onEffacer={() => onChange(Math.floor(cents / 10))}
        onValider={onValider}
        libelleValider={libelleValider}
      />
    </div>
  );
}
