import { useMemo, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { coutMatiere, formatEuro, formatTaux, indicateursMarge, parseEuro, parseQuantite, LIBELLES_UNITE, type Unite } from '@gustosys/shared';
import { Alerte, Badge, Bouton, Champ, Chargement, Modale } from '../../components/ui';
import { api, messageErreur } from '../../lib/api';
import { useDonnees } from '../../lib/useDonnees';
import type { Catalogue, Etablissement, ProduitCatalogue } from '../../lib/types';

interface Ingredient { id: number; nom: string; unite: Unite; prixAchatHtCents: number; actif: boolean }
interface Supplement { id: number; nom: string; prixTtcCents: number }
interface Groupe { id: number; nom: string }

const TAUX = [{ bp: 550, l: '5,5 %' }, { bp: 1000, l: '10 %' }, { bp: 2000, l: '20 %' }];

function FormProduit({ initial, catalogue, ingredients, supplements, groupes, etab, onFermer, onEnregistre }: {
  initial?: ProduitCatalogue; catalogue: Catalogue; ingredients: Ingredient[]; supplements: Supplement[]; groupes: Groupe[]; etab: Etablissement | null; onFermer: () => void; onEnregistre: () => void;
}) {
  const [f, setF] = useState({
    nom: initial?.nom ?? '', categorieId: initial?.categorieId ?? catalogue.categories[0]?.id ?? 0, prix: initial ? (initial.prixTtcCents / 100).toFixed(2).replace('.', ',') : '',
    tvaSurPlaceBp: initial?.tvaSurPlaceBp ?? 1000, tvaEmporterBp: initial?.tvaEmporterBp ?? 1000, couleur: initial?.couleur ?? '#DC2626', ordre: initial?.ordre ?? 0,
    actif: initial?.actif ?? true, estFormule: initial?.estFormule ?? false,
  });
  const [recette, setRecette] = useState(initial?.recette.map((r) => ({ ingredientId: r.ingredientId, quantite: String(r.quantiteMilli / 1000).replace('.', ','), emporterSeulement: r.emporterSeulement })) ?? []);
  const [supIds, setSupIds] = useState<number[]>(initial?.supplements.map((s) => s.id) ?? []);
  const [groupesOpt, setGroupesOpt] = useState(initial?.groupesOptions.map((g) => ({ groupeId: g.groupeId, nbChoix: g.nbChoix })) ?? []);
  const [etapes, setEtapes] = useState(initial?.etapes.map((e) => ({ libelle: e.libelle, produitIds: e.produitIds })) ?? []);
  const [photo, setPhoto] = useState<File | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const prixCents = parseEuro(f.prix);
  const cout = useMemo(() => coutMatiere(recette.flatMap((r) => {
    const i = ingredients.find((x) => x.id === r.ingredientId);
    const q = parseQuantite(r.quantite);
    return i && q ? [{ quantiteMilli: q, prixUnitaireHtCents: i.prixAchatHtCents }] : [];
  })), [recette, ingredients]);
  const ind = prixCents !== null && prixCents > 0 && !f.estFormule ? indicateursMarge({ prixTtcCents: prixCents, tauxBp: f.tvaSurPlaceBp, coutMatiereCents: cout, foodCostCibleBp: etab?.foodCostCibleBp ?? 3000, foodCostAlerteBp: etab?.foodCostAlerteBp ?? 3500 }) : null;

  const enregistrer = async () => {
    if (prixCents === null) return setErreur('Prix invalide');
    try {
      const corps = {
        nom: f.nom, categorieId: f.categorieId, prixTtcCents: prixCents, tvaSurPlaceBp: f.tvaSurPlaceBp, tvaEmporterBp: f.tvaEmporterBp, couleur: f.couleur, ordre: f.ordre,
        actif: f.actif, estFormule: f.estFormule, photoUrl: initial?.photoUrl ?? null,
        recette: recette.filter((r) => r.ingredientId).map((r) => {
          const q = parseQuantite(r.quantite);
          if (!q || q <= 0) throw new Error('Quantité de recette invalide');
          return { ingredientId: r.ingredientId, quantiteMilli: q, emporterSeulement: r.emporterSeulement };
        }),
        supplementIds: supIds, groupesOptions: groupesOpt, etapes: f.estFormule ? etapes : [],
      };
      const p = await api<ProduitCatalogue>(initial ? `/admin/produits/${initial.id}` : '/admin/produits', { methode: initial ? 'PUT' : 'POST', corps });
      if (photo) {
        const fd = new FormData();
        fd.append('photo', photo);
        await api(`/admin/produits/${p.id}/photo`, { formulaire: fd });
      }
      onEnregistre();
    } catch (e) {
      setErreur(messageErreur(e));
    }
  };

  return (
    <Modale titre={initial ? `Modifier ${initial.nom}` : 'Nouveau produit'} large="xl" onFermer={onFermer} pied={<Bouton onClick={enregistrer}>Enregistrer</Bouton>}>
      <div className="grid gap-3 sm:grid-cols-3">
        <Champ libelle="Nom"><input className="champ" value={f.nom} onChange={(e) => setF({ ...f, nom: e.target.value })} /></Champ>
        <Champ libelle="Catégorie"><select className="champ" value={f.categorieId} onChange={(e) => setF({ ...f, categorieId: Number(e.target.value) })}>{catalogue.categories.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}</select></Champ>
        <Champ libelle="Prix de vente TTC (€)" aide={initial && prixCents !== initial.prixTtcCents ? 'Modification de prix tracée dans le journal d’audit' : undefined}><input className="champ" inputMode="decimal" value={f.prix} onChange={(e) => setF({ ...f, prix: e.target.value })} /></Champ>
        <Champ libelle="TVA sur place"><select className="champ" value={f.tvaSurPlaceBp} onChange={(e) => setF({ ...f, tvaSurPlaceBp: Number(e.target.value) })}>{TAUX.map((t) => <option key={t.bp} value={t.bp}>{t.l}</option>)}</select></Champ>
        <Champ libelle="TVA à emporter / livraison"><select className="champ" value={f.tvaEmporterBp} onChange={(e) => setF({ ...f, tvaEmporterBp: Number(e.target.value) })}>{TAUX.map((t) => <option key={t.bp} value={t.bp}>{t.l}</option>)}</select></Champ>
        <div className="grid grid-cols-2 gap-3">
          <Champ libelle="Couleur"><input className="champ p-1" type="color" value={f.couleur} onChange={(e) => setF({ ...f, couleur: e.target.value })} /></Champ>
          <Champ libelle="Ordre"><input className="champ" type="number" value={f.ordre} onChange={(e) => setF({ ...f, ordre: Number(e.target.value) })} /></Champ>
        </div>
        <Champ libelle="Photo"><input className="champ py-2" type="file" accept="image/*" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} /></Champ>
        <label className="flex items-center gap-3 pt-6"><input type="checkbox" className="h-6 w-6" checked={f.actif} onChange={(e) => setF({ ...f, actif: e.target.checked })} /> Actif (visible en caisse)</label>
        <label className="flex items-center gap-3 pt-6"><input type="checkbox" className="h-6 w-6" checked={f.estFormule} onChange={(e) => setF({ ...f, estFormule: e.target.checked })} /> Formule (menu)</label>
      </div>

      {f.estFormule ? (
        <section className="mt-5">
          <h3 className="mb-2 font-bold">Étapes de la formule</h3>
          <p className="mb-2 text-sm text-slate-500">Le prix de la formule est réparti entre les composants au prorata de leur prix seul, pour appliquer le bon taux de TVA à chacun.</p>
          {etapes.map((e, i) => (
            <div key={i} className="mb-2 rounded-xl p-3 ring-1 ring-slate-200 dark:ring-slate-700">
              <div className="mb-2 flex gap-2">
                <input className="champ" value={e.libelle} placeholder="Ex. : Boisson 33 cl" onChange={(ev) => setEtapes((l) => l.map((x, k) => (k === i ? { ...x, libelle: ev.target.value } : x)))} aria-label="Libellé de l’étape" />
                <Bouton variante="fantome" onClick={() => setEtapes((l) => l.filter((_, k) => k !== i))} aria-label="Supprimer l’étape"><Trash2 className="h-5 w-5" /></Bouton>
              </div>
              <div className="flex flex-wrap gap-2">
                {catalogue.produits.filter((p) => !p.estFormule && p.actif).map((p) => {
                  const actif = e.produitIds.includes(p.id);
                  return <button key={p.id} type="button" aria-pressed={actif} onClick={() => setEtapes((l) => l.map((x, k) => (k === i ? { ...x, produitIds: actif ? x.produitIds.filter((id) => id !== p.id) : [...x.produitIds, p.id] } : x)))} className={`min-h-tactile rounded-full px-3 text-sm font-semibold ring-1 ${actif ? 'bg-marque-700 text-white ring-marque-700' : 'ring-slate-300 dark:ring-slate-700'}`}>{p.nom}</button>;
                })}
              </div>
            </div>
          ))}
          <Bouton variante="secondaire" onClick={() => setEtapes((l) => [...l, { libelle: '', produitIds: [] }])}><Plus className="h-5 w-5" /> Étape</Bouton>
        </section>
      ) : (
        <div className="mt-5 grid gap-5 lg:grid-cols-[3fr_2fr]">
          <section>
            <h3 className="mb-2 font-bold">Fiche recette (décrémente le stock à chaque vente)</h3>
            {recette.map((r, i) => {
              const ing = ingredients.find((x) => x.id === r.ingredientId);
              const maj = (p: Partial<typeof r>) => setRecette((l) => l.map((x, k) => (k === i ? { ...x, ...p } : x)));
              const q = parseQuantite(r.quantite);
              return (
                <div key={i} className="mb-2 grid grid-cols-[2fr_1fr_auto_auto] items-center gap-2">
                  <select className="champ" value={r.ingredientId} onChange={(e) => maj({ ingredientId: Number(e.target.value) })} aria-label="Ingrédient">
                    <option value={0}>Ingrédient…</option>
                    {ingredients.filter((x) => x.actif || x.id === r.ingredientId).map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}
                  </select>
                  <div className="relative">
                    <input className="champ pr-12" inputMode="decimal" value={r.quantite} onChange={(e) => maj({ quantite: e.target.value })} aria-label="Quantité" />
                    <span className="absolute right-3 top-3 text-sm text-slate-500">{ing ? LIBELLES_UNITE[ing.unite] : ''}</span>
                  </div>
                  <label className="flex items-center gap-1 text-xs" title="Consommé seulement à emporter / en livraison (ex. boîte)"><input type="checkbox" className="h-5 w-5" checked={r.emporterSeulement} onChange={(e) => maj({ emporterSeulement: e.target.checked })} /> emporter</label>
                  <span className="chiffre flex items-center gap-1 text-sm">
                    {ing && q ? formatEuro(coutMatiere([{ quantiteMilli: q, prixUnitaireHtCents: ing.prixAchatHtCents }])) : ''}
                    <Bouton variante="fantome" onClick={() => setRecette((l) => l.filter((_, k) => k !== i))} aria-label="Retirer"><Trash2 className="h-5 w-5" /></Bouton>
                  </span>
                </div>
              );
            })}
            <Bouton variante="secondaire" onClick={() => setRecette((l) => [...l, { ingredientId: 0, quantite: '', emporterSeulement: false }])}><Plus className="h-5 w-5" /> Ingrédient</Bouton>

            <h3 className="mb-2 mt-5 font-bold">Suppléments autorisés</h3>
            <div className="flex flex-wrap gap-2">
              {supplements.map((s) => {
                const actif = supIds.includes(s.id);
                return <button key={s.id} type="button" aria-pressed={actif} onClick={() => setSupIds((l) => (actif ? l.filter((x) => x !== s.id) : [...l, s.id]))} className={`min-h-tactile rounded-full px-3 text-sm font-semibold ring-1 ${actif ? 'bg-emerald-600 text-white ring-emerald-600' : 'ring-slate-300 dark:ring-slate-700'}`}>{s.nom} +{formatEuro(s.prixTtcCents)}</button>;
              })}
            </div>

            <h3 className="mb-2 mt-5 font-bold">Choix obligatoires (ex. viandes des tacos)</h3>
            {groupes.map((g) => {
              const sel = groupesOpt.find((x) => x.groupeId === g.id);
              return (
                <div key={g.id} className="flex items-center gap-3">
                  <label className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5" checked={!!sel} onChange={(e) => setGroupesOpt((l) => (e.target.checked ? [...l, { groupeId: g.id, nbChoix: 1 }] : l.filter((x) => x.groupeId !== g.id)))} /> {g.nom}</label>
                  {sel && <label className="flex items-center gap-2 text-sm">nombre : <input className="champ w-20" type="number" min={1} max={5} value={sel.nbChoix} onChange={(e) => setGroupesOpt((l) => l.map((x) => (x.groupeId === g.id ? { ...x, nbChoix: Math.max(1, Math.min(5, Number(e.target.value))) } : x)))} /></label>}
                </div>
              );
            })}
          </section>
          <section className="carte h-fit space-y-1 p-4">
            <h3 className="mb-2 font-bold">Marge en temps réel</h3>
            {!ind ? <p className="text-slate-500">Saisissez un prix.</p> : (
              <>
                <div className="flex justify-between"><span>Prix HT ({formatTaux(f.tvaSurPlaceBp)})</span><span className="chiffre">{formatEuro(ind.prixHtCents)}</span></div>
                <div className="flex justify-between"><span>Coût matière</span><span className="chiffre">{formatEuro(cout)}</span></div>
                <div className="flex justify-between font-bold"><span>Marge brute</span><span className="chiffre">{formatEuro(ind.margeBruteCents)}</span></div>
                <div className="flex justify-between"><span>Taux de marge</span><span className="chiffre">{formatTaux(ind.tauxMargeBp)}</span></div>
                <div className="flex justify-between"><span>Food cost</span><span className={`chiffre font-bold ${ind.niveau === 'ALERTE' ? 'text-red-600' : ind.niveau === 'ATTENTION' ? 'text-amber-600' : 'text-emerald-600'}`}>{formatTaux(ind.foodCostBp)}</span></div>
                <div className="flex justify-between"><span>Coefficient</span><span className="chiffre">{ind.coefficientCentiemes ? (ind.coefficientCentiemes / 100).toFixed(2).replace('.', ',') : '—'}</span></div>
                <div className="flex justify-between"><span>Prix conseillé ({formatTaux(etab?.foodCostCibleBp ?? 3000)})</span><span className="chiffre">{ind.prixConseilleTtcCents ? formatEuro(ind.prixConseilleTtcCents) : '—'}</span></div>
                <p className="pt-2 text-xs text-slate-500">Hors suppléments et choix d’options.</p>
              </>
            )}
          </section>
        </div>
      )}
      {erreur && <div className="mt-3"><Alerte>{erreur}</Alerte></div>}
    </Modale>
  );
}

export function AdminProduits() {
  const cat = useDonnees<Catalogue>('/caisse/catalogue');
  const ingredients = useDonnees<Ingredient[]>('/stock/ingredients');
  const supplements = useDonnees<Supplement[]>('/admin/supplements');
  const groupes = useDonnees<Groupe[]>('/admin/groupes-options');
  const etab = useDonnees<Etablissement>('/admin/parametres');
  const [edition, setEdition] = useState<ProduitCatalogue | 'nouveau' | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [filtre, setFiltre] = useState<number | 0>(0);
  if (!cat.donnees || !ingredients.donnees) return <Chargement />;
  const liste = cat.donnees.produits.filter((p) => !filtre || p.categorieId === filtre);

  const supprimer = async (p: ProduitCatalogue) => {
    if (!confirm(`Supprimer « ${p.nom} » ? S’il a déjà été vendu, il sera seulement désactivé.`)) return;
    try {
      const r = await api<{ desactive?: boolean } | undefined>(`/admin/produits/${p.id}`, { methode: 'DELETE' });
      setMessage(r?.desactive ? `« ${p.nom} » a un historique de ventes : il a été désactivé.` : `« ${p.nom} » supprimé.`);
      cat.recharger();
    } catch (e) {
      setMessage(messageErreur(e));
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <select className="champ w-auto" value={filtre} onChange={(e) => setFiltre(Number(e.target.value))} aria-label="Filtrer par catégorie"><option value={0}>Toutes les catégories</option>{cat.donnees.categories.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}</select>
        <Bouton onClick={() => setEdition('nouveau')}><Plus className="h-5 w-5" /> Produit</Bouton>
      </div>
      {message && <Alerte type="info">{message}</Alerte>}
      <div className="carte overflow-x-auto">
        <table className="tableau">
          <thead><tr><th /><th>Produit</th><th>Catégorie</th><th className="text-right">Prix TTC</th><th className="text-right">TVA place / emp.</th><th className="text-right">Coût matière</th><th className="text-right">Food cost</th><th>État</th><th /></tr></thead>
          <tbody>
            {liste.map((p) => (
              <tr key={p.id} className={p.actif ? '' : 'opacity-50'}>
                <td><span className="block h-8 w-8 rounded-lg" style={{ background: p.couleur }}>{p.photoUrl && <img src={p.photoUrl} alt="" className="h-8 w-8 rounded-lg object-cover" />}</span></td>
                <td className="font-semibold">{p.nom}{p.estFormule && <Badge couleur="violet">Formule</Badge>}</td>
                <td>{p.categorie}</td>
                <td className="chiffre text-right">{formatEuro(p.prixTtcCents)}</td>
                <td className="chiffre text-right">{formatTaux(p.tvaSurPlaceBp)} / {formatTaux(p.tvaEmporterBp)}</td>
                <td className="chiffre text-right">{formatEuro(p.coutMatiereCents)}</td>
                <td className={`chiffre text-right font-bold ${p.marge.niveau === 'ALERTE' ? 'text-red-600' : p.marge.niveau === 'ATTENTION' ? 'text-amber-600' : 'text-emerald-600'}`}>{formatTaux(p.marge.foodCostBp)}</td>
                <td>{!p.actif ? <Badge>Inactif</Badge> : !p.disponibleSurPlace || !p.disponibleEmporter ? <Badge couleur="rouge">Indisponible</Badge> : <Badge couleur="vert">Disponible</Badge>}</td>
                <td className="flex gap-1">
                  <Bouton variante="fantome" aria-label={`Modifier ${p.nom}`} onClick={() => setEdition(p)}><Pencil className="h-5 w-5" /></Bouton>
                  <Bouton variante="fantome" aria-label={`Supprimer ${p.nom}`} onClick={() => supprimer(p)}><Trash2 className="h-5 w-5 text-red-600" /></Bouton>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {edition && (
        <FormProduit initial={edition === 'nouveau' ? undefined : edition} catalogue={cat.donnees} ingredients={ingredients.donnees} supplements={supplements.donnees ?? []} groupes={groupes.donnees ?? []} etab={etab.donnees}
          onFermer={() => setEdition(null)} onEnregistre={() => { setEdition(null); cat.recharger(); }} />
      )}
    </div>
  );
}
