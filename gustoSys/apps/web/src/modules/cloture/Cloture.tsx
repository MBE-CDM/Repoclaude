import { useMemo, useState } from 'react';
import { Printer } from 'lucide-react';
import { formatDateHeure, formatEuro, formatJour, formatTaux, LIBELLES_MODE_CONSO, type ModeConso } from '@gustosys/shared';
import { Alerte, Badge, Bouton, Chargement, EnTetePage, Kpi, Modale, Onglets } from '../../components/ui';
import { api, messageErreur } from '../../lib/api';
import { useDonnees } from '../../lib/useDonnees';
import type { Etablissement } from '../../lib/types';
import { documentCloture } from '../../lib/imprimante';
import { Imprimer } from '../caisse/Impression';

interface Synthese {
  nbTickets: number; nbVentes: number; nbAnnulations: number; premiereSequence: number | null; derniereSequence: number | null;
  totalHtCents: number; totalTvaCents: number; totalTtcCents: number; totalRemisesCents: number; montantAnnulationsCents: number; panierMoyenCents: number;
  parPaiement: { mode: string; libelle: string; montantCents: number; nb: number }[];
  parTva: { tauxBp: number; baseHtCents: number; tvaCents: number; ttcCents: number }[];
  parServeur: { serveurId: number; nom: string; nbTickets: number; totalTtcCents: number }[];
  parModeConso: { mode: string; nbTickets: number; totalTtcCents: number }[];
  especesEncaisseesCents: number;
  fondCaisseCents?: number;
}
interface ClotureApi {
  id: number; sequence: number; type: 'JOUR' | 'MOIS' | 'ANNEE'; periode: string; nbTickets: number; totalHtCents: number; totalTvaCents: number; totalTtcCents: number;
  grandTotalPerpetuelCents: number; especesTheoriquesCents: number | null; especesCompteesCents: number | null; ecartEspecesCents: number | null; hash: string; createdAt: string; details: Synthese;
}

const COUPURES = [50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50, 20, 10, 5, 2, 1];

function DetailSynthese({ s }: { s: Synthese }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="carte overflow-hidden">
        <h3 className="px-4 pt-3 font-bold">Par mode de paiement</h3>
        <table className="tableau"><tbody>{s.parPaiement.map((p) => <tr key={p.mode}><td>{p.libelle}</td><td className="chiffre text-right">{p.nb}</td><td className="chiffre text-right font-semibold">{formatEuro(p.montantCents)}</td></tr>)}</tbody></table>
      </div>
      <div className="carte overflow-hidden">
        <h3 className="px-4 pt-3 font-bold">Par taux de TVA</h3>
        <table className="tableau"><thead><tr><th>Taux</th><th className="text-right">Base HT</th><th className="text-right">TVA</th><th className="text-right">TTC</th></tr></thead>
          <tbody>{s.parTva.map((t) => <tr key={t.tauxBp}><td>{formatTaux(t.tauxBp)}</td><td className="chiffre text-right">{formatEuro(t.baseHtCents)}</td><td className="chiffre text-right">{formatEuro(t.tvaCents)}</td><td className="chiffre text-right font-semibold">{formatEuro(t.ttcCents)}</td></tr>)}</tbody></table>
      </div>
      <div className="carte overflow-hidden">
        <h3 className="px-4 pt-3 font-bold">Par serveur</h3>
        <table className="tableau"><tbody>{s.parServeur.map((p) => <tr key={p.serveurId}><td>{p.nom}</td><td className="chiffre text-right">{p.nbTickets} tickets</td><td className="chiffre text-right font-semibold">{formatEuro(p.totalTtcCents)}</td></tr>)}</tbody></table>
      </div>
      <div className="carte overflow-hidden">
        <h3 className="px-4 pt-3 font-bold">Par mode de consommation</h3>
        <table className="tableau"><tbody>{s.parModeConso.map((p) => <tr key={p.mode}><td>{LIBELLES_MODE_CONSO[p.mode as ModeConso]}</td><td className="chiffre text-right">{p.nbTickets}</td><td className="chiffre text-right font-semibold">{formatEuro(p.totalTtcCents)}</td></tr>)}</tbody></table>
      </div>
    </div>
  );
}

function TicketZ({ c, e }: { c: ClotureApi; e: Etablissement }) {
  const s = c.details;
  const l = 'flex justify-between';
  const titre = c.type === 'JOUR' ? `TICKET Z — ${formatJour(c.periode)}` : c.type === 'MOIS' ? `CLÔTURE MENSUELLE — ${formatJour(c.periode)}` : `CLÔTURE ANNUELLE — ${c.periode}`;
  return (
    <div style={{ width: '72mm', margin: '0 auto', padding: '4mm 0', fontFamily: 'ui-monospace, Menlo, Consolas, monospace', fontSize: '11px', color: '#000' }}>
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontWeight: 800, fontSize: '14px' }}>{e.raisonSociale}</div>
        <div>{e.adresse}, {e.codePostal} {e.ville}</div>
        <div>SIRET {e.siret} · TVA {e.tvaIntracom}</div>
        <div style={{ fontWeight: 800, marginTop: '6px' }}>{titre}</div>
        <div>Clôture n° {c.sequence} · {formatDateHeure(c.createdAt)}</div>
      </div>
      <hr style={{ borderTop: '1px dashed #000', margin: '6px 0' }} />
      <div className={l}><span>Tickets</span><span>{c.nbTickets} (dont {s.nbAnnulations} annul.)</span></div>
      {s.premiereSequence && <div className={l}><span>Séquences</span><span>{s.premiereSequence} → {s.derniereSequence}</span></div>}
      <div className={l}><span>Panier moyen</span><span>{formatEuro(s.panierMoyenCents)}</span></div>
      <div className={l}><span>Remises</span><span>{formatEuro(s.totalRemisesCents)}</span></div>
      <div className={l}><span>Annulations</span><span>{formatEuro(s.montantAnnulationsCents)}</span></div>
      <hr style={{ borderTop: '1px dashed #000', margin: '6px 0' }} />
      {s.parTva.map((t) => <div key={t.tauxBp} className={l}><span>TVA {formatTaux(t.tauxBp)} sur {formatEuro(t.baseHtCents)}</span><span>{formatEuro(t.tvaCents)}</span></div>)}
      <div className={l}><span>Total HT</span><span>{formatEuro(c.totalHtCents)}</span></div>
      <div className={l}><span>Total TVA</span><span>{formatEuro(c.totalTvaCents)}</span></div>
      <div className={l} style={{ fontWeight: 800, fontSize: '13px' }}><span>TOTAL TTC</span><span>{formatEuro(c.totalTtcCents)}</span></div>
      <hr style={{ borderTop: '1px dashed #000', margin: '6px 0' }} />
      {s.parPaiement.map((p) => <div key={p.mode} className={l}><span>{p.libelle}</span><span>{formatEuro(p.montantCents)}</span></div>)}
      <hr style={{ borderTop: '1px dashed #000', margin: '6px 0' }} />
      {s.parServeur.map((p) => <div key={p.serveurId} className={l}><span>{p.nom} ({p.nbTickets})</span><span>{formatEuro(p.totalTtcCents)}</span></div>)}
      {c.especesTheoriquesCents !== null && (
        <>
          <hr style={{ borderTop: '1px dashed #000', margin: '6px 0' }} />
          <div className={l}><span>Fond de caisse</span><span>{formatEuro(s.fondCaisseCents ?? 0)}</span></div>
          <div className={l}><span>Espèces théoriques</span><span>{formatEuro(c.especesTheoriquesCents)}</span></div>
          <div className={l}><span>Espèces comptées</span><span>{formatEuro(c.especesCompteesCents ?? 0)}</span></div>
          <div className={l} style={{ fontWeight: 800 }}><span>Écart</span><span>{formatEuro(c.ecartEspecesCents ?? 0, { signe: true })}</span></div>
        </>
      )}
      <hr style={{ borderTop: '1px dashed #000', margin: '6px 0' }} />
      <div className={l}><span>Grand total perpétuel</span><span>{formatEuro(c.grandTotalPerpetuelCents)}</span></div>
      <div style={{ fontSize: '8px', wordBreak: 'break-all', marginTop: '6px' }}>Empreinte : {c.hash}</div>
    </div>
  );
}

export default function Cloture() {
  const [onglet, setOnglet] = useState<'jour' | 'historique'>('jour');
  const x = useDonnees<{ session: { id: number; dateJour: string; ouvertAt: string; fondCaisseCents: number }; synthese: Synthese; especesTheoriquesCents: number }>(onglet === 'jour' ? '/cloture/x' : null, [onglet]);
  const [typeHist, setTypeHist] = useState<'JOUR' | 'MOIS' | 'ANNEE'>('JOUR');
  const hist = useDonnees<ClotureApi[]>(onglet === 'historique' ? `/cloture?type=${typeHist}` : null, [onglet, typeHist]);
  const etab = useDonnees<Etablissement>('/admin/parametres');
  const [comptage, setComptage] = useState<Record<number, number>>({});
  const [confirmer, setConfirmer] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [aImprimer, setAImprimer] = useState<ClotureApi | null>(null);
  const compte = useMemo(() => Object.entries(comptage).reduce((s, [c, n]) => s + Number(c) * n, 0), [comptage]);

  const cloturer = async () => {
    try {
      const r = await api<{ z: Omit<ClotureApi, 'details'> & { detailsJson: string } }>('/cloture/z', { corps: { especesCompteesCents: compte } });
      setConfirmer(false);
      setAImprimer({ ...r.z, details: JSON.parse(r.z.detailsJson) } as ClotureApi);
      setComptage({});
      x.recharger();
    } catch (e) {
      setErreur(messageErreur(e));
    }
  };

  return (
    <div className="mx-auto max-w-7xl p-4">
      <EnTetePage titre="Clôture de caisse">
        <Onglets valeur={onglet} onChange={setOnglet} options={[{ valeur: 'jour', libelle: 'Journée en cours' }, { valeur: 'historique', libelle: 'Historique des clôtures' }]} />
      </EnTetePage>
      {erreur && <div className="mb-3"><Alerte>{erreur}</Alerte></div>}

      {onglet === 'jour' && (
        x.erreur ? <Alerte type="info">{x.erreur === 'Aucune caisse ouverte' ? 'Aucune caisse ouverte : la journée est déjà clôturée ou n’a pas commencé.' : x.erreur}</Alerte> :
        !x.donnees ? <Chargement /> : (
          <div className="space-y-4">
            <p className="text-slate-600 dark:text-slate-300">Rapport X (lecture intermédiaire) — caisse ouverte le {formatDateHeure(x.donnees.session.ouvertAt)} avec un fond de {formatEuro(x.donnees.session.fondCaisseCents)}.</p>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Kpi titre="CA TTC" valeur={formatEuro(x.donnees.synthese.totalTtcCents)} sous={`HT ${formatEuro(x.donnees.synthese.totalHtCents)}`} />
              <Kpi titre="Tickets" valeur={x.donnees.synthese.nbVentes} sous={`${x.donnees.synthese.nbAnnulations} annulation(s)`} />
              <Kpi titre="Panier moyen" valeur={formatEuro(x.donnees.synthese.panierMoyenCents)} />
              <Kpi titre="Espèces théoriques" valeur={formatEuro(x.donnees.especesTheoriquesCents)} sous="fond + espèces encaissées" />
            </div>
            <DetailSynthese s={x.donnees.synthese} />
            <div className="carte p-4">
              <h2 className="mb-3 text-xl font-extrabold">Comptage des espèces</h2>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                {COUPURES.map((c) => (
                  <label key={c} className="flex items-center gap-2 rounded-xl p-2 ring-1 ring-slate-200 dark:ring-slate-700">
                    <span className="chiffre w-20 text-right font-bold">{formatEuro(c)}</span>
                    <span>×</span>
                    <input className="champ w-20" type="number" inputMode="numeric" min={0} value={comptage[c] ?? ''} onChange={(e) => setComptage((s) => ({ ...s, [c]: Math.max(0, parseInt(e.target.value || '0', 10)) }))} aria-label={`Nombre de ${formatEuro(c)}`} />
                  </label>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <div className="text-lg">
                  Compté : <strong className="chiffre">{formatEuro(compte)}</strong> · Écart :{' '}
                  <strong className={`chiffre ${compte - x.donnees.especesTheoriquesCents === 0 ? 'text-emerald-600' : 'text-red-600'}`}>{formatEuro(compte - x.donnees.especesTheoriquesCents, { signe: true })}</strong>
                </div>
                <Bouton variante="danger" grand onClick={() => setConfirmer(true)}>Clôturer la journée (ticket Z)</Bouton>
              </div>
            </div>
          </div>
        )
      )}

      {onglet === 'historique' && (
        <div className="space-y-3">
          <Onglets valeur={typeHist} onChange={setTypeHist} options={[{ valeur: 'JOUR', libelle: 'Journalières' }, { valeur: 'MOIS', libelle: 'Mensuelles' }, { valeur: 'ANNEE', libelle: 'Annuelles' }]} />
          {!hist.donnees ? <Chargement /> : hist.donnees.length === 0 ? <p className="text-slate-500">Aucune clôture.</p> : (
            <div className="carte overflow-x-auto">
              <table className="tableau">
                <thead><tr><th>N°</th><th>Période</th><th className="text-right">Tickets</th><th className="text-right">CA TTC</th><th className="text-right">TVA</th><th className="text-right">Écart espèces</th><th className="text-right">Grand total</th><th /></tr></thead>
                <tbody>
                  {hist.donnees.map((c) => (
                    <tr key={c.id}>
                      <td className="chiffre">{c.sequence}</td>
                      <td>{formatJour(c.periode)}</td>
                      <td className="chiffre text-right">{c.nbTickets}</td>
                      <td className="chiffre text-right font-semibold">{formatEuro(c.totalTtcCents)}</td>
                      <td className="chiffre text-right">{formatEuro(c.totalTvaCents)}</td>
                      <td className="chiffre text-right">{c.ecartEspecesCents === null ? '—' : <Badge couleur={c.ecartEspecesCents === 0 ? 'vert' : Math.abs(c.ecartEspecesCents) > 500 ? 'rouge' : 'orange'}>{formatEuro(c.ecartEspecesCents, { signe: true })}</Badge>}</td>
                      <td className="chiffre text-right">{formatEuro(c.grandTotalPerpetuelCents)}</td>
                      <td><Bouton variante="fantome" aria-label="Imprimer" onClick={() => setAImprimer(c)}><Printer className="h-5 w-5" /></Bouton></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {confirmer && x.donnees && (
        <Modale titre="Confirmer la clôture" onFermer={() => setConfirmer(false)} pied={<><Bouton variante="secondaire" onClick={() => setConfirmer(false)}>Retour</Bouton><Bouton variante="danger" onClick={cloturer}>Clôturer définitivement</Bouton></>}>
          <p>La clôture est <strong>définitive</strong> : plus aucune vente ne pourra être ajoutée à cette journée.</p>
          <p className="mt-2">Espèces comptées : <strong>{formatEuro(compte)}</strong> (écart {formatEuro(compte - x.donnees.especesTheoriquesCents, { signe: true })}).</p>
          <p className="mt-2 text-sm text-slate-500">Les tickets en attente seront supprimés.</p>
        </Modale>
      )}
      {aImprimer && etab.donnees && (
        <Imprimer onTermine={() => setAImprimer(null)} epos={() => documentCloture(aImprimer, etab.donnees!)}><TicketZ c={aImprimer} e={etab.donnees} /></Imprimer>
      )}
    </div>
  );
}
