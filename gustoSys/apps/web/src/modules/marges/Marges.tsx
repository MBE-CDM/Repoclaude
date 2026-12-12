import { useMemo, useState } from 'react';
import { CartesianGrid, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from 'recharts';
import { Download } from 'lucide-react';
import { formatEuro, formatJour, formatTaux, parseTaux, prixConseille, LIBELLES_CATEGORIE_CHARGE, type QuadrantMenu } from '@gustosys/shared';
import { Alerte, Badge, Bouton, Champ, Chargement, EnTetePage, Kpi } from '../../components/ui';
import { AXE, CarteGraphique, euroCompact, SERIES, STYLE_INFOBULLE } from '../../components/Graphiques';
import { SelecteurPeriode, periodesRapides, type Periode } from '../../components/Periode';
import { telecharger } from '../../lib/api';
import { useDonnees } from '../../lib/useDonnees';
import type { Etablissement } from '../../lib/types';

interface LigneMarge {
  id: number; nom: string; categorie: string; estFormule: boolean; actif: boolean; tauxBp: number;
  prixTtcCents: number; prixHtCents: number; coutMatiereCents: number; margeBruteCents: number; tauxMargeBp: number; foodCostBp: number;
  coefficientCentiemes: number | null; niveau: 'BON' | 'ATTENTION' | 'ALERTE'; prixConseilleTtcCents: number | null;
  quantite: number; caHtCents: number; margeRealiseeCents: number; margeUnitaireCents: number; quadrant: QuadrantMenu; libelleQuadrant: string;
}
interface Produits { produits: LigneMarge[]; topVentes: LigneMarge[]; topMarge: LigneMarge[]; poidsMorts: LigneMarge[] }
interface Global {
  caHtCents: number; caTtcCents: number; coutMatiereCents: number; margeBruteCents: number; tauxMargeBp: number; foodCostBp: number; nbTickets: number;
  charges: { totalHtCents: number; fixesHtCents: number; variablesHtCents: number; totalHorsMatiereHtCents: number; parCategorie: { categorie: keyof typeof LIBELLES_CATEGORIE_CHARGE; montantHtCents: number }[] };
  resultatNetCents: number; seuilRentabilitePeriodeCents: number | null;
  mois: { mois: string; caHtCents: number; chargesFixesHtCents: number; tauxMargeBp: number; seuilRentabiliteCents: number | null; progressionBp: number; atteint: boolean; dateAtteinte: string | null; projectionFinMoisCents: number };
}

const QUADRANTS: Record<QuadrantMenu, { couleur: 'vert' | 'bleu' | 'violet' | 'rouge'; court: string }> = {
  STAR: { couleur: 'vert', court: 'Star' },
  CHEVAL_DE_LABOUR: { couleur: 'bleu', court: 'Cheval de labour' },
  ENIGME: { couleur: 'violet', court: 'Énigme' },
  POIDS_MORT: { couleur: 'rouge', court: 'Poids mort' },
};

export default function Marges() {
  const [periode, setPeriode] = useState<Periode>(periodesRapides()[5].p);
  const q = `du=${periode.du}&au=${periode.au}`;
  const g = useDonnees<Global>(`/marges/global?${q}`, [q]);
  const p = useDonnees<Produits>(`/marges/produits?${q}`, [q]);
  const etab = useDonnees<Etablissement>('/admin/parametres');
  const [cibleSaisie, setCibleSaisie] = useState<string | null>(null);
  const [tri, setTri] = useState<'foodCost' | 'quantite' | 'marge' | 'nom'>('foodCost');
  const cible = parseTaux(cibleSaisie ?? (etab.donnees ? String(etab.donnees.foodCostCibleBp / 100) : '30')) ?? 3000;
  const alerte = etab.donnees?.foodCostAlerteBp ?? 3500;
  const coefCible = etab.donnees?.coefCibleCentiemes ?? 330;

  const lignes = useMemo(() => {
    const l = [...(p.donnees?.produits ?? [])].filter((x) => x.actif || x.quantite);
    const f = { foodCost: (a: LigneMarge, b: LigneMarge) => b.foodCostBp - a.foodCostBp, quantite: (a: LigneMarge, b: LigneMarge) => b.quantite - a.quantite, marge: (a: LigneMarge, b: LigneMarge) => b.margeRealiseeCents - a.margeRealiseeCents, nom: (a: LigneMarge, b: LigneMarge) => a.nom.localeCompare(b.nom) }[tri];
    return l.sort(f);
  }, [p.donnees, tri]);

  const vendus = (p.donnees?.produits ?? []).filter((x) => x.quantite > 0);
  const moyQ = vendus.length ? vendus.reduce((s, x) => s + x.quantite, 0) / vendus.length : 0;
  const moyM = vendus.length ? vendus.reduce((s, x) => s + x.margeUnitaireCents * x.quantite, 0) / Math.max(1, vendus.reduce((s, x) => s + x.quantite, 0)) : 0;

  return (
    <div className="mx-auto max-w-7xl p-4">
      <EnTetePage titre="Marges et rentabilité">
        <Bouton variante="secondaire" onClick={() => telecharger(`/exports/marges.csv?${q}`)}><Download className="h-5 w-5" /> CSV</Bouton>
      </EnTetePage>
      <div className="mb-4"><SelecteurPeriode valeur={periode} onChange={setPeriode} /></div>
      {(g.erreur || p.erreur) && <Alerte>{g.erreur ?? p.erreur}</Alerte>}

      {!g.donnees ? <Chargement /> : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Kpi titre="CA HT" valeur={formatEuro(g.donnees.caHtCents)} sous={`${g.donnees.nbTickets} tickets`} />
            <Kpi titre="Coût matière consommé" valeur={formatEuro(g.donnees.coutMatiereCents)} sous={`Food cost ${formatTaux(g.donnees.foodCostBp)}`} ton={g.donnees.foodCostBp > alerte ? 'mauvais' : g.donnees.foodCostBp > cible ? 'neutre' : 'bon'} />
            <Kpi titre="Marge brute" valeur={formatEuro(g.donnees.margeBruteCents)} sous={`Taux ${formatTaux(g.donnees.tauxMargeBp)}`} />
            <Kpi titre="Charges (hors matière)" valeur={formatEuro(g.donnees.charges.totalHorsMatiereHtCents)} sous={`dont fixes ${formatEuro(g.donnees.charges.fixesHtCents)}`} />
            <Kpi titre="Résultat net estimé" valeur={formatEuro(g.donnees.resultatNetCents)} ton={g.donnees.resultatNetCents >= 0 ? 'bon' : 'mauvais'} sous={g.donnees.resultatNetCents >= 0 ? 'bénéficiaire' : 'déficitaire'} />
          </div>

          <section className="carte mt-4 p-4">
            <h2 className="mb-2 text-lg font-bold">Seuil de rentabilité — mois en cours ({formatJour(g.donnees.mois.mois)})</h2>
            {g.donnees.mois.seuilRentabiliteCents === null ? <p className="text-slate-500">Pas encore de marge mesurée ce mois-ci.</p> : (
              <>
                <p className="text-slate-600 dark:text-slate-300">
                  Charges fixes {formatEuro(g.donnees.mois.chargesFixesHtCents)} ÷ taux de marge brute {formatTaux(g.donnees.mois.tauxMargeBp)} = <strong>{formatEuro(g.donnees.mois.seuilRentabiliteCents)} HT</strong> de CA à réaliser.
                </p>
                <div className="mt-3 h-6 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800" role="progressbar" aria-valuenow={Math.min(100, g.donnees.mois.progressionBp / 100)} aria-valuemin={0} aria-valuemax={100}>
                  <div className="h-full rounded-full" style={{ width: `${Math.min(100, g.donnees.mois.progressionBp / 100)}%`, background: g.donnees.mois.atteint ? 'var(--statut-bon)' : SERIES[0] }} />
                </div>
                <p className="mt-2 font-semibold">
                  CA HT du mois : {formatEuro(g.donnees.mois.caHtCents)} ({formatTaux(g.donnees.mois.progressionBp)} du seuil) —{' '}
                  {g.donnees.mois.atteint ? `✔ seuil atteint le ${formatJour(g.donnees.mois.dateAtteinte!)}` : g.donnees.mois.dateAtteinte ? `atteinte estimée le ${formatJour(g.donnees.mois.dateAtteinte)}` : '⚠ seuil non atteignable ce mois-ci au rythme actuel'}
                  {' '}· Projection fin de mois : {formatEuro(g.donnees.mois.projectionFinMoisCents)} HT
                </p>
              </>
            )}
          </section>
        </>
      )}

      {!p.donnees ? <Chargement /> : (
        <>
          <section className="carte mt-4 overflow-x-auto">
            <div className="flex flex-wrap items-end justify-between gap-3 p-4">
              <h2 className="text-lg font-bold">Marge par produit</h2>
              <div className="flex flex-wrap items-end gap-3">
                <Champ libelle="Food cost cible (%)"><input className="champ w-28" inputMode="decimal" value={cibleSaisie ?? String(cible / 100).replace('.', ',')} onChange={(e) => setCibleSaisie(e.target.value)} /></Champ>
                <Champ libelle="Trier par">
                  <select className="champ" value={tri} onChange={(e) => setTri(e.target.value as typeof tri)}>
                    <option value="foodCost">Food cost</option><option value="quantite">Ventes</option><option value="marge">Marge réalisée</option><option value="nom">Nom</option>
                  </select>
                </Champ>
              </div>
            </div>
            <table className="tableau">
              <thead><tr><th>Produit</th><th className="text-right">Prix TTC</th><th className="text-right">Prix HT</th><th className="text-right">Coût matière</th><th className="text-right">Marge brute</th><th className="text-right">Taux marge</th><th className="text-right">Food cost</th><th className="text-right">Coef.</th><th className="text-right">Prix conseillé</th><th className="text-right">Vendus</th><th className="text-right">Marge réalisée</th><th>Classement</th></tr></thead>
              <tbody>
                {lignes.map((l) => {
                  const conseil = prixConseille(l.coutMatiereCents, cible, l.tauxBp);
                  return (
                    <tr key={l.id}>
                      <td className="font-semibold">{l.nom}<div className="text-xs text-slate-500">{l.categorie}</div></td>
                      <td className="chiffre text-right">{formatEuro(l.prixTtcCents)}</td>
                      <td className="chiffre text-right">{formatEuro(l.prixHtCents)}</td>
                      <td className="chiffre text-right">{formatEuro(l.coutMatiereCents)}</td>
                      <td className="chiffre text-right font-semibold">{formatEuro(l.margeBruteCents)}</td>
                      <td className="chiffre text-right">{formatTaux(l.tauxMargeBp)}</td>
                      <td className={`chiffre text-right font-bold ${l.foodCostBp > alerte ? 'text-red-600 dark:text-red-400' : l.foodCostBp > cible ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                        {l.foodCostBp > alerte ? '▲ ' : ''}{formatTaux(l.foodCostBp)}
                      </td>
                      <td className={`chiffre text-right ${l.coefficientCentiemes !== null && l.coefficientCentiemes < coefCible ? 'font-bold text-red-600 dark:text-red-400' : ''}`}>{l.coefficientCentiemes ? (l.coefficientCentiemes / 100).toFixed(2).replace('.', ',') : '—'}</td>
                      <td className="chiffre text-right">{conseil ? <span className={conseil > l.prixTtcCents ? 'font-bold text-amber-700 dark:text-amber-400' : ''}>{formatEuro(conseil)}</span> : '—'}</td>
                      <td className="chiffre text-right">{l.quantite}</td>
                      <td className="chiffre text-right">{formatEuro(l.margeRealiseeCents)}</td>
                      <td><Badge couleur={QUADRANTS[l.quadrant].couleur}>{QUADRANTS[l.quadrant].court}</Badge></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="p-4 text-xs text-slate-500">Food cost cible {formatTaux(cible)}, alerte au-delà de {formatTaux(alerte)} · coefficient cible ≥ {(coefCible / 100).toFixed(2).replace('.', ',')} · prix conseillé = coût matière ÷ food cost cible, TTC arrondi aux 10 centimes supérieurs. Coût calculé à emporter (boîte incluse) ; pour les formules, sur le premier choix de chaque étape.</p>
          </section>

          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            {[
              { titre: 'Top ventes', liste: p.donnees.topVentes, val: (l: LigneMarge) => `${l.quantite} vendus` },
              { titre: 'Top marge réalisée', liste: p.donnees.topMarge, val: (l: LigneMarge) => formatEuro(l.margeRealiseeCents) },
              { titre: 'Poids morts (peu vendus, peu rentables)', liste: p.donnees.poidsMorts, val: (l: LigneMarge) => `${l.quantite} · ${formatEuro(l.margeUnitaireCents)}/u` },
            ].map((b) => (
              <section key={b.titre} className="carte p-4">
                <h2 className="mb-2 font-bold">{b.titre}</h2>
                {b.liste.length === 0 ? <p className="text-slate-500">Aucun.</p> : (
                  <ol className="space-y-1">{b.liste.map((l, i) => <li key={l.id} className="flex justify-between gap-2"><span><span className="chiffre mr-2 text-slate-400">{i + 1}.</span>{l.nom}</span><span className="chiffre font-semibold">{b.val(l)}</span></li>)}</ol>
                )}
              </section>
            ))}
          </div>

          <div className="mt-4">
            <CarteGraphique
              titre="Matrice popularité × marge"
              hauteur={380}
              tableau={{ entetes: ['Produit', 'Vendus', 'Marge unitaire', 'Classement'], lignes: vendus.map((v) => [v.nom, v.quantite, formatEuro(v.margeUnitaireCents), QUADRANTS[v.quadrant].court]) }}
            >
              <ResponsiveContainer>
                <ScatterChart margin={{ top: 24, right: 24, bottom: 24, left: 8 }}>
                  <CartesianGrid stroke="var(--graph-grille)" />
                  <XAxis type="number" dataKey="quantite" name="Vendus" {...AXE} label={{ value: 'Popularité (quantités vendues)', position: 'insideBottom', offset: -12, fill: 'var(--graph-texte-2)', fontSize: 12 }} />
                  <YAxis type="number" dataKey="margeUnitaireCents" name="Marge unitaire" {...AXE} tickFormatter={euroCompact} width={60} label={{ value: 'Marge unitaire', angle: -90, position: 'insideLeft', fill: 'var(--graph-texte-2)', fontSize: 12 }} />
                  <ZAxis range={[90, 90]} />
                  <ReferenceLine x={moyQ * 0.7} stroke="var(--graph-texte-2)" strokeDasharray="4 4" label={{ value: 'seuil de popularité', fill: 'var(--graph-texte-2)', fontSize: 11, position: 'top' }} />
                  <ReferenceLine y={moyM} stroke="var(--graph-texte-2)" strokeDasharray="4 4" label={{ value: 'marge moyenne', fill: 'var(--graph-texte-2)', fontSize: 11, position: 'insideTopRight' }} />
                  <Tooltip {...STYLE_INFOBULLE} cursor={{ strokeDasharray: '3 3' }}
                    content={({ payload }) => {
                      const v = payload?.[0]?.payload as LigneMarge | undefined;
                      if (!v) return null;
                      return <div className="rounded-xl bg-white p-3 text-sm shadow ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700"><div className="font-bold">{v.nom}</div><div>{v.quantite} vendus · marge {formatEuro(v.margeUnitaireCents)}/u</div><div>{v.libelleQuadrant}</div></div>;
                    }} />
                  <Scatter data={vendus} fill={SERIES[0]} stroke="var(--graph-surface)" strokeWidth={2} isAnimationActive={false} />
                </ScatterChart>
              </ResponsiveContainer>
            </CarteGraphique>
            <p className="mt-2 text-xs text-slate-500">En haut à droite : stars · en bas à droite : chevaux de labour · en haut à gauche : énigmes · en bas à gauche : poids morts.</p>
          </div>
        </>
      )}
    </div>
  );
}
