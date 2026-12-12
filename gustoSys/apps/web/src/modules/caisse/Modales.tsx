import { useState } from 'react';
import { Ban, Printer } from 'lucide-react';
import { formatDateHeure, formatEuro, formatTaux, parseTaux, LIBELLES_MODE_CONSO, type Remise } from '@gustosys/shared';
import { Alerte, Badge, Bouton, Champ, Chargement, Modale, Onglets } from '../../components/ui';
import { SaisieMontant } from '../../components/Pave';
import { ValidationResponsable } from '../../components/ValidationResponsable';
import { api, messageErreur } from '../../lib/api';
import { useDonnees } from '../../lib/useDonnees';
import { useSession } from '../../lib/session';
import type { TicketApi } from '../../lib/types';
import type { Panier } from './panier';

export function ModaleRemise({ sousTotalCents, onValider, onFermer, horsLigne }: { sousTotalCents: number; onValider: (r: Remise | null, jeton?: string, valideur?: string) => void; onFermer: () => void; horsLigne: boolean }) {
  const { peut } = useSession();
  const [type, setType] = useState<'POURCENT' | 'MONTANT'>('POURCENT');
  const [pourcent, setPourcent] = useState('10');
  const [montant, setMontant] = useState(0);
  const [validation, setValidation] = useState(false);
  const bp = parseTaux(pourcent);
  const remise: Remise | null = type === 'POURCENT' ? (bp && bp > 0 && bp <= 10000 ? { type, valeur: bp } : null) : montant > 0 ? { type, valeur: Math.min(montant, sousTotalCents) } : null;
  const valider = () => {
    if (!remise) return;
    if (peut('remise')) onValider(remise);
    else setValidation(true);
  };
  return (
    <>
      <Modale titre="Remise" onFermer={onFermer} pied={<><Bouton variante="secondaire" onClick={() => onValider(null)}>Supprimer la remise</Bouton><Bouton variante="succes" disabled={!remise || (horsLigne && !peut('remise'))} onClick={valider}>Appliquer</Bouton></>}>
        <div className="space-y-4">
          {!peut('remise') && <Alerte type="info">{horsLigne ? 'Hors ligne, seule une personne connectée en tant que responsable peut accorder une remise.' : 'Une remise doit être validée par le PIN d’un responsable.'}</Alerte>}
          <Onglets valeur={type} onChange={setType} options={[{ valeur: 'POURCENT', libelle: 'En %' }, { valeur: 'MONTANT', libelle: 'En €' }]} />
          {type === 'POURCENT' ? (
            <div className="space-y-2">
              <div className="grid grid-cols-4 gap-2">
                {['5', '10', '15', '20', '25', '30', '50', '100'].map((v) => (
                  <Bouton key={v} variante={pourcent === v ? 'primaire' : 'secondaire'} onClick={() => setPourcent(v)}>{v} %</Bouton>
                ))}
              </div>
              <Champ libelle="Autre pourcentage"><input className="champ" inputMode="decimal" value={pourcent} onChange={(e) => setPourcent(e.target.value)} /></Champ>
            </div>
          ) : (
            <SaisieMontant cents={montant} onChange={setMontant} />
          )}
          {remise && <p className="text-center font-semibold">Remise : {type === 'POURCENT' ? formatTaux(remise.valeur) : formatEuro(remise.valeur)} sur {formatEuro(sousTotalCents)}</p>}
        </div>
      </Modale>
      {validation && (
        <ValidationResponsable permission="remise" raison="Saisissez le PIN d’un manager ou administrateur pour valider la remise." onFermer={() => setValidation(false)} onValide={(j, nom) => onValider(remise, j, nom)} />
      )}
    </>
  );
}

export function ModaleOuverture({ onOuverte }: { onOuverte: () => void }) {
  const [fond, setFond] = useState(15000);
  const [erreur, setErreur] = useState<string | null>(null);
  const ouvrir = async () => {
    try {
      await api('/caisse/session/ouvrir', { corps: { fondCaisseCents: fond } });
      onOuverte();
    } catch (e) {
      setErreur(messageErreur(e));
    }
  };
  return (
    <div className="mx-auto mt-6 max-w-md p-4">
      <div className="carte space-y-4 p-6">
        <h1 className="text-2xl font-extrabold">Ouverture de caisse</h1>
        <p className="text-slate-600 dark:text-slate-300">Comptez le fond de caisse présent dans le tiroir.</p>
        <SaisieMontant cents={fond} onChange={setFond} raccourcis={[10000, 15000, 20000, 30000]} onValider={ouvrir} libelleValider="Ouvrir la caisse" />
        {erreur && <Alerte>{erreur}</Alerte>}
      </div>
    </div>
  );
}

export function ModaleAttente({ tickets, onRappeler, onSupprimer, onFermer }: { tickets: Panier[]; onRappeler: (p: Panier) => void; onSupprimer: (uuid: string) => void; onFermer: () => void }) {
  return (
    <Modale titre={`Tickets en attente (${tickets.length})`} onFermer={onFermer}>
      {tickets.length === 0 ? (
        <p className="text-center text-slate-500">Aucun ticket en attente.</p>
      ) : (
        <ul className="space-y-2">
          {tickets.map((t) => (
            <li key={t.uuid} className="flex items-center gap-2 rounded-2xl p-3 ring-1 ring-slate-200 dark:ring-slate-700">
              <div className="flex-1">
                <div className="font-bold">{t.libelleAttente}</div>
                <div className="text-sm text-slate-500">{LIBELLES_MODE_CONSO[t.modeConso]} · {t.lignes.reduce((s, l) => s + l.quantite, 0)} article(s)</div>
              </div>
              <Bouton variante="succes" onClick={() => onRappeler(t)}>Rappeler</Bouton>
              <Bouton variante="fantome" onClick={() => onSupprimer(t.uuid)} aria-label="Supprimer">✕</Bouton>
            </li>
          ))}
        </ul>
      )}
    </Modale>
  );
}

export function ModaleHistorique({ onImprimer, onFermer }: { onImprimer: (t: TicketApi, duplicata: boolean) => void; onFermer: () => void }) {
  const { peut } = useSession();
  const { donnees, erreur, recharger } = useDonnees<(TicketApi & { annulation: { id: number } | null })[]>('/caisse/tickets?limite=200');
  const [cible, setCible] = useState<TicketApi | null>(null);
  const [motif, setMotif] = useState('');
  const [validation, setValidation] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const annuler = async (jeton?: string) => {
    if (!cible) return;
    try {
      const a = await api<TicketApi>(`/caisse/tickets/${cible.id}/annuler`, { corps: { motif, jetonValidation: jeton } });
      setCible(null);
      setMotif('');
      setValidation(false);
      setMsg(`Ticket n° ${cible.numeroJour} annulé (ticket d’annulation n° ${a.numeroJour}).`);
      recharger();
      onImprimer(a, false);
      window.dispatchEvent(new Event('gusto:stock-modifie'));
    } catch (e) {
      setMsg(messageErreur(e));
    }
  };
  const reimprimer = async (t: TicketApi) => {
    const d = await api<{ ticket: TicketApi }>(`/caisse/tickets/${t.id}`);
    await api(`/caisse/tickets/${t.id}/reimpression`, { corps: {} });
    onImprimer(d.ticket, true);
  };

  return (
    <Modale titre="Tickets du jour" onFermer={onFermer} large>
      {msg && <div className="mb-3"><Alerte type="info">{msg}</Alerte></div>}
      {erreur && <Alerte>{erreur}</Alerte>}
      {!donnees ? <Chargement /> : (
        <table className="tableau">
          <thead><tr><th>N°</th><th>Heure</th><th>Serveur</th><th>Mode</th><th className="text-right">Total</th><th /></tr></thead>
          <tbody>
            {donnees.map((t) => (
              <tr key={t.id} className={t.type === 'ANNULATION' || t.annulation ? 'text-slate-400 line-through decoration-1' : ''}>
                <td className="chiffre font-bold">{t.numeroJour} {t.type === 'ANNULATION' && <Badge couleur="rouge">Annulation</Badge>}</td>
                <td className="chiffre">{formatDateHeure(t.creeLocalAt).slice(11)}</td>
                <td>{t.serveur.nom}</td>
                <td>{LIBELLES_MODE_CONSO[t.modeConso]}</td>
                <td className="chiffre text-right font-semibold">{formatEuro(t.totalTtcCents)}</td>
                <td className="flex justify-end gap-1 no-underline">
                  <Bouton variante="fantome" aria-label="Réimprimer" onClick={() => reimprimer(t)}><Printer className="h-5 w-5" /></Bouton>
                  {t.type === 'VENTE' && !t.annulation && <Bouton variante="fantome" aria-label="Annuler" onClick={() => setCible(t)}><Ban className="h-5 w-5 text-red-600" /></Bouton>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {cible && (
        <Modale titre={`Annuler le ticket n° ${cible.numeroJour} (${formatEuro(cible.totalTtcCents)})`} onFermer={() => setCible(null)}
          pied={<Bouton variante="danger" disabled={motif.trim().length < 3} onClick={() => (peut('annulation') ? annuler() : setValidation(true))}>Annuler le ticket</Bouton>}>
          <Alerte type="avertissement">Le ticket n’est jamais supprimé : un ticket d’annulation négatif est créé et le stock est réintégré.</Alerte>
          <div className="mt-4 flex flex-wrap gap-2">
            {['Erreur de saisie', 'Client parti', 'Commande en double', 'Produit refusé'].map((m) => <Bouton key={m} variante="secondaire" onClick={() => setMotif(m)}>{m}</Bouton>)}
          </div>
          <div className="mt-3"><Champ libelle="Motif (obligatoire)"><input className="champ" value={motif} onChange={(e) => setMotif(e.target.value)} maxLength={200} /></Champ></div>
        </Modale>
      )}
      {validation && <ValidationResponsable permission="annulation" raison="Une annulation doit être validée par un manager ou un administrateur." onFermer={() => setValidation(false)} onValide={(j) => annuler(j)} />}
    </Modale>
  );
}
