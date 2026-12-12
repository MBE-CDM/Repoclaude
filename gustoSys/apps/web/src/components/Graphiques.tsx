import { useState, type ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatEuro } from '@gustosys/shared';

export const SERIES = ['var(--serie-1)', 'var(--serie-2)', 'var(--serie-3)'];
export const AXE = { stroke: 'var(--graph-grille)', tick: { fill: 'var(--graph-texte-2)', fontSize: 12 } };
export const GRILLE = <CartesianGrid stroke="var(--graph-grille)" strokeDasharray="0" vertical={false} />;
export const STYLE_INFOBULLE = {
  contentStyle: { background: 'var(--graph-surface)', border: '1px solid var(--graph-grille)', borderRadius: 12, color: 'var(--graph-texte)' },
  labelStyle: { color: 'var(--graph-texte)', fontWeight: 700 },
  itemStyle: { color: 'var(--graph-texte)' },
  cursor: { fill: 'var(--graph-grille)', opacity: 0.4 },
};
/** Euros compacts pour les axes : 1 234 € → « 1,2 k€ ». */
export const euroCompact = (cents: number) => (Math.abs(cents) >= 100000 ? `${(cents / 100000).toFixed(1).replace('.', ',')} k€` : `${Math.round(cents / 100)} €`);

/** Carte de graphique avec bascule vers une vue tableau (accessibilité, lecture exacte). */
export function CarteGraphique({ titre, legende, tableau, children, hauteur = 260 }: { titre: string; legende?: ReactNode; tableau: { entetes: string[]; lignes: (string | number)[][] }; children: ReactNode; hauteur?: number }) {
  const [vue, setVue] = useState<'graphique' | 'tableau'>('graphique');
  return (
    <section className="carte p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold">{titre}</h2>
        <div className="flex items-center gap-3">
          {legende}
          <button type="button" className="min-h-tactile rounded-lg px-2 text-xs font-semibold text-slate-500 underline" onClick={() => setVue((v) => (v === 'graphique' ? 'tableau' : 'graphique'))}>
            {vue === 'graphique' ? 'Voir le tableau' : 'Voir le graphique'}
          </button>
        </div>
      </div>
      {vue === 'graphique' ? (
        <div style={{ height: hauteur }}>{children}</div>
      ) : (
        <div className="max-h-80 overflow-y-auto">
          <table className="tableau">
            <thead><tr>{tableau.entetes.map((e, i) => <th key={e} className={i ? 'text-right' : ''}>{e}</th>)}</tr></thead>
            <tbody>{tableau.lignes.map((l, i) => <tr key={i}>{l.map((c, k) => <td key={k} className={k ? 'chiffre text-right' : ''}>{c}</td>)}</tr>)}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function PastilleLegende({ couleur, libelle, trait }: { couleur: string; libelle: string; trait?: boolean }) {
  return (
    <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
      <span style={{ background: couleur, width: trait ? 16 : 10, height: trait ? 2 : 10, borderRadius: trait ? 1 : 3 }} />
      {libelle}
    </span>
  );
}

/** Barres horizontales à une série, valeurs étiquetées en bout de barre. */
export function BarresHorizontales({ donnees, titre, cle = 'valeur', libelle = 'nom', format = formatEuro }: { donnees: Record<string, string | number>[]; titre: string; cle?: string; libelle?: string; format?: (n: number) => string }) {
  const h = Math.max(140, donnees.length * 40 + 30);
  return (
    <CarteGraphique titre={titre} hauteur={h} tableau={{ entetes: ['', 'Montant'], lignes: donnees.map((d) => [String(d[libelle]), format(Number(d[cle]))]) }}>
      <ResponsiveContainer>
        <BarChart data={donnees} layout="vertical" margin={{ left: 8, right: 80, top: 4, bottom: 4 }} barCategoryGap={8}>
          <XAxis type="number" hide />
          <YAxis type="category" dataKey={libelle} width={120} {...AXE} tickLine={false} axisLine={false} />
          <Tooltip {...STYLE_INFOBULLE} formatter={(v: number) => [format(v), '']} />
          <Bar dataKey={cle} fill={SERIES[0]} radius={[0, 4, 4, 0]} maxBarSize={24} isAnimationActive={false}>
            <LabelList dataKey={cle} position="right" formatter={(v: number) => format(v)} style={{ fill: 'var(--graph-texte)', fontSize: 12, fontWeight: 600 }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </CarteGraphique>
  );
}
