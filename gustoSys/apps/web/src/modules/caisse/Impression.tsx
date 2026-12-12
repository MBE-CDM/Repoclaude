import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { formatDateHeure, formatEuro, formatJour, formatTaux, LIBELLES_MODE_CONSO, LIBELLES_PAIEMENT, type ModePaiement } from '@gustosys/shared';
import type { Etablissement, TicketApi } from '../../lib/types';
import { envoyer, eposActif, type DocumentEpos } from '../../lib/imprimante';

/**
 * Imprime un document :
 * - sur l'imprimante thermique réseau (ePOS) si elle est configurée sur cet appareil et que `epos` est fourni ;
 * - sinon (ou si l'imprimante est injoignable) via l'impression du navigateur (AirPrint sur iPhone).
 */
export function Imprimer({ children, onTermine, epos }: { children: ReactNode; onTermine: () => void; epos?: () => DocumentEpos }) {
  const [navigateur, setNavigateur] = useState(!epos || !eposActif());
  // Un ticket ne doit partir qu'une fois vers l'imprimante, même si l'effet est rejoué (StrictMode, re-rendu).
  const envoye = useRef(false);
  const fin = useRef(onTermine);
  fin.current = onTermine;
  useEffect(() => {
    if (navigateur || envoye.current) return;
    envoye.current = true;
    envoyer(epos!())
      .then(() => fin.current())
      .catch((e: Error) => {
        window.dispatchEvent(new CustomEvent('gusto:imprimante-erreur', { detail: `${e.message} Impression via le navigateur.` }));
        setNavigateur(true);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigateur]);
  useEffect(() => {
    if (!navigateur) return;
    const fin = () => onTermine();
    window.addEventListener('afterprint', fin);
    const t = setTimeout(() => window.print(), 150);
    return () => {
      clearTimeout(t);
      window.removeEventListener('afterprint', fin);
    };
  }, [navigateur, onTermine]);
  return navigateur ? createPortal(children, document.getElementById('zone-impression')!) : null;
}

const ligneStyle = 'flex justify-between gap-2';

/** Ticket client 80 mm avec les mentions obligatoires. */
export function TicketImprime({ ticket, etablissement, duplicata }: { ticket: TicketApi; etablissement: Etablissement; duplicata?: boolean }) {
  const annulation = ticket.type === 'ANNULATION';
  const rendu = ticket.paiements.reduce((s, p) => s + (p.renduCents ?? 0), 0);
  return (
    <div style={{ width: '72mm', margin: '0 auto', padding: '4mm 0', fontFamily: 'ui-monospace, Menlo, Consolas, monospace', fontSize: '11px', color: '#000', lineHeight: 1.35 }}>
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: '15px', fontWeight: 800 }}>{etablissement.raisonSociale}</div>
        <div>{etablissement.adresse}</div>
        <div>{etablissement.codePostal} {etablissement.ville}</div>
        {etablissement.telephone && <div>Tél. {etablissement.telephone}</div>}
        <div>SIRET {etablissement.siret}</div>
        <div>TVA intracom. {etablissement.tvaIntracom}</div>
      </div>
      <hr style={{ borderTop: '1px dashed #000', margin: '6px 0' }} />
      {duplicata && <div style={{ textAlign: 'center', fontWeight: 800 }}>*** DUPLICATA ***</div>}
      {annulation && <div style={{ textAlign: 'center', fontWeight: 800 }}>*** TICKET D'ANNULATION ***</div>}
      <div className={ligneStyle}><span>Ticket n° {ticket.numeroJour || ticket.numeroProvisoire}</span><span>{formatDateHeure(ticket.creeLocalAt)}</span></div>
      <div className={ligneStyle}><span>{LIBELLES_MODE_CONSO[ticket.modeConso]}</span><span>Serveur : {ticket.serveur.nom}</span></div>
      {ticket.sequence > 0 && <div>Séquence fiscale : {ticket.sequence}</div>}
      {ticket.creeHorsLigne && <div>Vente hors ligne{ticket.numeroProvisoire ? ` (n° provisoire ${ticket.numeroProvisoire})` : ''}</div>}
      {annulation && ticket.ticketAnnule && <div>Annule le ticket n° {ticket.ticketAnnule.numeroJour} du {formatJour(ticket.ticketAnnule.dateJour)}</div>}
      {annulation && ticket.motifAnnulation && <div>Motif : {ticket.motifAnnulation}</div>}
      <hr style={{ borderTop: '1px dashed #000', margin: '6px 0' }} />
      {ticket.lignes.map((l) => {
        const d = JSON.parse(l.detailsJson || '{}') as { options?: { nom: string }[]; composants?: { libelle: string; options?: { nom: string }[] }[]; supplements?: { nom: string; prixTtcCents: number }[] };
        return (
          <div key={l.id} style={{ marginBottom: '3px' }}>
            <div className={ligneStyle}>
              <span>{l.quantite} × {l.libelle}</span>
              <span>{formatEuro(l.totalTtcCents + l.remiseCents)}</span>
            </div>
            <div style={{ paddingLeft: '8px', fontSize: '10px' }}>
              {l.quantite !== 1 && <div>PU {formatEuro(l.prixUnitaireTtcCents)}</div>}
              {d.options?.length ? <div>{d.options.map((o) => o.nom).join(', ')}</div> : null}
              {d.composants?.map((c, i) => <div key={i}>- {c.libelle}{c.options?.length ? ` (${c.options.map((o) => o.nom).join(', ')})` : ''}</div>)}
              {d.supplements?.map((s, i) => <div key={i}>+ {s.nom} {formatEuro(s.prixTtcCents)}</div>)}
              {l.commentaire && <div>« {l.commentaire} »</div>}
              <div>TVA {formatTaux(l.tauxBp)}{d.composants ? ' (mixte)' : ''}</div>
            </div>
          </div>
        );
      })}
      <hr style={{ borderTop: '1px dashed #000', margin: '6px 0' }} />
      {ticket.remiseCents !== 0 && (
        <>
          <div className={ligneStyle}><span>Sous-total</span><span>{formatEuro(ticket.sousTotalTtcCents)}</span></div>
          <div className={ligneStyle}><span>Remise</span><span>-{formatEuro(Math.abs(ticket.remiseCents))}</span></div>
        </>
      )}
      <div className={ligneStyle}><span>Total HT</span><span>{formatEuro(ticket.totalHtCents)}</span></div>
      <table style={{ width: '100%', fontSize: '10px', margin: '3px 0' }}>
        <thead><tr><th style={{ textAlign: 'left' }}>Taux</th><th style={{ textAlign: 'right' }}>Base HT</th><th style={{ textAlign: 'right' }}>TVA</th><th style={{ textAlign: 'right' }}>TTC</th></tr></thead>
        <tbody>
          {ticket.ventilationTva.map((v) => (
            <tr key={v.tauxBp}><td>{formatTaux(v.tauxBp)}</td><td style={{ textAlign: 'right' }}>{formatEuro(v.baseHtCents)}</td><td style={{ textAlign: 'right' }}>{formatEuro(v.tvaCents)}</td><td style={{ textAlign: 'right' }}>{formatEuro(v.ttcCents)}</td></tr>
          ))}
        </tbody>
      </table>
      <div className={ligneStyle}><span>Total TVA</span><span>{formatEuro(ticket.totalTvaCents)}</span></div>
      <div className={ligneStyle} style={{ fontSize: '15px', fontWeight: 800 }}><span>TOTAL TTC</span><span>{formatEuro(ticket.totalTtcCents)}</span></div>
      <hr style={{ borderTop: '1px dashed #000', margin: '6px 0' }} />
      {ticket.paiements.map((p, i) => (
        <div key={i} className={ligneStyle}>
          <span>{LIBELLES_PAIEMENT[p.mode as ModePaiement] ?? p.mode}</span>
          <span>{formatEuro(p.recuCents ?? p.montantCents)}</span>
        </div>
      ))}
      {rendu > 0 && <div className={ligneStyle}><span>Rendu monnaie</span><span>{formatEuro(rendu)}</span></div>}
      <hr style={{ borderTop: '1px dashed #000', margin: '6px 0' }} />
      <div style={{ textAlign: 'center', whiteSpace: 'pre-line' }}>{etablissement.piedTicket}</div>
      <div style={{ marginTop: '6px', fontSize: '8px', wordBreak: 'break-all', textAlign: 'center' }}>
        {ticket.hash ? `Empreinte : ${ticket.hash.slice(0, 32)}…` : 'Empreinte : en attente de synchronisation'}
      </div>
    </div>
  );
}
