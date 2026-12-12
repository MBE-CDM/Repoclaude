import { useState } from 'react';
import { CheckCircle2, Download, FileArchive, Pencil, Plus, ShieldAlert, Trash2, XCircle } from 'lucide-react';
import { ACTIONS_AUDIT, formatDateHeure, formatEuro, formatQuantite, parseEuro, parseQuantite, parseTaux, ROLES, type Role, LIBELLES_POSTE, POSTES, type Poste } from '@gustosys/shared';
import { Alerte, Badge, Bouton, Champ, Chargement, EnTetePage, Modale, Onglets } from '../../components/ui';
import { SelecteurPeriode, periodesRapides, type Periode } from '../../components/Periode';
import { api, messageErreur, telecharger } from '../../lib/api';
import { useDonnees } from '../../lib/useDonnees';
import { useSession } from '../../lib/session';
import type { Etablissement } from '../../lib/types';
import { AdminProduits } from './Produits';
import { ReglagesImprimanteForm } from './Imprimante';

type Onglet = 'produits' | 'categories' | 'options' | 'fournisseurs' | 'utilisateurs' | 'etablissement' | 'imprimante' | 'conformite' | 'exports';
const LIB_ROLE: Record<Role, string> = { ADMIN: 'Administrateur', MANAGER: 'Manager', SERVEUR: 'Serveur', PREPARATEUR: 'Préparateur (écrans cuisine)' };

function Categories() {
  const l = useDonnees<{ id: number; nom: string; ordre: number; couleur: string; actif: boolean; poste: Poste | null; _count: { produits: number } }[]>('/admin/categories');
  const [ed, setEd] = useState<{ id?: number; nom: string; ordre: number; couleur: string; actif: boolean; poste: Poste | null } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const enregistrer = async () => {
    if (!ed) return;
    try {
      await api(ed.id ? `/admin/categories/${ed.id}` : '/admin/categories', { methode: ed.id ? 'PUT' : 'POST', corps: { nom: ed.nom, ordre: ed.ordre, couleur: ed.couleur, actif: ed.actif, poste: ed.poste } });
      setEd(null);
      l.recharger();
    } catch (e) { setErreur(messageErreur(e)); }
  };
  const supprimer = async (id: number) => {
    try { await api(`/admin/categories/${id}`, { methode: 'DELETE' }); l.recharger(); } catch (e) { setErreur(messageErreur(e)); }
  };
  if (!l.donnees) return <Chargement />;
  return (
    <div className="space-y-3">
      <Bouton onClick={() => setEd({ nom: '', ordre: l.donnees!.length, couleur: '#2563EB', actif: true, poste: null })}><Plus className="h-5 w-5" /> Catégorie</Bouton>
      {erreur && <Alerte>{erreur}</Alerte>}
      <div className="carte overflow-x-auto"><table className="tableau"><thead><tr><th>Ordre</th><th>Catégorie</th><th>Écran de préparation</th><th className="text-right">Produits</th><th>État</th><th /></tr></thead>
        <tbody>{l.donnees.map((c) => (
          <tr key={c.id}><td className="chiffre">{c.ordre}</td><td><span className="mr-2 inline-block h-4 w-4 rounded" style={{ background: c.couleur }} />{c.nom}</td><td>{c.poste ? LIBELLES_POSTE[c.poste] : <span className="text-slate-400">Aucun</span>}</td><td className="chiffre text-right">{c._count.produits}</td><td>{c.actif ? <Badge couleur="vert">Active</Badge> : <Badge>Inactive</Badge>}</td>
            <td className="flex gap-1"><Bouton variante="fantome" aria-label="Modifier" onClick={() => setEd(c)}><Pencil className="h-5 w-5" /></Bouton><Bouton variante="fantome" aria-label="Supprimer" onClick={() => supprimer(c.id)}><Trash2 className="h-5 w-5 text-red-600" /></Bouton></td></tr>
        ))}</tbody></table></div>
      {ed && (
        <Modale titre={ed.id ? 'Modifier la catégorie' : 'Nouvelle catégorie'} onFermer={() => setEd(null)} pied={<Bouton onClick={enregistrer}>Enregistrer</Bouton>}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Champ libelle="Nom"><input className="champ" value={ed.nom} onChange={(e) => setEd({ ...ed, nom: e.target.value })} /></Champ>
            <Champ libelle="Ordre"><input className="champ" type="number" value={ed.ordre} onChange={(e) => setEd({ ...ed, ordre: Number(e.target.value) })} /></Champ>
            <Champ libelle="Couleur du bouton"><input className="champ p-1" type="color" value={ed.couleur} onChange={(e) => setEd({ ...ed, couleur: e.target.value.toUpperCase() })} /></Champ>
            <label className="flex items-center gap-3 pt-6"><input type="checkbox" className="h-6 w-6" checked={ed.actif} onChange={(e) => setEd({ ...ed, actif: e.target.checked })} /> Active</label>
            <Champ libelle="Écran de préparation">
              <select className="champ" value={ed.poste ?? ''} onChange={(e) => setEd({ ...ed, poste: (e.target.value || null) as Poste | null })}>
                <option value="">Aucun (boissons, desserts…)</option>
                {POSTES.map((p) => <option key={p} value={p}>{LIBELLES_POSTE[p]}</option>)}
              </select>
            </Champ>
            <p className="text-sm text-slate-500 sm:col-span-2 sm:pt-6">Les produits de cette catégorie s’affichent sur cet écran dès l’encaissement. Dans une formule, chaque composant suit sa propre catégorie.</p>
          </div>
        </Modale>
      )}
    </div>
  );
}

function Options() {
  const sup = useDonnees<{ id: number; nom: string; prixTtcCents: number; ingredientId: number | null; quantiteMilli: number; actif: boolean; ingredient: { nom: string; unite: 'KG' } | null }[]>('/admin/supplements');
  const grp = useDonnees<{ id: number; nom: string; choix: { id: number; nom: string; ingredientId: number | null; quantiteMilli: number; actif: boolean; ingredient: { nom: string; unite: 'KG' } | null }[] }[]>('/admin/groupes-options');
  const ings = useDonnees<{ id: number; nom: string; unite: 'KG' | 'L' | 'PIECE' }[]>('/stock/ingredients');
  const [edSup, setEdSup] = useState<{ id?: number; nom: string; prix: string; ingredientId: number | null; quantite: string; actif: boolean } | null>(null);
  const [edGrp, setEdGrp] = useState<{ id?: number; nom: string; choix: { id?: number; nom: string; ingredientId: number | null; quantite: string; actif: boolean }[] } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const enregistrerSup = async () => {
    if (!edSup) return;
    const prix = parseEuro(edSup.prix);
    const q = edSup.quantite ? parseQuantite(edSup.quantite) : 0;
    if (prix === null || q === null) return setErreur('Prix ou quantité invalide');
    try {
      await api(edSup.id ? `/admin/supplements/${edSup.id}` : '/admin/supplements', { methode: edSup.id ? 'PUT' : 'POST', corps: { nom: edSup.nom, prixTtcCents: prix, ingredientId: edSup.ingredientId, quantiteMilli: q, actif: edSup.actif } });
      setEdSup(null); sup.recharger();
    } catch (e) { setErreur(messageErreur(e)); }
  };
  const enregistrerGrp = async () => {
    if (!edGrp) return;
    try {
      const choix = edGrp.choix.map((c) => { const q = c.quantite ? parseQuantite(c.quantite) : 0; if (q === null) throw new Error('Quantité invalide'); return { id: c.id, nom: c.nom, ingredientId: c.ingredientId, quantiteMilli: q, actif: c.actif }; });
      await api(edGrp.id ? `/admin/groupes-options/${edGrp.id}` : '/admin/groupes-options', { methode: edGrp.id ? 'PUT' : 'POST', corps: { nom: edGrp.nom, choix } });
      setEdGrp(null); grp.recharger();
    } catch (e) { setErreur(messageErreur(e)); }
  };
  const unite = (id: number | null) => ings.donnees?.find((i) => i.id === id)?.unite ?? 'KG';
  if (!sup.donnees || !grp.donnees) return <Chargement />;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {erreur && <div className="lg:col-span-2"><Alerte>{erreur}</Alerte></div>}
      <section className="carte p-4">
        <div className="mb-2 flex items-center justify-between"><h2 className="text-lg font-bold">Suppléments payants</h2><Bouton onClick={() => setEdSup({ nom: '', prix: '', ingredientId: null, quantite: '', actif: true })}><Plus className="h-5 w-5" /></Bouton></div>
        <table className="tableau"><tbody>{sup.donnees.map((s) => (
          <tr key={s.id} className={s.actif ? '' : 'opacity-50'}><td className="font-semibold">{s.nom}</td><td className="chiffre">+{formatEuro(s.prixTtcCents)}</td><td className="text-sm text-slate-500">{s.ingredient ? `${formatQuantite(s.quantiteMilli, s.ingredient.unite)} ${s.ingredient.nom}` : '—'}</td>
            <td><Bouton variante="fantome" aria-label="Modifier" onClick={() => setEdSup({ id: s.id, nom: s.nom, prix: (s.prixTtcCents / 100).toFixed(2).replace('.', ','), ingredientId: s.ingredientId, quantite: String(s.quantiteMilli / 1000).replace('.', ','), actif: s.actif })}><Pencil className="h-5 w-5" /></Bouton></td></tr>
        ))}</tbody></table>
      </section>
      <section className="carte p-4">
        <div className="mb-2 flex items-center justify-between"><h2 className="text-lg font-bold">Groupes de choix (viandes…)</h2><Bouton onClick={() => setEdGrp({ nom: '', choix: [] })}><Plus className="h-5 w-5" /></Bouton></div>
        {grp.donnees.map((g) => (
          <div key={g.id} className="mb-2 flex items-start justify-between gap-2 rounded-xl p-3 ring-1 ring-slate-200 dark:ring-slate-700">
            <div><div className="font-bold">{g.nom}</div><div className="text-sm text-slate-500">{g.choix.filter((c) => c.actif).map((c) => c.nom).join(' · ')}</div></div>
            <Bouton variante="fantome" aria-label="Modifier" onClick={() => setEdGrp({ id: g.id, nom: g.nom, choix: g.choix.filter((c) => c.actif).map((c) => ({ id: c.id, nom: c.nom, ingredientId: c.ingredientId, quantite: String(c.quantiteMilli / 1000).replace('.', ','), actif: c.actif })) })}><Pencil className="h-5 w-5" /></Bouton>
          </div>
        ))}
      </section>
      {edSup && (
        <Modale titre="Supplément" onFermer={() => setEdSup(null)} pied={<Bouton onClick={enregistrerSup}>Enregistrer</Bouton>}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Champ libelle="Nom"><input className="champ" value={edSup.nom} onChange={(e) => setEdSup({ ...edSup, nom: e.target.value })} /></Champ>
            <Champ libelle="Prix TTC (€)"><input className="champ" inputMode="decimal" value={edSup.prix} onChange={(e) => setEdSup({ ...edSup, prix: e.target.value })} /></Champ>
            <Champ libelle="Ingrédient consommé"><select className="champ" value={edSup.ingredientId ?? ''} onChange={(e) => setEdSup({ ...edSup, ingredientId: e.target.value ? Number(e.target.value) : null })}><option value="">Aucun</option>{ings.donnees?.map((i) => <option key={i.id} value={i.id}>{i.nom}</option>)}</select></Champ>
            <Champ libelle={`Quantité (${unite(edSup.ingredientId).toLowerCase()})`}><input className="champ" inputMode="decimal" value={edSup.quantite} onChange={(e) => setEdSup({ ...edSup, quantite: e.target.value })} /></Champ>
            <label className="flex items-center gap-3"><input type="checkbox" className="h-6 w-6" checked={edSup.actif} onChange={(e) => setEdSup({ ...edSup, actif: e.target.checked })} /> Actif</label>
          </div>
        </Modale>
      )}
      {edGrp && (
        <Modale titre="Groupe de choix" large onFermer={() => setEdGrp(null)} pied={<Bouton onClick={enregistrerGrp}>Enregistrer</Bouton>}>
          <Champ libelle="Nom du groupe"><input className="champ" value={edGrp.nom} onChange={(e) => setEdGrp({ ...edGrp, nom: e.target.value })} /></Champ>
          <div className="mt-3 space-y-2">
            {edGrp.choix.map((c, i) => {
              const maj = (p: Partial<typeof c>) => setEdGrp({ ...edGrp, choix: edGrp.choix.map((x, k) => (k === i ? { ...x, ...p } : x)) });
              return (
                <div key={i} className="grid grid-cols-[2fr_2fr_1fr_auto] gap-2">
                  <input className="champ" value={c.nom} placeholder="Choix" onChange={(e) => maj({ nom: e.target.value })} aria-label="Nom du choix" />
                  <select className="champ" value={c.ingredientId ?? ''} onChange={(e) => maj({ ingredientId: e.target.value ? Number(e.target.value) : null })} aria-label="Ingrédient"><option value="">Aucun ingrédient</option>{ings.donnees?.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}</select>
                  <input className="champ" inputMode="decimal" value={c.quantite} placeholder="Qté" onChange={(e) => maj({ quantite: e.target.value })} aria-label="Quantité" />
                  <Bouton variante="fantome" aria-label="Retirer" onClick={() => setEdGrp({ ...edGrp, choix: edGrp.choix.filter((_, k) => k !== i) })}><Trash2 className="h-5 w-5" /></Bouton>
                </div>
              );
            })}
            <Bouton variante="secondaire" onClick={() => setEdGrp({ ...edGrp, choix: [...edGrp.choix, { nom: '', ingredientId: null, quantite: '', actif: true }] })}><Plus className="h-5 w-5" /> Choix</Bouton>
          </div>
        </Modale>
      )}
    </div>
  );
}

function Fournisseurs() {
  const l = useDonnees<{ id: number; nom: string; contact: string | null; telephone: string | null; email: string | null; actif: boolean; _count: { ingredients: number } }[]>('/admin/fournisseurs');
  const [ed, setEd] = useState<{ id?: number; nom: string; contact: string; telephone: string; email: string; actif: boolean } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const enregistrer = async () => {
    if (!ed) return;
    try {
      const { id, ...corps } = ed;
      await api(id ? `/admin/fournisseurs/${id}` : '/admin/fournisseurs', { methode: id ? 'PUT' : 'POST', corps: { ...corps, email: corps.email || null } });
      setEd(null); l.recharger();
    } catch (e) { setErreur(messageErreur(e)); }
  };
  if (!l.donnees) return <Chargement />;
  return (
    <div className="space-y-3">
      <Bouton onClick={() => setEd({ nom: '', contact: '', telephone: '', email: '', actif: true })}><Plus className="h-5 w-5" /> Fournisseur</Bouton>
      {erreur && <Alerte>{erreur}</Alerte>}
      <div className="carte overflow-x-auto"><table className="tableau"><thead><tr><th>Fournisseur</th><th>Contact</th><th>Téléphone</th><th>E-mail</th><th className="text-right">Ingrédients</th><th /></tr></thead>
        <tbody>{l.donnees.map((f) => (
          <tr key={f.id}><td className="font-semibold">{f.nom}</td><td>{f.contact}</td><td>{f.telephone && <a className="underline" href={`tel:${f.telephone}`}>{f.telephone}</a>}</td><td>{f.email}</td><td className="chiffre text-right">{f._count.ingredients}</td>
            <td className="flex gap-1"><Bouton variante="fantome" aria-label="Modifier" onClick={() => setEd({ id: f.id, nom: f.nom, contact: f.contact ?? '', telephone: f.telephone ?? '', email: f.email ?? '', actif: f.actif })}><Pencil className="h-5 w-5" /></Bouton>
              <Bouton variante="fantome" aria-label="Supprimer" onClick={async () => { if (confirm(`Supprimer ${f.nom} ?`)) { await api(`/admin/fournisseurs/${f.id}`, { methode: 'DELETE' }).catch((e) => setErreur(messageErreur(e))); l.recharger(); } }}><Trash2 className="h-5 w-5 text-red-600" /></Bouton></td></tr>
        ))}</tbody></table></div>
      {ed && (
        <Modale titre={ed.id ? 'Modifier le fournisseur' : 'Nouveau fournisseur'} onFermer={() => setEd(null)} pied={<Bouton onClick={enregistrer}>Enregistrer</Bouton>}>
          <div className="grid gap-3 sm:grid-cols-2">
            {(['nom', 'contact', 'telephone', 'email'] as const).map((k) => <Champ key={k} libelle={{ nom: 'Nom', contact: 'Contact', telephone: 'Téléphone', email: 'E-mail' }[k]}><input className="champ" value={ed[k]} onChange={(e) => setEd({ ...ed, [k]: e.target.value })} /></Champ>)}
          </div>
        </Modale>
      )}
    </div>
  );
}

function Utilisateurs() {
  const { utilisateur } = useSession();
  const l = useDonnees<{ id: number; nom: string; role: Role; actif: boolean; createdAt: string }[]>('/admin/utilisateurs');
  const [ed, setEd] = useState<{ id?: number; nom: string; role: Role; actif: boolean; pin: string } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const enregistrer = async () => {
    if (!ed) return;
    if (ed.pin && !/^\d{4}$/.test(ed.pin)) return setErreur('Le PIN doit comporter 4 chiffres');
    try {
      await api(ed.id ? `/admin/utilisateurs/${ed.id}` : '/admin/utilisateurs', { methode: ed.id ? 'PUT' : 'POST', corps: { nom: ed.nom, role: ed.role, actif: ed.actif, pin: ed.pin || undefined } });
      setEd(null); setErreur(null); l.recharger();
    } catch (e) { setErreur(messageErreur(e)); }
  };
  if (!l.donnees) return <Chargement />;
  return (
    <div className="space-y-3">
      <Bouton onClick={() => setEd({ nom: '', role: 'SERVEUR', actif: true, pin: '' })}><Plus className="h-5 w-5" /> Utilisateur</Bouton>
      {erreur && !ed && <Alerte>{erreur}</Alerte>}
      <div className="carte overflow-x-auto"><table className="tableau"><thead><tr><th>Nom</th><th>Rôle</th><th>État</th><th>Créé le</th><th /></tr></thead>
        <tbody>{l.donnees.map((u) => (
          <tr key={u.id}><td className="font-semibold">{u.nom}{u.id === utilisateur?.id && ' (vous)'}</td><td>{LIB_ROLE[u.role]}</td><td>{u.actif ? <Badge couleur="vert">Actif</Badge> : <Badge>Inactif</Badge>}</td><td className="chiffre">{formatDateHeure(u.createdAt)}</td>
            <td className="flex gap-1"><Bouton variante="fantome" aria-label="Modifier" onClick={() => setEd({ id: u.id, nom: u.nom, role: u.role, actif: u.actif, pin: '' })}><Pencil className="h-5 w-5" /></Bouton>
              {u.id !== utilisateur?.id && <Bouton variante="fantome" aria-label="Supprimer" onClick={async () => { if (confirm(`Supprimer ${u.nom} ?`)) { try { await api(`/admin/utilisateurs/${u.id}`, { methode: 'DELETE' }); } catch (e) { setErreur(messageErreur(e)); } l.recharger(); } }}><Trash2 className="h-5 w-5 text-red-600" /></Bouton>}</td></tr>
        ))}</tbody></table></div>
      {ed && (
        <Modale titre={ed.id ? `Modifier ${ed.nom}` : 'Nouvel utilisateur'} onFermer={() => setEd(null)} pied={<Bouton onClick={enregistrer}>Enregistrer</Bouton>}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Champ libelle="Nom"><input className="champ" value={ed.nom} onChange={(e) => setEd({ ...ed, nom: e.target.value })} /></Champ>
            <Champ libelle="Rôle"><select className="champ" value={ed.role} onChange={(e) => setEd({ ...ed, role: e.target.value as Role })}>{ROLES.map((r) => <option key={r} value={r}>{LIB_ROLE[r]}</option>)}</select></Champ>
            <Champ libelle={ed.id ? 'Nouveau PIN (laisser vide pour conserver)' : 'PIN (4 chiffres, unique)'} aide="Le PIN est stocké haché (HMAC-SHA256), jamais en clair."><input className="champ" inputMode="numeric" maxLength={4} value={ed.pin} onChange={(e) => setEd({ ...ed, pin: e.target.value.replace(/\D/g, '') })} autoComplete="off" /></Champ>
            <label className="flex items-center gap-3 pt-6"><input type="checkbox" className="h-6 w-6" checked={ed.actif} onChange={(e) => setEd({ ...ed, actif: e.target.checked })} /> Actif</label>
          </div>
          {erreur && <div className="mt-3"><Alerte>{erreur}</Alerte></div>}
        </Modale>
      )}
    </div>
  );
}

function EtablissementForm() {
  const e = useDonnees<Etablissement>('/admin/parametres');
  const [f, setF] = useState<Record<string, string> | null>(null);
  const [msg, setMsg] = useState<{ t: 'succes' | 'erreur'; m: string } | null>(null);
  if (!e.donnees) return <Chargement />;
  const d = e.donnees;
  const v = f ?? {
    raisonSociale: d.raisonSociale, adresse: d.adresse, codePostal: d.codePostal, ville: d.ville, siret: d.siret, tvaIntracom: d.tvaIntracom, telephone: d.telephone ?? '', piedTicket: d.piedTicket,
    plafond: (d.plafondTitreRestoCents / 100).toFixed(2).replace('.', ','), cible: String(d.foodCostCibleBp / 100).replace('.', ','), alerte: String(d.foodCostAlerteBp / 100).replace('.', ','),
    coef: (d.coefCibleCentiemes / 100).toFixed(2).replace('.', ','), commission: String(d.commissionLivraisonBp / 100).replace('.', ','),
  };
  const set = (k: string, val: string) => setF({ ...v, [k]: val });
  const enregistrer = async () => {
    const plafond = parseEuro(v.plafond), cible = parseTaux(v.cible), alerte = parseTaux(v.alerte), commission = parseTaux(v.commission), coef = parseEuro(v.coef);
    if ([plafond, cible, alerte, commission, coef].some((x) => x === null)) return setMsg({ t: 'erreur', m: 'Valeur numérique invalide' });
    try {
      await api('/admin/parametres', { methode: 'PUT', corps: { raisonSociale: v.raisonSociale, adresse: v.adresse, codePostal: v.codePostal, ville: v.ville, siret: v.siret.replace(/\s/g, ''), tvaIntracom: v.tvaIntracom.replace(/\s/g, '').toUpperCase(), telephone: v.telephone || null, piedTicket: v.piedTicket, plafondTitreRestoCents: plafond, foodCostCibleBp: cible, foodCostAlerteBp: alerte, coefCibleCentiemes: coef, commissionLivraisonBp: commission } });
      setMsg({ t: 'succes', m: 'Paramètres enregistrés (modification journalisée).' });
      e.recharger();
      setF(null);
    } catch (err) { setMsg({ t: 'erreur', m: messageErreur(err) }); }
  };
  const champ = (k: string, l: string, aide?: string) => <Champ libelle={l} aide={aide}><input className="champ" value={v[k]} onChange={(ev) => set(k, ev.target.value)} /></Champ>;
  return (
    <div className="carte max-w-4xl space-y-4 p-5">
      <h2 className="text-lg font-bold">Mentions légales du ticket</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {champ('raisonSociale', 'Raison sociale')}{champ('adresse', 'Adresse')}{champ('codePostal', 'Code postal')}{champ('ville', 'Ville')}
        {champ('siret', 'SIRET (14 chiffres)')}{champ('tvaIntracom', 'N° TVA intracommunautaire')}{champ('telephone', 'Téléphone')}
      </div>
      <Champ libelle="Pied de ticket"><textarea className="champ min-h-24 py-2" value={v.piedTicket} onChange={(ev) => set('piedTicket', ev.target.value)} /></Champ>
      <h2 className="text-lg font-bold">Règles de gestion</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        {champ('plafond', 'Plafond titre-restaurant / jour (€)')}{champ('cible', 'Food cost cible (%)')}{champ('alerte', 'Food cost d’alerte (%)')}
        {champ('coef', 'Coefficient cible', 'ex. 3,30')}{champ('commission', 'Commission plateformes (%)', 'Information ; la charge se règle dans Charges')}
      </div>
      {msg && <Alerte type={msg.t}>{msg.m}</Alerte>}
      <Bouton onClick={enregistrer}>Enregistrer</Bouton>
    </div>
  );
}

interface Verif { valide: boolean; verifieLe: string; tickets: { valide: boolean; nombre: number; ruptureSequence: number | null; raison?: string; dernierHash: string | null }; clotures: Verif['tickets']; audit: Verif['tickets'] }

function Conformite() {
  const [verif, setVerif] = useState<Verif | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [action, setAction] = useState('');
  const audit = useDonnees<{ id: number; sequence: number; action: string; cible: string | null; details: Record<string, unknown>; createdAt: string; utilisateur: { nom: string } | null }[]>(`/conformite/audit?limite=300${action ? `&action=${action}` : ''}`, [action]);
  const archives = useDonnees<{ id: number; periodeDebut: string; periodeFin: string; fichier: string; sha256: string; createdAt: string }[]>('/conformite/archives');
  const [periode, setPeriode] = useState<Periode>(periodesRapides()[4].p);
  const [msg, setMsg] = useState<string | null>(null);
  const verifier = async () => { setOccupe(true); try { setVerif(await api<Verif>('/conformite/verifier')); } finally { setOccupe(false); } };
  const archiver = async () => {
    try {
      await api('/conformite/archives', { corps: periode });
      setMsg('Archive signée créée.');
      archives.recharger();
    } catch (e) { setMsg(messageErreur(e)); }
  };
  const ligne = (titre: string, r: Verif['tickets']) => (
    <div className="flex items-center gap-3">
      {r.valide ? <CheckCircle2 className="h-6 w-6 text-emerald-600" /> : <XCircle className="h-6 w-6 text-red-600" />}
      <div><div className="font-bold">{titre} : {r.valide ? 'intègre' : `rupture à la séquence ${r.ruptureSequence} (${r.raison})`}</div><div className="text-xs text-slate-500">{r.nombre} enregistrements · dernier hash {r.dernierHash?.slice(0, 16)}…</div></div>
    </div>
  );
  return (
    <div className="space-y-4">
      <Alerte type="avertissement">
        <ShieldAlert className="mr-1 inline h-5 w-5" /> GustoSys prépare l’architecture des 4 conditions ISCA (art. 286 du CGI) mais <strong>n’est pas certifié</strong>. Pour une exploitation réelle, le logiciel doit être certifié NF525 (ou équivalent) ou couvert par une attestation individuelle de l’éditeur.
      </Alerte>
      <section className="carte space-y-3 p-4">
        <div className="flex items-center justify-between"><h2 className="text-lg font-bold">Inaltérabilité : vérification des chaînes SHA-256</h2><Bouton onClick={verifier} disabled={occupe}>{occupe ? 'Vérification…' : 'Vérifier maintenant'}</Bouton></div>
        {verif && <div className="space-y-2">{ligne('Tickets', verif.tickets)}{ligne('Clôtures', verif.clotures)}{ligne('Journal d’audit', verif.audit)}<p className="text-xs text-slate-500">Vérifié le {formatDateHeure(verif.verifieLe)}</p></div>}
      </section>
      <section className="carte space-y-3 p-4">
        <h2 className="text-lg font-bold">Archivage : export signé (JSON + CSV)</h2>
        <SelecteurPeriode valeur={periode} onChange={setPeriode} />
        <Bouton onClick={archiver}><FileArchive className="h-5 w-5" /> Créer l’archive signée</Bouton>
        {msg && <Alerte type="info">{msg}</Alerte>}
        {archives.donnees && archives.donnees.length > 0 && (
          <table className="tableau"><thead><tr><th>Période</th><th>Créée le</th><th>Empreinte</th><th /></tr></thead>
            <tbody>{archives.donnees.map((a) => (
              <tr key={a.id}><td>{a.periodeDebut} → {a.periodeFin}</td><td className="chiffre">{formatDateHeure(a.createdAt)}</td><td className="font-mono text-xs">{a.sha256.slice(0, 20)}…</td>
                <td className="flex flex-wrap gap-1">
                  {['json', 'csv', 'signature.json'].map((ext) => <Bouton key={ext} variante="secondaire" onClick={() => telecharger(`/conformite/archives/fichier/${a.fichier}.${ext}`)}><Download className="h-4 w-4" />{ext.split('.')[0].toUpperCase()}</Bouton>)}
                  <Bouton variante="fantome" onClick={async () => { const r = await api<{ valide: boolean }>(`/conformite/archives/${a.fichier}/verifier`); setMsg(r.valide ? `Archive ${a.fichier} : signature valide, fichiers intacts.` : `Archive ${a.fichier} : ALTÉRÉE !`); }}>Vérifier</Bouton>
                </td></tr>
            ))}</tbody></table>
        )}
      </section>
      <section className="carte overflow-x-auto p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold">Sécurisation : journal d’audit</h2>
          <select className="champ w-auto" value={action} onChange={(e) => setAction(e.target.value)} aria-label="Filtrer par action"><option value="">Toutes les actions</option>{ACTIONS_AUDIT.map((a) => <option key={a}>{a}</option>)}</select>
        </div>
        {!audit.donnees ? <Chargement /> : (
          <table className="tableau"><thead><tr><th>N°</th><th>Date</th><th>Action</th><th>Utilisateur</th><th>Cible</th><th>Détails</th></tr></thead>
            <tbody>{audit.donnees.map((a) => (
              <tr key={a.id}><td className="chiffre">{a.sequence}</td><td className="chiffre whitespace-nowrap">{formatDateHeure(a.createdAt)}</td><td><Badge couleur={a.action === 'ANNULATION' || a.action === 'ECHEC_CONNEXION' ? 'rouge' : a.action === 'REMISE' || a.action === 'MODIF_PRIX' || a.action === 'OUVERTURE_TIROIR' ? 'orange' : 'gris'}>{a.action}</Badge></td><td>{a.utilisateur?.nom ?? '—'}</td><td className="text-xs">{a.cible}</td>
                <td className="max-w-md truncate text-xs text-slate-500" title={JSON.stringify(a.details)}>{Object.entries(a.details).map(([k, val]) => `${k}: ${typeof val === 'number' && /cents/i.test(k) ? formatEuro(val) : typeof val === 'object' ? JSON.stringify(val) : val}`).join(' · ')}</td></tr>
            ))}</tbody></table>
        )}
      </section>
    </div>
  );
}

function Exports() {
  const [periode, setPeriode] = useState<Periode>(periodesRapides()[4].p);
  const [erreur, setErreur] = useState<string | null>(null);
  const q = `du=${periode.du}&au=${periode.au}`;
  const dl = (c: string) => telecharger(`/exports/${c}?${q}`).catch((e) => setErreur(messageErreur(e)));
  return (
    <div className="carte max-w-3xl space-y-4 p-5">
      <h2 className="text-lg font-bold">Exports pour l’expert-comptable</h2>
      <SelecteurPeriode valeur={periode} onChange={setPeriode} />
      <div className="grid gap-2 sm:grid-cols-2">
        <Bouton variante="secondaire" onClick={() => dl('ventes.csv')}><Download className="h-5 w-5" /> Ventes (CSV)</Bouton>
        <Bouton variante="secondaire" onClick={() => dl('tva.csv')}><Download className="h-5 w-5" /> TVA collectée par taux (CSV)</Bouton>
        <Bouton variante="secondaire" onClick={() => dl('charges.csv')}><Download className="h-5 w-5" /> Charges (CSV)</Bouton>
        <Bouton variante="secondaire" onClick={() => dl('marges.csv')}><Download className="h-5 w-5" /> Marges par produit (CSV)</Bouton>
        <Bouton className="sm:col-span-2" onClick={() => dl('rapport.pdf')}><Download className="h-5 w-5" /> Rapport de synthèse (PDF)</Bouton>
      </div>
      <p className="text-xs text-slate-500">CSV au format Excel français (séparateur « ; », virgule décimale, UTF-8). Chaque export est tracé dans le journal d’audit.</p>
      {erreur && <Alerte>{erreur}</Alerte>}
    </div>
  );
}

export default function Admin() {
  const { peut } = useSession();
  const [onglet, setOnglet] = useState<Onglet>('produits');
  const options: { valeur: Onglet; libelle: string; ok: boolean }[] = [
    { valeur: 'produits', libelle: 'Produits', ok: peut('catalogue') },
    { valeur: 'categories', libelle: 'Catégories', ok: peut('catalogue') },
    { valeur: 'options', libelle: 'Suppléments & choix', ok: peut('catalogue') },
    { valeur: 'fournisseurs', libelle: 'Fournisseurs', ok: peut('stockEcriture') },
    { valeur: 'utilisateurs', libelle: 'Utilisateurs', ok: peut('utilisateurs') },
    { valeur: 'etablissement', libelle: 'Établissement', ok: peut('parametres') },
    { valeur: 'imprimante', libelle: 'Imprimante', ok: peut('catalogue') },
    { valeur: 'conformite', libelle: 'Conformité', ok: peut('conformite') },
    { valeur: 'exports', libelle: 'Exports', ok: peut('statistiques') },
  ];
  return (
    <div className="mx-auto max-w-7xl p-4">
      <EnTetePage titre="Administration" />
      <div className="mb-4"><Onglets valeur={onglet} onChange={setOnglet} options={options.filter((o) => o.ok)} /></div>
      {onglet === 'produits' && <AdminProduits />}
      {onglet === 'categories' && <Categories />}
      {onglet === 'options' && <Options />}
      {onglet === 'fournisseurs' && <Fournisseurs />}
      {onglet === 'utilisateurs' && peut('utilisateurs') && <Utilisateurs />}
      {onglet === 'etablissement' && peut('parametres') && <EtablissementForm />}
      {onglet === 'imprimante' && <ReglagesImprimanteForm />}
      {onglet === 'conformite' && <Conformite />}
      {onglet === 'exports' && <Exports />}
    </div>
  );
}
