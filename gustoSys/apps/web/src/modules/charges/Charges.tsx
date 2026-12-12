import { useState } from 'react';
import { Download, FileText, Paperclip, Pencil, Plus, Trash2 } from 'lucide-react';
import { CATEGORIES_CHARGE, LIBELLES_CATEGORIE_CHARGE, PERIODICITES, formatEuro, formatJour, formatTaux, jourParis, parseEuro, parseTaux, type CategorieCharge, type Periodicite } from '@gustosys/shared';
import { Alerte, Badge, Bouton, Champ, Chargement, EnTetePage, Modale, Onglets } from '../../components/ui';
import { BarresHorizontales } from '../../components/Graphiques';
import { api, messageErreur, telecharger, urlProtegee } from '../../lib/api';
import { useDonnees } from '../../lib/useDonnees';

interface Charge {
  id: number; libelle: string; categorie: CategorieCharge; nature: 'FIXE' | 'VARIABLE'; montantHtCents: number; tauxTvaBp: number;
  pourcentCaBp: number | null; baseCa: 'LIVRAISON' | 'TOTAL' | null; date: string; dateFin: string | null; periodicite: Periodicite; justificatif: string | null;
}
interface Synthese { annee: string; totalHtCents: number; fixesHtCents: number; variablesHtCents: number; parCategorie: { categorie: CategorieCharge; montantHtCents: number }[]; parMois: { mois: string; montantHtCents: number; fixesHtCents: number; parCategorie: Record<string, number> }[] }

const LIB_PERIODICITE: Record<Periodicite, string> = { PONCTUELLE: 'Ponctuelle', MENSUELLE: 'Mensuelle', ANNUELLE: 'Annuelle (lissée /12)' };
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

function FormCharge({ initiale, onFermer, onEnregistre }: { initiale?: Charge; onFermer: () => void; onEnregistre: () => void }) {
  const [f, setF] = useState({
    libelle: initiale?.libelle ?? '', categorie: initiale?.categorie ?? ('AUTRE' as CategorieCharge), nature: initiale?.nature ?? ('FIXE' as 'FIXE' | 'VARIABLE'),
    montant: initiale ? (initiale.montantHtCents / 100).toFixed(2).replace('.', ',') : '', tva: initiale ? String(initiale.tauxTvaBp / 100).replace('.', ',') : '20',
    pourcent: initiale?.pourcentCaBp ? String(initiale.pourcentCaBp / 100).replace('.', ',') : '', baseCa: initiale?.baseCa ?? ('LIVRAISON' as 'LIVRAISON' | 'TOTAL'),
    date: initiale?.date ?? jourParis(), dateFin: initiale?.dateFin ?? '', periodicite: initiale?.periodicite ?? ('MENSUELLE' as Periodicite),
  });
  const [fichier, setFichier] = useState<File | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const enregistrer = async () => {
    const montant = f.montant ? parseEuro(f.montant) : 0;
    const tva = parseTaux(f.tva);
    const pct = f.pourcent ? parseTaux(f.pourcent) : null;
    if (montant === null || tva === null || (f.pourcent && pct === null)) return setErreur('Montant, TVA ou pourcentage invalide.');
    const corps = { libelle: f.libelle, categorie: f.categorie, nature: f.nature, montantHtCents: montant, tauxTvaBp: tva, pourcentCaBp: pct, baseCa: pct ? f.baseCa : null, date: f.date, dateFin: f.dateFin || null, periodicite: f.periodicite };
    try {
      const c = await api<Charge>(initiale ? `/charges/${initiale.id}` : '/charges', { methode: initiale ? 'PUT' : 'POST', corps });
      if (fichier) {
        const fd = new FormData();
        fd.append('fichier', fichier);
        await api(`/charges/${c.id}/justificatif`, { formulaire: fd });
      }
      onEnregistre();
    } catch (e) {
      setErreur(messageErreur(e));
    }
  };
  return (
    <Modale titre={initiale ? 'Modifier la charge' : 'Nouvelle charge'} large onFermer={onFermer} pied={<Bouton onClick={enregistrer}>Enregistrer</Bouton>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Champ libelle="Libellé"><input className="champ" value={f.libelle} onChange={(e) => setF({ ...f, libelle: e.target.value })} /></Champ>
        <Champ libelle="Catégorie"><select className="champ" value={f.categorie} onChange={(e) => setF({ ...f, categorie: e.target.value as CategorieCharge })}>{CATEGORIES_CHARGE.map((c) => <option key={c} value={c}>{LIBELLES_CATEGORIE_CHARGE[c]}</option>)}</select></Champ>
        <Champ libelle="Nature"><select className="champ" value={f.nature} onChange={(e) => setF({ ...f, nature: e.target.value as 'FIXE' })}><option value="FIXE">Fixe</option><option value="VARIABLE">Variable</option></select></Champ>
        <Champ libelle="Périodicité"><select className="champ" value={f.periodicite} onChange={(e) => setF({ ...f, periodicite: e.target.value as Periodicite })}>{PERIODICITES.map((p) => <option key={p} value={p}>{LIB_PERIODICITE[p]}</option>)}</select></Champ>
        <Champ libelle="Montant HT (€)"><input className="champ" inputMode="decimal" value={f.montant} onChange={(e) => setF({ ...f, montant: e.target.value })} /></Champ>
        <Champ libelle="Taux de TVA (%)"><input className="champ" inputMode="decimal" value={f.tva} onChange={(e) => setF({ ...f, tva: e.target.value })} /></Champ>
        <Champ libelle="Ou % du chiffre d’affaires" aide="Ex. commission plateforme : 30 % du CA livraison"><input className="champ" inputMode="decimal" value={f.pourcent} onChange={(e) => setF({ ...f, pourcent: e.target.value })} /></Champ>
        <Champ libelle="Assiette"><select className="champ" disabled={!f.pourcent} value={f.baseCa} onChange={(e) => setF({ ...f, baseCa: e.target.value as 'TOTAL' })}><option value="LIVRAISON">CA HT livraison</option><option value="TOTAL">CA HT total</option></select></Champ>
        <Champ libelle={f.periodicite === 'PONCTUELLE' ? 'Date' : 'Début'}><input className="champ" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Champ>
        {f.periodicite !== 'PONCTUELLE' && <Champ libelle="Fin (facultative)"><input className="champ" type="date" value={f.dateFin} onChange={(e) => setF({ ...f, dateFin: e.target.value })} /></Champ>}
        <Champ libelle="Justificatif (PDF ou photo)" aide={initiale?.justificatif ? 'Un justificatif est déjà joint : un nouveau fichier le remplacera.' : undefined}>
          <input className="champ py-2" type="file" accept="application/pdf,image/*" capture="environment" onChange={(e) => setFichier(e.target.files?.[0] ?? null)} />
        </Champ>
      </div>
      {erreur && <div className="mt-3"><Alerte>{erreur}</Alerte></div>}
    </Modale>
  );
}

export default function Charges() {
  const [onglet, setOnglet] = useState<'liste' | 'mensuelle' | 'annuelle'>('liste');
  const [annee, setAnnee] = useState(jourParis().slice(0, 4));
  const liste = useDonnees<Charge[]>('/charges');
  const synthese = useDonnees<Synthese>(onglet !== 'liste' ? `/charges/synthese?annee=${annee}` : null, [onglet, annee]);
  const [edition, setEdition] = useState<Charge | 'nouvelle' | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const supprimer = async (c: Charge) => {
    if (!confirm(`Supprimer « ${c.libelle} » ?`)) return;
    try {
      await api(`/charges/${c.id}`, { methode: 'DELETE' });
      liste.recharger();
    } catch (e) {
      setErreur(messageErreur(e));
    }
  };
  const categories = synthese.donnees ? [...new Set(synthese.donnees.parMois.flatMap((m) => Object.keys(m.parCategorie)))] as CategorieCharge[] : [];

  return (
    <div className="mx-auto max-w-7xl p-4">
      <EnTetePage titre="Charges">
        <Onglets valeur={onglet} onChange={setOnglet} options={[{ valeur: 'liste', libelle: 'Saisie' }, { valeur: 'mensuelle', libelle: 'Vue mensuelle' }, { valeur: 'annuelle', libelle: 'Vue annuelle' }]} />
        {onglet === 'liste' ? <Bouton onClick={() => setEdition('nouvelle')}><Plus className="h-5 w-5" /> Charge</Bouton> : (
          <>
            <select className="champ w-auto" value={annee} onChange={(e) => setAnnee(e.target.value)} aria-label="Année">{[0, 1, 2].map((d) => String(Number(jourParis().slice(0, 4)) - d)).map((a) => <option key={a}>{a}</option>)}</select>
            <Bouton variante="secondaire" onClick={() => telecharger(`/exports/charges.csv?du=${annee}-01-01&au=${annee}-12-31`)}><Download className="h-5 w-5" /> CSV</Bouton>
          </>
        )}
      </EnTetePage>
      {erreur && <div className="mb-3"><Alerte>{erreur}</Alerte></div>}

      {onglet === 'liste' && (!liste.donnees ? <Chargement /> : (
        <div className="carte overflow-x-auto">
          <table className="tableau">
            <thead><tr><th>Libellé</th><th>Catégorie</th><th>Nature</th><th>Périodicité</th><th className="text-right">Montant HT</th><th className="text-right">TVA</th><th>Depuis</th><th>Justificatif</th><th /></tr></thead>
            <tbody>
              {liste.donnees.map((c) => (
                <tr key={c.id}>
                  <td className="font-semibold">{c.libelle}</td>
                  <td>{LIBELLES_CATEGORIE_CHARGE[c.categorie]}</td>
                  <td><Badge couleur={c.nature === 'FIXE' ? 'bleu' : 'gris'}>{c.nature === 'FIXE' ? 'Fixe' : 'Variable'}</Badge></td>
                  <td>{LIB_PERIODICITE[c.periodicite]}</td>
                  <td className="chiffre text-right">{c.pourcentCaBp ? `${formatTaux(c.pourcentCaBp)} du CA ${c.baseCa === 'LIVRAISON' ? 'livraison' : 'total'}` : formatEuro(c.montantHtCents)}</td>
                  <td className="chiffre text-right">{formatTaux(c.tauxTvaBp)}</td>
                  <td className="chiffre">{formatJour(c.date)}{c.dateFin ? ` → ${formatJour(c.dateFin)}` : ''}</td>
                  <td>{c.justificatif ? <a className="inline-flex min-h-tactile items-center gap-1 font-semibold text-blue-700 underline dark:text-blue-400" href={urlProtegee(`/fichiers/justificatifs/${c.justificatif}`)} target="_blank" rel="noreferrer">{c.justificatif.endsWith('.pdf') ? <FileText className="h-4 w-4" /> : <Paperclip className="h-4 w-4" />} Voir</a> : '—'}</td>
                  <td className="flex gap-1">
                    <Bouton variante="fantome" aria-label="Modifier" onClick={() => setEdition(c)}><Pencil className="h-5 w-5" /></Bouton>
                    <Bouton variante="fantome" aria-label="Supprimer" onClick={() => supprimer(c)}><Trash2 className="h-5 w-5 text-red-600" /></Bouton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}

      {onglet === 'mensuelle' && (!synthese.donnees ? <Chargement /> : (
        <div className="carte overflow-x-auto">
          <table className="tableau">
            <thead><tr><th>Catégorie</th>{synthese.donnees.parMois.map((m) => <th key={m.mois} className="text-right">{MOIS[Number(m.mois.slice(5)) - 1]}</th>)}<th className="text-right">Total</th></tr></thead>
            <tbody>
              {categories.map((c) => (
                <tr key={c}>
                  <td className="font-semibold">{LIBELLES_CATEGORIE_CHARGE[c]}</td>
                  {synthese.donnees!.parMois.map((m) => <td key={m.mois} className="chiffre text-right">{m.parCategorie[c] ? formatEuro(m.parCategorie[c]) : '—'}</td>)}
                  <td className="chiffre text-right font-bold">{formatEuro(synthese.donnees!.parCategorie.find((x) => x.categorie === c)?.montantHtCents ?? 0)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr><td className="font-bold">Total HT</td>{synthese.donnees.parMois.map((m) => <td key={m.mois} className="chiffre text-right font-bold">{formatEuro(m.montantHtCents)}</td>)}<td className="chiffre text-right font-extrabold">{formatEuro(synthese.donnees.totalHtCents)}</td></tr>
              <tr><td>dont fixes</td>{synthese.donnees.parMois.map((m) => <td key={m.mois} className="chiffre text-right">{formatEuro(m.fixesHtCents)}</td>)}<td className="chiffre text-right">{formatEuro(synthese.donnees.fixesHtCents)}</td></tr>
            </tfoot>
          </table>
          <p className="p-3 text-xs text-slate-500">Les commissions en % du CA sont calculées sur le CA réellement encaissé : les mois futurs n’en comportent pas encore.</p>
        </div>
      ))}

      {onglet === 'annuelle' && (!synthese.donnees ? <Chargement /> : (
        <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
          <BarresHorizontales titre={`Charges ${annee} par catégorie (HT)`} donnees={synthese.donnees.parCategorie.map((c) => ({ nom: LIBELLES_CATEGORIE_CHARGE[c.categorie], valeur: c.montantHtCents }))} />
          <div className="space-y-3">
            <div className="carte p-4"><div className="text-xs font-bold uppercase text-slate-500">Total annuel HT</div><div className="chiffre text-3xl font-extrabold">{formatEuro(synthese.donnees.totalHtCents)}</div></div>
            <div className="carte p-4"><div className="text-xs font-bold uppercase text-slate-500">Charges fixes</div><div className="chiffre text-2xl font-bold">{formatEuro(synthese.donnees.fixesHtCents)}</div></div>
            <div className="carte p-4"><div className="text-xs font-bold uppercase text-slate-500">Charges variables</div><div className="chiffre text-2xl font-bold">{formatEuro(synthese.donnees.variablesHtCents)}</div></div>
          </div>
        </div>
      ))}

      {edition && <FormCharge initiale={edition === 'nouvelle' ? undefined : edition} onFermer={() => setEdition(null)} onEnregistre={() => { setEdition(null); liste.recharger(); }} />}
    </div>
  );
}
