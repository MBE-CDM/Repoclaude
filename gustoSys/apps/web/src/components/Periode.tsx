import { ajouterJours, jourParis, moisParis, nbJoursDansMois } from '@gustosys/shared';

export interface Periode { du: string; au: string }

export function periodesRapides(): { libelle: string; p: Periode }[] {
  const auj = jourParis();
  const mois = moisParis();
  const [a, m] = mois.split('-').map(Number);
  const moisPrec = m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`;
  return [
    { libelle: 'Aujourd’hui', p: { du: auj, au: auj } },
    { libelle: 'Hier', p: { du: ajouterJours(auj, -1), au: ajouterJours(auj, -1) } },
    { libelle: '7 jours', p: { du: ajouterJours(auj, -6), au: auj } },
    { libelle: 'Ce mois', p: { du: `${mois}-01`, au: auj } },
    { libelle: 'Mois dernier', p: { du: `${moisPrec}-01`, au: `${moisPrec}-${nbJoursDansMois(moisPrec)}` } },
    { libelle: '30 jours', p: { du: ajouterJours(auj, -29), au: auj } },
    { libelle: 'Cette année', p: { du: `${a}-01-01`, au: auj } },
  ];
}

/** Sélecteur de période : raccourcis + dates libres, sur une seule ligne. */
export function SelecteurPeriode({ valeur, onChange }: { valeur: Periode; onChange: (p: Periode) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {periodesRapides().map((r) => {
        const actif = r.p.du === valeur.du && r.p.au === valeur.au;
        return (
          <button key={r.libelle} type="button" onClick={() => onChange(r.p)} aria-pressed={actif}
            className={`min-h-tactile rounded-xl px-3 text-sm font-semibold ${actif ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'bg-white ring-1 ring-slate-300 dark:bg-slate-800 dark:ring-slate-700'}`}>
            {r.libelle}
          </button>
        );
      })}
      <div className="flex w-full items-center gap-2 sm:w-auto">
      <input type="date" className="champ min-w-0 flex-1 sm:w-auto sm:flex-none" value={valeur.du} onChange={(e) => e.target.value && onChange({ du: e.target.value, au: e.target.value > valeur.au ? e.target.value : valeur.au })} aria-label="Du" />
      <span>→</span>
      <input type="date" className="champ min-w-0 flex-1 sm:w-auto sm:flex-none" value={valeur.au} onChange={(e) => e.target.value && onChange({ du: e.target.value < valeur.du ? e.target.value : valeur.du, au: e.target.value })} aria-label="Au" />
      </div>
    </div>
  );
}
