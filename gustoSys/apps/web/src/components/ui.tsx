import { useEffect, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { X } from 'lucide-react';

type Variante = 'primaire' | 'secondaire' | 'danger' | 'succes' | 'fantome' | 'avertissement';
const VARIANTES: Record<Variante, string> = {
  primaire: 'bg-marque-700 text-white hover:bg-marque-800 active:bg-marque-800 disabled:bg-slate-400',
  secondaire: 'bg-white text-slate-900 ring-1 ring-slate-300 hover:bg-slate-50 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700 dark:hover:bg-slate-700',
  danger: 'bg-red-600 text-white hover:bg-red-700 disabled:bg-slate-400',
  succes: 'bg-emerald-600 text-white hover:bg-emerald-700 disabled:bg-slate-400',
  avertissement: 'bg-amber-500 text-slate-950 hover:bg-amber-400',
  fantome: 'text-slate-700 hover:bg-slate-200 dark:text-slate-200 dark:hover:bg-slate-800',
};

export function Bouton({ variante = 'primaire', grand, className = '', children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante; grand?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex min-h-tactile min-w-tactile select-none items-center justify-center gap-2 rounded-xl px-4 font-semibold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 ${grand ? 'min-h-16 text-lg' : ''} ${VARIANTES[variante]} ${className}`}
    >
      {children}
    </button>
  );
}

export function Modale({ titre, onFermer, children, large, pied }: { titre: ReactNode; onFermer: () => void; children: ReactNode; large?: boolean | 'xl'; pied?: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onFermer();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onFermer]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onFermer()}>
      <div
        role="dialog"
        aria-modal="true"
        className={`flex max-h-[92dvh] w-full min-w-0 flex-col rounded-t-3xl bg-white shadow-2xl dark:bg-slate-900 sm:rounded-3xl ${large === 'xl' ? 'sm:max-w-5xl' : large ? 'sm:max-w-3xl' : 'sm:max-w-lg'}`}
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-3 dark:border-slate-800">
          <h2 className="text-lg font-bold">{titre}</h2>
          <Bouton variante="fantome" onClick={onFermer} aria-label="Fermer">
            <X className="h-6 w-6" />
          </Bouton>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
        {pied && <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-slate-800">{pied}</div>}
      </div>
    </div>
  );
}

export function Badge({ couleur = 'gris', children }: { couleur?: 'gris' | 'rouge' | 'orange' | 'vert' | 'bleu' | 'violet'; children: ReactNode }) {
  const c = {
    gris: 'bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-100',
    rouge: 'bg-red-600 text-white',
    orange: 'bg-amber-400 text-slate-950',
    vert: 'bg-emerald-600 text-white',
    bleu: 'bg-blue-600 text-white',
    violet: 'bg-violet-600 text-white',
  }[couleur];
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${c}`}>{children}</span>;
}

export function Alerte({ type = 'erreur', children }: { type?: 'erreur' | 'info' | 'succes' | 'avertissement'; children: ReactNode }) {
  const c = {
    erreur: 'bg-red-50 text-red-900 ring-red-200 dark:bg-red-950/50 dark:text-red-100 dark:ring-red-900',
    info: 'bg-blue-50 text-blue-900 ring-blue-200 dark:bg-blue-950/50 dark:text-blue-100 dark:ring-blue-900',
    succes: 'bg-emerald-50 text-emerald-900 ring-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-100 dark:ring-emerald-900',
    avertissement: 'bg-amber-50 text-amber-900 ring-amber-200 dark:bg-amber-950/50 dark:text-amber-100 dark:ring-amber-900',
  }[type];
  return <div className={`rounded-xl px-4 py-3 text-sm font-medium ring-1 ${c}`} role={type === 'erreur' ? 'alert' : 'status'}>{children}</div>;
}

export function Onglets<T extends string>({ valeur, onChange, options }: { valeur: T; onChange: (v: T) => void; options: { valeur: T; libelle: ReactNode }[] }) {
  return (
    <div className="flex gap-1 overflow-x-auto rounded-2xl bg-slate-200 p-1 dark:bg-slate-800 sm:flex-wrap" role="tablist">
      {options.map((o) => (
        <button
          key={o.valeur}
          role="tab"
          aria-selected={valeur === o.valeur}
          onClick={() => onChange(o.valeur)}
          className={`min-h-tactile shrink-0 whitespace-nowrap rounded-xl px-4 text-sm font-semibold transition ${valeur === o.valeur ? 'bg-white text-slate-900 shadow dark:bg-slate-950 dark:text-white' : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'}`}
        >
          {o.libelle}
        </button>
      ))}
    </div>
  );
}

export function Champ({ libelle, aide, children }: { libelle: string; aide?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="etiquette">{libelle}</span>
      {children}
      {aide && <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">{aide}</span>}
    </label>
  );
}

export function Kpi({ titre, valeur, sous, ton }: { titre: string; valeur: ReactNode; sous?: ReactNode; ton?: 'bon' | 'mauvais' | 'neutre' }) {
  const c = ton === 'bon' ? 'text-emerald-700 dark:text-emerald-400' : ton === 'mauvais' ? 'text-red-700 dark:text-red-400' : 'text-slate-500 dark:text-slate-400';
  return (
    <div className="carte p-4">
      <div className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">{titre}</div>
      <div className="chiffre mt-1 text-2xl font-extrabold">{valeur}</div>
      {sous && <div className={`chiffre mt-1 text-sm font-semibold ${c}`}>{sous}</div>}
    </div>
  );
}

export function Chargement({ texte = 'Chargement…' }: { texte?: string }) {
  return <div className="flex items-center justify-center p-10 text-slate-500" role="status">{texte}</div>;
}

export function EnTetePage({ titre, children }: { titre: string; children?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-extrabold tracking-tight">{titre}</h1>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}
