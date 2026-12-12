import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, PackagePlus, Pencil, Plus, ClipboardCheck, Trash2, Printer } from 'lucide-react';
import { formatDate, formatDateHeure, formatEuro, formatJour, formatQuantite, parseEuro, parseQuantite, UNITES, LIBELLES_UNITE, type Unite } from '@gustosys/shared';
import { Alerte, Badge, Bouton, Champ, Chargement, EnTetePage, Modale, Onglets } from '../../components/ui';
import { api, messageErreur } from '../../lib/api';
import { useDonnees } from '../../lib/useDonnees';
import { useSession } from '../../lib/session';
import { Imprimer } from '../caisse/Impression';

interface Ingredient {
  id: number; nom: string; unite: Unite; stockMilli: number; seuilMilli: number; prixAchatHtCents: number; fournisseurId: number | null; dlc: string | null; actif: boolean;
  fournisseur: { id: number; nom: string } | null; valeurStockHtCents: number;
  statut: { niveau: 'OK' | 'BAS' | 'RUPTURE'; dlcProche: boolean; dlcDepassee: boolean; joursAvantDlc: number | null };
}
interface Alertes { total: number; rupture: Ingredient[]; bas: Ingredient[]; dlc: Ingredient[]; produitsIndisponibles: { id: number; nom: string; surPlace: boolean; emporter: boolean }[] }
interface Courses { lignes: { ingredientId: number; nom: string; unite: Unite; stockMilli: number; seuilMilli: number; quantiteSuggereeMilli: number; prixUnitaireHtCents: number; coutEstimeHtCents: number; niveau: string }[]; totalEstimeHtCents: number; parFournisseur: { fournisseur: string; lignes: Courses['lignes']; totalHtCents: number }[] }

const notifierStock = () => window.dispatchEvent(new Event('gusto:stock-modifie'));

function BadgeStatut({ i }: { i: Ingredient }) {
  return (
    <span className="flex flex-wrap gap-1">
      {i.statut.niveau === 'RUPTURE' && <Badge couleur="rouge">Rupture</Badge>}
      {i.statut.niveau === 'BAS' && <Badge couleur="orange">Stock bas</Badge>}
      {i.statut.niveau === 'OK' && <Badge couleur="vert">OK</Badge>}
      {i.statut.dlcDepassee && <Badge couleur="rouge">DLC dépassée</Badge>}
      {i.statut.dlcProche && <Badge couleur="orange">DLC J-{i.statut.joursAvantDlc}</Badge>}
    </span>
  );
}

function FormIngredient({ initial, fournisseurs, onFermer, onEnregistre }: { initial?: Ingredient; fournisseurs: { id: number; nom: string }[]; onFermer: () => void; onEnregistre: () => void }) {
  const [f, setF] = useState({
    nom: initial?.nom ?? '', unite: (initial?.unite ?? 'KG') as Unite,
    stock: initial ? String(initial.stockMilli / 1000).replace('.', ',') : '0', seuil: initial ? String(initial.seuilMilli / 1000).replace('.', ',') : '',
    prix: initial ? (initial.prixAchatHtCents / 100).toFixed(2).replace('.', ',') : '', fournisseurId: initial?.fournisseurId ?? null as number | null, dlc: initial?.dlc ?? '', actif: initial?.actif ?? true,
  });
  const [erreur, setErreur] = useState<string | null>(null);
  const enregistrer = async () => {
    const seuilMilli = parseQuantite(f.seuil);
    const prix = parseEuro(f.prix);
    const stockMilli = parseQuantite(f.stock);
    if (seuilMilli === null || prix === null || (!initial && stockMilli === null)) return setErreur('Vérifiez le seuil, le prix et le stock (nombres).');
    const corps = { nom: f.nom, unite: f.unite, seuilMilli, prixAchatHtCents: prix, fournisseurId: f.fournisseurId, dlc: f.dlc || null, actif: f.actif, ...(initial ? {} : { stockMilli }) };
    try {
      await api(initial ? `/stock/ingredients/${initial.id}` : '/stock/ingredients', { methode: initial ? 'PUT' : 'POST', corps });
      notifierStock();
      onEnregistre();
    } catch (e) {
      setErreur(messageErreur(e));
    }
  };
  return (
    <Modale titre={initial ? `Modifier ${initial.nom}` : 'Nouvel ingrédient'} onFermer={onFermer} pied={<Bouton onClick={enregistrer}>Enregistrer</Bouton>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Champ libelle="Nom"><input className="champ" value={f.nom} onChange={(e) => setF({ ...f, nom: e.target.value })} /></Champ>
        <Champ libelle="Unité"><select className="champ" value={f.unite} onChange={(e) => setF({ ...f, unite: e.target.value as Unite })}>{UNITES.map((u) => <option key={u} value={u}>{LIBELLES_UNITE[u]}</option>)}</select></Champ>
        {!initial && <Champ libelle={`Stock initial (${LIBELLES_UNITE[f.unite]})`}><input className="champ" inputMode="decimal" value={f.stock} onChange={(e) => setF({ ...f, stock: e.target.value })} /></Champ>}
        <Champ libelle={`Seuil d’alerte (${LIBELLES_UNITE[f.unite]})`}><input className="champ" inputMode="decimal" value={f.seuil} onChange={(e) => setF({ ...f, seuil: e.target.value })} /></Champ>
        <Champ libelle={`Prix d’achat HT (€ / ${LIBELLES_UNITE[f.unite]})`}><input className="champ" inputMode="decimal" value={f.prix} onChange={(e) => setF({ ...f, prix: e.target.value })} /></Champ>
        <Champ libelle="Fournisseur"><select className="champ" value={f.fournisseurId ?? ''} onChange={(e) => setF({ ...f, fournisseurId: e.target.value ? Number(e.target.value) : null })}><option value="">—</option>{fournisseurs.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}</select></Champ>
        <Champ libelle="DLC (facultative)"><input className="champ" type="date" value={f.dlc} onChange={(e) => setF({ ...f, dlc: e.target.value })} /></Champ>
        <label className="flex items-center gap-3 pt-6"><input type="checkbox" className="h-6 w-6" checked={f.actif} onChange={(e) => setF({ ...f, actif: e.target.checked })} /> Actif</label>
      </div>
      {initial && <p className="mt-3 text-sm text-slate-500">Le stock ne se modifie pas ici : utilisez une réception, une perte ou un inventaire (traçabilité).</p>}
      {erreur && <div className="mt-3"><Alerte>{erreur}</Alerte></div>}
    </Modale>
  );
}

function FormReception({ ingredients, onFermer, onEnregistre }: { ingredients: Ingredient[]; onFermer: () => void; onEnregistre: () => void }) {
  const [reference, setReference] = useState('');
  const [lignes, setLignes] = useState([{ ingredientId: 0, quantite: '', prix: '', dlc: '' }]);
  const [erreur, setErreur] = useState<string | null>(null);
  const enregistrer = async () => {
    try {
      const l = lignes.filter((x) => x.ingredientId).map((x) => {
        const q = parseQuantite(x.quantite);
        if (!q || q <= 0) throw new Error('Quantité invalide');
        const prix = x.prix ? parseEuro(x.prix) : undefined;
        if (prix === null) throw new Error('Prix invalide');
        return { ingredientId: x.ingredientId, quantiteMilli: q, prixUnitaireHtCents: prix, dlc: x.dlc || undefined };
      });
      if (!l.length) throw new Error('Ajoutez au moins une ligne');
      await api('/stock/entrees', { corps: { reference: reference || undefined, lignes: l } });
      notifierStock();
      onEnregistre();
    } catch (e) {
      setErreur(messageErreur(e));
    }
  };
  return (
    <Modale titre="Réception de livraison" large onFermer={onFermer} pied={<Bouton variante="succes" onClick={enregistrer}>Enregistrer l’entrée</Bouton>}>
      <Champ libelle="Référence (bon de livraison, facture)"><input className="champ" value={reference} onChange={(e) => setReference(e.target.value)} /></Champ>
      <div className="mt-4 space-y-2">
        {lignes.map((l, i) => {
          const ing = ingredients.find((x) => x.id === l.ingredientId);
          const maj = (p: Partial<typeof l>) => setLignes((ls) => ls.map((x, k) => (k === i ? { ...x, ...p } : x)));
          return (
            <div key={i} className="grid grid-cols-2 gap-2 rounded-xl p-2 ring-1 ring-slate-200 dark:ring-slate-700 sm:grid-cols-[2fr_1fr_1fr_1fr_auto]">
              <select className="champ col-span-2 sm:col-span-1" value={l.ingredientId} onChange={(e) => maj({ ingredientId: Number(e.target.value), prix: '' })} aria-label="Ingrédient">
                <option value={0}>Ingrédient…</option>
                {ingredients.filter((x) => x.actif).map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}
              </select>
              <input className="champ" inputMode="decimal" placeholder={`Qté ${ing ? LIBELLES_UNITE[ing.unite] : ''}`} value={l.quantite} onChange={(e) => maj({ quantite: e.target.value })} aria-label="Quantité" />
              <input className="champ" inputMode="decimal" placeholder={ing ? `PU HT ${(ing.prixAchatHtCents / 100).toFixed(2).replace('.', ',')}` : 'PU HT'} value={l.prix} onChange={(e) => maj({ prix: e.target.value })} aria-label="Prix unitaire HT" />
              <input className="champ" type="date" value={l.dlc} onChange={(e) => maj({ dlc: e.target.value })} aria-label="DLC" />
              <Bouton variante="fantome" onClick={() => setLignes((ls) => ls.filter((_, k) => k !== i))} aria-label="Retirer la ligne"><Trash2 className="h-5 w-5" /></Bouton>
            </div>
          );
        })}
        <Bouton variante="secondaire" onClick={() => setLignes((l) => [...l, { ingredientId: 0, quantite: '', prix: '', dlc: '' }])}><Plus className="h-5 w-5" /> Ligne</Bouton>
      </div>
      {erreur && <div className="mt-3"><Alerte>{erreur}</Alerte></div>}
    </Modale>
  );
}

function FormPerte({ ingredients, onFermer, onEnregistre }: { ingredients: Ingredient[]; onFermer: () => void; onEnregistre: () => void }) {
  const [ingredientId, setIngredientId] = useState(0);
  const [quantite, setQuantite] = useState('');
  const [motif, setMotif] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const ing = ingredients.find((x) => x.id === ingredientId);
  const enregistrer = async () => {
    const q = parseQuantite(quantite);
    if (!q || q <= 0) return setErreur('Quantité invalide');
    try {
      await api('/stock/pertes', { corps: { ingredientId, quantiteMilli: q, motif } });
      notifierStock();
      onEnregistre();
    } catch (e) {
      setErreur(messageErreur(e));
    }
  };
  return (
    <Modale titre="Déclarer une perte / casse" onFermer={onFermer} pied={<Bouton variante="danger" disabled={!ingredientId || !motif.trim()} onClick={enregistrer}>Enregistrer la perte</Bouton>}>
      <div className="space-y-3">
        <Champ libelle="Ingrédient"><select className="champ" value={ingredientId} onChange={(e) => setIngredientId(Number(e.target.value))}><option value={0}>Choisir…</option>{ingredients.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}</select></Champ>
        <Champ libelle={`Quantité perdue${ing ? ` (${LIBELLES_UNITE[ing.unite]})` : ''}`}><input className="champ" inputMode="decimal" value={quantite} onChange={(e) => setQuantite(e.target.value)} /></Champ>
        <div className="flex flex-wrap gap-2">{['Casse', 'DLC dépassée', 'Produit abîmé', 'Erreur de préparation', 'Repas du personnel'].map((m) => <Bouton key={m} variante="secondaire" onClick={() => setMotif(m)}>{m}</Bouton>)}</div>
        <Champ libelle="Motif (obligatoire)"><input className="champ" value={motif} onChange={(e) => setMotif(e.target.value)} /></Champ>
        {erreur && <Alerte>{erreur}</Alerte>}
      </div>
    </Modale>
  );
}

function FormInventaire({ ingredients, onFermer, onEnregistre }: { ingredients: Ingredient[]; onFermer: () => void; onEnregistre: () => void }) {
  const [comptes, setComptes] = useState<Record<number, string>>({});
  const [resultat, setResultat] = useState<{ ecarts: { nom: string; libelleEcart: string; ecartMilli: number; ecartValeurHtCents: number }[]; valeurEcartTotalHtCents: number } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const enregistrer = async () => {
    try {
      const lignes = Object.entries(comptes).filter(([, v]) => v.trim() !== '').map(([id, v]) => {
        const q = parseQuantite(v);
        if (q === null || q < 0) throw new Error('Quantité comptée invalide');
        return { ingredientId: Number(id), compteMilli: q };
      });
      if (!lignes.length) throw new Error('Saisissez au moins une quantité comptée');
      setResultat(await api('/stock/inventaire', { corps: { lignes, motif: 'Inventaire' } }));
      notifierStock();
    } catch (e) {
      setErreur(messageErreur(e));
    }
  };
  return (
    <Modale titre="Inventaire" large onFermer={resultat ? onEnregistre : onFermer} pied={resultat ? <Bouton onClick={onEnregistre}>Terminer</Bouton> : <Bouton variante="succes" onClick={enregistrer}>Valider l’inventaire</Bouton>}>
      {resultat ? (
        <div>
          <Alerte type="succes">Inventaire enregistré. Valeur des écarts : {formatEuro(resultat.valeurEcartTotalHtCents, { signe: true })} HT.</Alerte>
          <table className="tableau mt-3"><thead><tr><th>Ingrédient</th><th className="text-right">Écart</th><th className="text-right">Valeur HT</th></tr></thead>
            <tbody>{resultat.ecarts.map((e) => <tr key={e.nom}><td>{e.nom}</td><td className={`chiffre text-right ${e.ecartMilli < 0 ? 'text-red-600' : e.ecartMilli > 0 ? 'text-emerald-600' : ''}`}>{e.libelleEcart}</td><td className="chiffre text-right">{formatEuro(e.ecartValeurHtCents, { signe: true })}</td></tr>)}</tbody></table>
        </div>
      ) : (
        <>
          <p className="mb-3 text-sm text-slate-500">Saisissez les quantités réellement comptées. Les lignes vides sont ignorées.</p>
          <table className="tableau"><thead><tr><th>Ingrédient</th><th className="text-right">Théorique</th><th>Compté</th><th className="text-right">Écart</th></tr></thead>
            <tbody>
              {ingredients.filter((i) => i.actif).map((i) => {
                const q = comptes[i.id] ? parseQuantite(comptes[i.id]) : null;
                return (
                  <tr key={i.id}>
                    <td>{i.nom}</td>
                    <td className="chiffre text-right">{formatQuantite(i.stockMilli, i.unite)}</td>
                    <td><input className="champ w-28" inputMode="decimal" value={comptes[i.id] ?? ''} onChange={(e) => setComptes((c) => ({ ...c, [i.id]: e.target.value }))} aria-label={`Quantité comptée de ${i.nom}`} /></td>
                    <td className={`chiffre text-right ${q !== null && q - i.stockMilli < 0 ? 'text-red-600' : 'text-emerald-600'}`}>{q !== null ? formatQuantite(q - i.stockMilli, i.unite) : ''}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}
      {erreur && <div className="mt-3"><Alerte>{erreur}</Alerte></div>}
    </Modale>
  );
}

export default function Stock() {
  const { peut } = useSession();
  const ecriture = peut('stockEcriture');
  const [params, setParams] = useSearchParams();
  const onglet = (params.get('onglet') as 'ingredients' | 'alertes' | 'courses' | 'mouvements') ?? 'ingredients';
  const ingredients = useDonnees<Ingredient[]>('/stock/ingredients');
  const alertes = useDonnees<Alertes>('/stock/alertes');
  const courses = useDonnees<Courses>(onglet === 'courses' ? '/stock/courses' : null, [onglet]);
  const mouvements = useDonnees<{ id: number; type: string; quantiteMilli: number; stockApresMilli: number; motif: string | null; createdAt: string; ingredient: { nom: string; unite: Unite }; utilisateur: { nom: string } }[]>(onglet === 'mouvements' ? '/stock/mouvements?limite=300' : null, [onglet]);
  const fournisseurs = useDonnees<{ id: number; nom: string }[]>(ecriture ? '/admin/fournisseurs' : null);
  const [modale, setModale] = useState<null | 'reception' | 'perte' | 'inventaire' | 'nouveau' | Ingredient>(null);
  const [filtre, setFiltre] = useState('');
  const [imprimerCourses, setImprimerCourses] = useState(false);

  useEffect(() => {
    const f = () => { ingredients.recharger(); alertes.recharger(); };
    window.addEventListener('gusto:stock-modifie', f);
    return () => window.removeEventListener('gusto:stock-modifie', f);
  }, [ingredients, alertes]);

  const liste = useMemo(() => (ingredients.donnees ?? []).filter((i) => i.nom.toLowerCase().includes(filtre.toLowerCase())), [ingredients.donnees, filtre]);
  const fermer = () => { setModale(null); ingredients.recharger(); alertes.recharger(); courses.recharger(); mouvements.recharger(); };

  return (
    <div className="mx-auto max-w-7xl p-4">
      <EnTetePage titre="Stock">
        {ecriture && (
          <>
            <Bouton variante="succes" onClick={() => setModale('reception')}><PackagePlus className="h-5 w-5" /> Réception</Bouton>
            <Bouton variante="danger" onClick={() => setModale('perte')}><AlertTriangle className="h-5 w-5" /> Perte</Bouton>
            <Bouton variante="secondaire" onClick={() => setModale('inventaire')}><ClipboardCheck className="h-5 w-5" /> Inventaire</Bouton>
            <Bouton variante="secondaire" onClick={() => setModale('nouveau')}><Plus className="h-5 w-5" /> Ingrédient</Bouton>
          </>
        )}
      </EnTetePage>
      {!ecriture && <div className="mb-3"><Alerte type="info">Consultation en lecture seule.</Alerte></div>}
      <div className="mb-4">
        <Onglets valeur={onglet} onChange={(v) => setParams({ onglet: v })} options={[
          { valeur: 'ingredients', libelle: 'Ingrédients' },
          { valeur: 'alertes', libelle: <span className="flex items-center gap-2">Alertes {alertes.donnees?.total ? <Badge couleur="rouge">{alertes.donnees.total}</Badge> : null}</span> },
          { valeur: 'courses', libelle: 'Liste de courses' },
          { valeur: 'mouvements', libelle: 'Mouvements' },
        ]} />
      </div>

      {onglet === 'ingredients' && (
        !ingredients.donnees ? <Chargement /> : (
          <div className="carte overflow-x-auto">
            <div className="p-3"><input className="champ max-w-sm" placeholder="Rechercher…" value={filtre} onChange={(e) => setFiltre(e.target.value)} aria-label="Rechercher un ingrédient" /></div>
            <table className="tableau">
              <thead><tr><th>Ingrédient</th><th>Statut</th><th className="text-right">Stock</th><th className="text-right">Seuil</th><th className="text-right">Prix HT</th><th className="text-right">Valeur</th><th>Fournisseur</th><th>DLC</th>{ecriture && <th />}</tr></thead>
              <tbody>
                {liste.map((i) => (
                  <tr key={i.id} className={`${i.statut.niveau === 'RUPTURE' ? 'bg-red-50 dark:bg-red-950/40' : i.statut.niveau === 'BAS' ? 'bg-amber-50 dark:bg-amber-950/30' : ''} ${i.actif ? '' : 'opacity-50'}`}>
                    <td className="font-semibold">{i.nom}</td>
                    <td><BadgeStatut i={i} /></td>
                    <td className="chiffre text-right font-bold">{formatQuantite(i.stockMilli, i.unite)}</td>
                    <td className="chiffre text-right">{formatQuantite(i.seuilMilli, i.unite)}</td>
                    <td className="chiffre text-right">{formatEuro(i.prixAchatHtCents)}/{LIBELLES_UNITE[i.unite]}</td>
                    <td className="chiffre text-right">{formatEuro(i.valeurStockHtCents)}</td>
                    <td>{i.fournisseur?.nom ?? '—'}</td>
                    <td className="chiffre">{i.dlc ? formatJour(i.dlc) : '—'}</td>
                    {ecriture && <td><Bouton variante="fantome" aria-label={`Modifier ${i.nom}`} onClick={() => setModale(i)}><Pencil className="h-5 w-5" /></Bouton></td>}
                  </tr>
                ))}
              </tbody>
              <tfoot><tr><td colSpan={5} className="text-right font-bold">Valeur totale du stock HT</td><td className="chiffre text-right font-bold">{formatEuro(liste.reduce((s, i) => s + i.valeurStockHtCents, 0))}</td><td colSpan={3} /></tr></tfoot>
            </table>
          </div>
        )
      )}

      {onglet === 'alertes' && (
        !alertes.donnees ? <Chargement /> : (
          <div className="grid gap-4 lg:grid-cols-2">
            {[
              { titre: 'Ruptures', liste: alertes.donnees.rupture, couleur: 'border-red-600' },
              { titre: 'Stocks bas (≤ seuil)', liste: alertes.donnees.bas, couleur: 'border-amber-500' },
              { titre: 'DLC à J-2 ou dépassée', liste: alertes.donnees.dlc, couleur: 'border-amber-500' },
            ].map((b) => (
              <section key={b.titre} className={`carte border-l-8 p-4 ${b.couleur}`}>
                <h2 className="mb-2 text-lg font-bold">{b.titre} ({b.liste.length})</h2>
                {b.liste.length === 0 ? <p className="text-slate-500">Rien à signaler.</p> : (
                  <ul className="space-y-1">{b.liste.map((i) => <li key={i.id} className="flex justify-between gap-2"><span className="font-semibold">{i.nom}</span><span className="chiffre">{formatQuantite(i.stockMilli, i.unite)} / seuil {formatQuantite(i.seuilMilli, i.unite)}{i.dlc ? ` · DLC ${formatJour(i.dlc)}` : ''}</span></li>)}</ul>
                )}
              </section>
            ))}
            <section className="carte border-l-8 border-red-600 p-4">
              <h2 className="mb-2 text-lg font-bold">Produits indisponibles à la caisse ({alertes.donnees.produitsIndisponibles.length})</h2>
              {alertes.donnees.produitsIndisponibles.length === 0 ? <p className="text-slate-500">Tous les produits sont disponibles.</p> : (
                <ul className="space-y-1">{alertes.donnees.produitsIndisponibles.map((p) => <li key={p.id} className="flex justify-between"><span className="font-semibold">{p.nom}</span><span>{!p.surPlace && !p.emporter ? 'Partout' : !p.emporter ? 'À emporter seulement' : 'Sur place seulement'}</span></li>)}</ul>
              )}
            </section>
          </div>
        )
      )}

      {onglet === 'courses' && (
        !courses.donnees ? <Chargement /> : (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-slate-600 dark:text-slate-300">Ingrédients sous le seuil — quantité suggérée = 2 × seuil − stock. Total estimé : <strong>{formatEuro(courses.donnees.totalEstimeHtCents)} HT</strong>.</p>
              <Bouton variante="secondaire" onClick={() => setImprimerCourses(true)}><Printer className="h-5 w-5" /> Imprimer</Bouton>
            </div>
            {courses.donnees.parFournisseur.length === 0 && <Alerte type="succes">Aucun ingrédient sous le seuil.</Alerte>}
            {courses.donnees.parFournisseur.map((f) => (
              <section key={f.fournisseur} className="carte overflow-x-auto">
                <h2 className="px-4 pt-3 text-lg font-bold">{f.fournisseur} — {formatEuro(f.totalHtCents)} HT</h2>
                <table className="tableau"><thead><tr><th>Ingrédient</th><th className="text-right">Stock</th><th className="text-right">Seuil</th><th className="text-right">À commander</th><th className="text-right">Coût estimé HT</th></tr></thead>
                  <tbody>{f.lignes.map((l) => <tr key={l.ingredientId}><td className="font-semibold">{l.nom} {l.niveau === 'RUPTURE' && <Badge couleur="rouge">Rupture</Badge>}</td><td className="chiffre text-right">{formatQuantite(l.stockMilli, l.unite)}</td><td className="chiffre text-right">{formatQuantite(l.seuilMilli, l.unite)}</td><td className="chiffre text-right font-bold">{formatQuantite(l.quantiteSuggereeMilli, l.unite)}</td><td className="chiffre text-right">{formatEuro(l.coutEstimeHtCents)}</td></tr>)}</tbody>
                </table>
              </section>
            ))}
            {imprimerCourses && (
              <Imprimer onTermine={() => setImprimerCourses(false)}>
                <div style={{ width: '72mm', margin: '0 auto', fontFamily: 'ui-monospace, monospace', fontSize: '11px', color: '#000' }}>
                  <div style={{ fontWeight: 800, fontSize: '14px', textAlign: 'center' }}>LISTE DE COURSES — {formatDate(new Date())}</div>
                  {courses.donnees.parFournisseur.map((f) => (
                    <div key={f.fournisseur} style={{ marginTop: '8px' }}>
                      <div style={{ fontWeight: 800 }}>{f.fournisseur}</div>
                      {f.lignes.map((l) => <div key={l.ingredientId} style={{ display: 'flex', justifyContent: 'space-between' }}><span>☐ {l.nom}</span><span>{formatQuantite(l.quantiteSuggereeMilli, l.unite)}</span></div>)}
                    </div>
                  ))}
                  <div style={{ marginTop: '8px', fontWeight: 800 }}>Total estimé : {formatEuro(courses.donnees.totalEstimeHtCents)} HT</div>
                </div>
              </Imprimer>
            )}
          </div>
        )
      )}

      {onglet === 'mouvements' && (
        !mouvements.donnees ? <Chargement /> : (
          <div className="carte overflow-x-auto">
            <table className="tableau">
              <thead><tr><th>Date</th><th>Type</th><th>Ingrédient</th><th className="text-right">Quantité</th><th className="text-right">Stock après</th><th>Motif</th><th>Par</th></tr></thead>
              <tbody>
                {mouvements.donnees.map((m) => (
                  <tr key={m.id}>
                    <td className="chiffre">{formatDateHeure(m.createdAt)}</td>
                    <td><Badge couleur={m.type === 'ENTREE' ? 'vert' : m.type === 'PERTE' ? 'rouge' : m.type === 'INVENTAIRE' ? 'violet' : m.type === 'ANNULATION' ? 'bleu' : 'gris'}>{m.type}</Badge></td>
                    <td>{m.ingredient.nom}</td>
                    <td className={`chiffre text-right ${m.quantiteMilli < 0 ? 'text-red-600' : 'text-emerald-600'}`}>{formatQuantite(m.quantiteMilli, m.ingredient.unite)}</td>
                    <td className="chiffre text-right">{formatQuantite(m.stockApresMilli, m.ingredient.unite)}</td>
                    <td>{m.motif ?? ''}</td>
                    <td>{m.utilisateur.nom}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {modale === 'reception' && ingredients.donnees && <FormReception ingredients={ingredients.donnees} onFermer={() => setModale(null)} onEnregistre={fermer} />}
      {modale === 'perte' && ingredients.donnees && <FormPerte ingredients={ingredients.donnees} onFermer={() => setModale(null)} onEnregistre={fermer} />}
      {modale === 'inventaire' && ingredients.donnees && <FormInventaire ingredients={ingredients.donnees} onFermer={() => setModale(null)} onEnregistre={fermer} />}
      {modale === 'nouveau' && <FormIngredient fournisseurs={fournisseurs.donnees ?? []} onFermer={() => setModale(null)} onEnregistre={fermer} />}
      {modale && typeof modale === 'object' && <FormIngredient initial={modale} fournisseurs={fournisseurs.donnees ?? []} onFermer={() => setModale(null)} onEnregistre={fermer} />}
    </div>
  );
}
