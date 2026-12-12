import { useState } from 'react';
import { Bar, CartesianGrid, ComposedChart, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ajouterJours, formatEuro, formatJour, formatTaux, jourParis } from '@gustosys/shared';
import { Alerte, Chargement, EnTetePage, Kpi } from '../../components/ui';
import { AXE, BarresHorizontales, CarteGraphique, euroCompact, PastilleLegende, SERIES, STYLE_INFOBULLE } from '../../components/Graphiques';
import { useDonnees } from '../../lib/useDonnees';

interface Stats {
  jour: string; caTtcCents: number; caHtCents: number; nbTickets: number; panierMoyenCents: number; couverts: number;
  parHeure: { heure: number; caTtcCents: number; nbTickets: number }[];
  parCategorie: { categorie: string; caTtcCents: number }[];
  parPaiement: { mode: string; libelle: string; montantCents: number }[];
  parServeur: { nom: string; caTtcCents: number; nbTickets: number }[];
}
interface Tdb { jour: string; estAujourdhui: boolean; courant: Stats; j7: Stats; evolutionCaBp: number | null; evolutionPanierBp: number | null; evolutionTicketsBp: number | null; tendance: { jour: string; caTtcCents: number }[] }

const evo = (bp: number | null) => (bp === null ? 'pas de comparaison' : `${bp >= 0 ? '▲ +' : '▼ '}${formatTaux(bp)} vs J-7`);
const ton = (bp: number | null) => (bp === null ? 'neutre' : bp >= 0 ? 'bon' : 'mauvais');

export default function TableauDeBord() {
  const [jour, setJour] = useState(jourParis());
  const { donnees: d, erreur } = useDonnees<Tdb>(`/dashboard?jour=${jour}`, [jour]);

  return (
    <div className="mx-auto max-w-7xl p-4">
      <EnTetePage titre="Tableau de bord">
        <button type="button" className="min-h-tactile rounded-xl px-3 font-bold ring-1 ring-slate-300 dark:ring-slate-700" onClick={() => setJour(ajouterJours(jour, -1))} aria-label="Jour précédent">‹</button>
        <input type="date" className="champ w-auto" value={jour} max={jourParis()} onChange={(e) => e.target.value && setJour(e.target.value)} aria-label="Jour affiché" />
        <button type="button" className="min-h-tactile rounded-xl px-3 font-bold ring-1 ring-slate-300 disabled:opacity-40 dark:ring-slate-700" disabled={jour >= jourParis()} onClick={() => setJour(ajouterJours(jour, 1))} aria-label="Jour suivant">›</button>
      </EnTetePage>
      {erreur && <Alerte>{erreur}</Alerte>}
      {!d ? <Chargement /> : (
        <div className="space-y-4">
          {d.estAujourdhui && <p className="text-sm text-slate-500">Journée en cours : comparaison avec le {formatJour(d.j7.jour)} à la même heure.</p>}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi titre="CA du jour TTC" valeur={formatEuro(d.courant.caTtcCents)} sous={evo(d.evolutionCaBp)} ton={ton(d.evolutionCaBp)} />
            <Kpi titre="Panier moyen" valeur={formatEuro(d.courant.panierMoyenCents)} sous={evo(d.evolutionPanierBp)} ton={ton(d.evolutionPanierBp)} />
            <Kpi titre="Tickets" valeur={d.courant.nbTickets} sous={evo(d.evolutionTicketsBp)} ton={ton(d.evolutionTicketsBp)} />
            <Kpi titre="Couverts (plats vendus)" valeur={d.courant.couverts} sous={`J-7 : ${d.j7.couverts}`} />
          </div>

          <CarteGraphique
            titre="Ventes par heure"
            legende={<><PastilleLegende couleur={SERIES[0]} libelle={formatJour(d.jour)} /><PastilleLegende couleur={SERIES[1]} libelle={`J-7 (${formatJour(d.j7.jour)})`} trait /></>}
            tableau={{ entetes: ['Heure', 'CA TTC', 'CA J-7'], lignes: d.courant.parHeure.filter((h, i) => h.caTtcCents || d.j7.parHeure[i].caTtcCents).map((h) => [`${h.heure} h`, formatEuro(h.caTtcCents), formatEuro(d.j7.parHeure[h.heure].caTtcCents)]) }}
          >
            <ResponsiveContainer>
              <ComposedChart data={d.courant.parHeure.slice(10, 24).map((h) => ({ heure: `${h.heure} h`, jour: h.caTtcCents, j7: d.j7.parHeure[h.heure].caTtcCents }))} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="var(--graph-grille)" vertical={false} />
                <XAxis dataKey="heure" {...AXE} tickLine={false} />
                <YAxis {...AXE} tickLine={false} axisLine={false} tickFormatter={euroCompact} width={56} allowDecimals={false} domain={[0, (m: number) => Math.max(m, 1000)]} />
                <Tooltip {...STYLE_INFOBULLE} formatter={(v: number, n: string) => [formatEuro(v), n === 'jour' ? formatJour(d.jour) : 'J-7']} />
                <Bar dataKey="jour" fill={SERIES[0]} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                <Line dataKey="j7" stroke={SERIES[1]} strokeWidth={2} dot={{ r: 4, fill: SERIES[1], stroke: 'var(--graph-surface)', strokeWidth: 2 }} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </CarteGraphique>

          <div className="grid gap-4 lg:grid-cols-3">
            <BarresHorizontales titre="Répartition par catégorie (TTC)" donnees={d.courant.parCategorie.map((c) => ({ nom: c.categorie, valeur: c.caTtcCents }))} />
            <BarresHorizontales titre="Par mode de paiement" donnees={d.courant.parPaiement.map((c) => ({ nom: c.libelle, valeur: c.montantCents }))} />
            <BarresHorizontales titre="CA par serveur" donnees={d.courant.parServeur.map((c) => ({ nom: `${c.nom} (${c.nbTickets})`, valeur: c.caTtcCents }))} />
          </div>

          <CarteGraphique titre="CA TTC des 30 derniers jours" tableau={{ entetes: ['Jour', 'CA TTC'], lignes: d.tendance.map((t) => [formatJour(t.jour), formatEuro(t.caTtcCents)]) }}>
            <ResponsiveContainer>
              <LineChart data={d.tendance.map((t) => ({ ...t, libelle: formatJour(t.jour).slice(0, 5) }))} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="var(--graph-grille)" vertical={false} />
                <XAxis dataKey="libelle" {...AXE} tickLine={false} minTickGap={16} />
                <YAxis {...AXE} tickLine={false} axisLine={false} tickFormatter={euroCompact} width={56} allowDecimals={false} domain={[0, (m: number) => Math.max(m, 1000)]} />
                <Tooltip {...STYLE_INFOBULLE} cursor={{ stroke: 'var(--graph-texte-2)', strokeWidth: 1 }} formatter={(v: number) => [formatEuro(v), 'CA TTC']} />
                <Line dataKey="caTtcCents" stroke={SERIES[0]} strokeWidth={2} dot={false} activeDot={{ r: 5, stroke: 'var(--graph-surface)', strokeWidth: 2 }} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </CarteGraphique>
        </div>
      )}
    </div>
  );
}
