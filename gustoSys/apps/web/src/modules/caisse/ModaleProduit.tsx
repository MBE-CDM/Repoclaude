import { useMemo, useState } from 'react';
import { Check, Minus, Plus } from 'lucide-react';
import { formatEuro, type ModeConso } from '@gustosys/shared';
import { Bouton, Modale } from '../../components/ui';
import type { ProduitCatalogue } from '../../lib/types';
import { nouvelleCle, type ComposantChoisi, type LignePanier, type OptionChoisie } from './panier';

const COMMENTAIRES = ['Sans oignons', 'Bien cuite', 'Sans tomate', 'Sauce à part', 'Très chaud', 'Peu de sauce', 'Sans sauce', 'Couper en deux'];

function ChoixOptions({ produit, valeur, onChange, stocks }: { produit: ProduitCatalogue; valeur: OptionChoisie[]; onChange: (o: OptionChoisie[]) => void; stocks: Record<string, number> }) {
  return (
    <>
      {produit.groupesOptions.map((g) => {
        const sel = valeur.filter((o) => o.groupeId === g.groupeId);
        return (
          <div key={g.groupeId} className="mb-4">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="font-bold">{g.nom} : choisissez {g.nbChoix}</h3>
              <span className={`chiffre text-sm font-bold ${sel.length === g.nbChoix ? 'text-emerald-600' : 'text-amber-600'}`}>{sel.length}/{g.nbChoix}</span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {g.choix.map((c) => {
                const n = sel.filter((o) => o.choixId === c.id).length;
                const rupture = c.ingredientId !== null && (stocks[c.ingredientId] ?? 0) < c.quantiteMilli * (n + 1);
                return (
                  <div key={c.id} className={`flex min-h-16 items-center justify-between rounded-2xl px-3 ring-2 ${n ? 'bg-marque-50 ring-marque-600 dark:bg-marque-800/30' : 'ring-slate-200 dark:ring-slate-700'}`}>
                    <button
                      type="button"
                      disabled={(sel.length >= g.nbChoix && g.nbChoix > 1) || (rupture && n === 0)}
                      onClick={() => {
                        if (g.nbChoix === 1) onChange([...valeur.filter((o) => o.groupeId !== g.groupeId), { groupeId: g.groupeId, choixId: c.id, nom: c.nom }]);
                        else if (sel.length < g.nbChoix) onChange([...valeur, { groupeId: g.groupeId, choixId: c.id, nom: c.nom }]);
                      }}
                      className="flex-1 py-2 text-left font-semibold disabled:opacity-40"
                    >
                      {c.nom}
                      {rupture && n === 0 && <span className="block text-xs text-red-600">Rupture</span>}
                    </button>
                    {n > 0 && g.nbChoix > 1 && (
                      <button type="button" aria-label={`Retirer ${c.nom}`} className="flex min-h-tactile min-w-tactile items-center justify-center rounded-xl bg-white dark:bg-slate-800" onClick={() => {
                        const i = valeur.findIndex((o) => o.groupeId === g.groupeId && o.choixId === c.id);
                        onChange(valeur.filter((_, k) => k !== i));
                      }}>
                        <span className="chiffre mr-1 font-bold">{n}</span><Minus className="h-4 w-4" />
                      </button>
                    )}
                    {n > 0 && g.nbChoix === 1 && <Check className="h-6 w-6 text-marque-700" />}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </>
  );
}

/** Configuration d'un article : viandes, suppléments, commentaire, ou composition d'une formule. */
export function ModaleProduit({ produit, produits, mode, initiale, onValider, onFermer, stocks }: {
  produit: ProduitCatalogue;
  produits: Map<number, ProduitCatalogue>;
  mode: ModeConso;
  initiale?: LignePanier;
  stocks: Record<string, number>;
  onValider: (l: LignePanier) => void;
  onFermer: () => void;
}) {
  const [quantite, setQuantite] = useState(initiale?.quantite ?? 1);
  const [options, setOptions] = useState<OptionChoisie[]>(initiale?.options ?? []);
  const [supplements, setSupplements] = useState(initiale?.supplements ?? []);
  const [commentaire, setCommentaire] = useState(initiale?.commentaire ?? '');
  const [composants, setComposants] = useState<ComposantChoisi[]>(initiale?.composants ?? []);
  const dispo = (p: ProduitCatalogue) => (mode === 'SUR_PLACE' ? p.disponibleSurPlace : p.disponibleEmporter);

  const optionsCompletes = produit.groupesOptions.every((g) => options.filter((o) => o.groupeId === g.groupeId).length === g.nbChoix);
  const formuleComplete = !produit.estFormule || produit.etapes.every((e) => {
    const c = composants.find((x) => x.etapeId === e.id);
    if (!c) return false;
    const cp = produits.get(c.produitId);
    return !!cp && cp.groupesOptions.every((g) => c.options.filter((o) => o.groupeId === g.groupeId).length === g.nbChoix);
  });
  const valide = optionsCompletes && formuleComplete && quantite >= 1;
  const prixUnitaire = produit.prixTtcCents + supplements.reduce((s, x) => s + x.prixTtcCents, 0);
  const etapeCourante = useMemo(() => produit.etapes.find((e) => !composants.some((c) => c.etapeId === e.id)), [produit, composants]);

  return (
    <Modale
      titre={`${produit.nom} — ${formatEuro(produit.prixTtcCents)}`}
      onFermer={onFermer}
      large
      pied={
        <div className="flex w-full min-w-0 items-center gap-2">
          <div className="flex shrink-0 items-center gap-1 sm:mr-auto sm:gap-2">
            <Bouton variante="secondaire" onClick={() => setQuantite((q) => Math.max(1, q - 1))} aria-label="Diminuer la quantité"><Minus /></Bouton>
            <span className="chiffre w-8 text-center sm:w-10 text-2xl font-extrabold">{quantite}</span>
            <Bouton variante="secondaire" onClick={() => setQuantite((q) => Math.min(99, q + 1))} aria-label="Augmenter la quantité"><Plus /></Bouton>
          </div>
          <Bouton variante="succes" grand className="min-w-0 flex-1 whitespace-nowrap sm:flex-none" disabled={!valide} onClick={() => onValider({ cle: initiale?.cle ?? nouvelleCle(), produitId: produit.id, nom: produit.nom, quantite, options, supplements, composants, commentaire: commentaire.trim() })}>
            {initiale ? 'Modifier' : 'Ajouter'} · {formatEuro(prixUnitaire * quantite)}
          </Bouton>
        </div>
      }
    >
      {produit.estFormule && (
        <div className="mb-4 space-y-4">
          {produit.etapes.map((e) => {
            const choisi = composants.find((c) => c.etapeId === e.id);
            const cp = choisi ? produits.get(choisi.produitId) : undefined;
            return (
              <section key={e.id} className={`rounded-2xl p-3 ring-2 ${etapeCourante?.id === e.id ? 'ring-marque-600' : 'ring-slate-200 dark:ring-slate-700'}`}>
                <h3 className="mb-2 font-bold">{e.libelle} {choisi && <span className="text-emerald-600">✓ {choisi.nom}</span>}</h3>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {e.produitIds.map((pid) => {
                    const p = produits.get(pid);
                    if (!p || !p.actif) return null;
                    const ok = dispo(p);
                    return (
                      <button key={pid} type="button" disabled={!ok}
                        onClick={() => setComposants((cs) => [...cs.filter((c) => c.etapeId !== e.id), { etapeId: e.id, etape: e.libelle, produitId: pid, nom: p.nom, options: [] }])}
                        className={`min-h-16 rounded-2xl px-3 text-left font-semibold ring-2 disabled:opacity-40 ${choisi?.produitId === pid ? 'bg-marque-50 ring-marque-600 dark:bg-marque-800/30' : 'ring-slate-200 dark:ring-slate-700'}`}>
                        {p.nom}
                        {!ok && <span className="block text-xs text-red-600">Indisponible</span>}
                      </button>
                    );
                  })}
                </div>
                {choisi && cp && cp.groupesOptions.length > 0 && (
                  <div className="mt-3">
                    <ChoixOptions produit={cp} stocks={stocks} valeur={choisi.options} onChange={(o) => setComposants((cs) => cs.map((c) => (c.etapeId === e.id ? { ...c, options: o } : c)))} />
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      <ChoixOptions produit={produit} valeur={options} onChange={setOptions} stocks={stocks} />

      {produit.supplements.length > 0 && (
        <div className="mb-4">
          <h3 className="mb-2 font-bold">Suppléments</h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {produit.supplements.map((s) => {
              const actif = supplements.some((x) => x.id === s.id);
              return (
                <button key={s.id} type="button" aria-pressed={actif}
                  onClick={() => setSupplements((l) => (actif ? l.filter((x) => x.id !== s.id) : [...l, { id: s.id, nom: s.nom, prixTtcCents: s.prixTtcCents }]))}
                  className={`flex min-h-16 items-center justify-between rounded-2xl px-3 font-semibold ring-2 ${actif ? 'bg-emerald-50 ring-emerald-600 dark:bg-emerald-900/30' : 'ring-slate-200 dark:ring-slate-700'}`}>
                  <span>{s.nom}</span>
                  <span className="chiffre text-sm">+{formatEuro(s.prixTtcCents)}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div>
        <h3 className="mb-2 font-bold">Commentaire cuisine</h3>
        <div className="mb-2 flex flex-wrap gap-2">
          {COMMENTAIRES.map((c) => (
            <button key={c} type="button" onClick={() => setCommentaire((v) => (v.includes(c) ? v : v ? `${v}, ${c.toLowerCase()}` : c))} className="min-h-tactile rounded-full bg-slate-100 px-4 text-sm font-semibold dark:bg-slate-800">
              {c}
            </button>
          ))}
        </div>
        <input className="champ" value={commentaire} onChange={(e) => setCommentaire(e.target.value)} maxLength={200} placeholder="Ex. : sans oignons, bien cuite…" aria-label="Commentaire" />
      </div>
    </Modale>
  );
}
