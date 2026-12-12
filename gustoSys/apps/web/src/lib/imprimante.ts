/**
 * Impression thermique directe via Epson ePOS-Print (XML sur HTTP/HTTPS, réseau local).
 *
 * Fonctionne depuis n'importe quel navigateur, iPhone compris, sans logiciel intermédiaire :
 * la tablette envoie le ticket à l'imprimante (TM-m30, TM-T20III, TM-T88… ou compatible ePOS)
 * qui pilote aussi l'ouverture du tiroir-caisse branché sur son port RJ11/RJ12.
 *
 * Réglages propres à chaque appareil (localStorage) : une tablette peut être reliée
 * à l'imprimante du comptoir et un iPhone de service rester en impression navigateur.
 */
import { formatDateHeure, formatEuro, formatJour, formatTaux, LIBELLES_MODE_CONSO, LIBELLES_PAIEMENT, type ModePaiement } from '@gustosys/shared';
import type { Etablissement, TicketApi } from './types';

export interface ReglagesImprimante {
  mode: 'navigateur' | 'epos';
  /** Adresse IP ou nom de l'imprimante sur le réseau local, ex. 192.168.1.50 */
  adresse: string;
  /** HTTPS obligatoire quand GustoSys est servi en HTTPS (sinon le navigateur bloque l'appel). */
  https: boolean;
  /** Identifiant ePOS de l'imprimante (« local_printer » par défaut chez Epson). */
  deviceId: string;
  /** Caractères par ligne : 48 (80 mm, police A) ou 42 (80 mm, police B / 58 mm larges). */
  colonnes: number;
  /** Ouvre le tiroir automatiquement après un encaissement en espèces. */
  tiroirAuto: boolean;
}

const CLE = 'gusto:imprimante';
export const REGLAGES_DEFAUT: ReglagesImprimante = { mode: 'navigateur', adresse: '', https: true, deviceId: 'local_printer', colonnes: 48, tiroirAuto: true };

export function lireReglages(): ReglagesImprimante {
  try {
    return { ...REGLAGES_DEFAUT, ...JSON.parse(localStorage.getItem(CLE) ?? '{}') };
  } catch {
    return REGLAGES_DEFAUT;
  }
}

export function ecrireReglages(r: ReglagesImprimante) {
  localStorage.setItem(CLE, JSON.stringify(r));
}

export const eposActif = (r = lireReglages()) => r.mode === 'epos' && r.adresse.trim() !== '';

// ───────────── Construction du document ePOS-Print ─────────────

const echapper = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Normalise pour l'imprimante : espaces insécables, signe moins typographique, symbole euro (page de code PC858). */
const pourImprimante = (t: string) => t.replace(/[  ]/g, ' ').replace(/−/g, '-').replace(/[«»]/g, '"').replace(/[‘’]/g, "'").replace(/…/g, '...').replace(/—|–/g, '-');

type Alignement = 'left' | 'center' | 'right';

export class DocumentEpos {
  private parties: string[] = ['<text lang="en" smooth="true"/>'];
  constructor(public readonly colonnes = 48) {}

  private style(gras = false, double = false, align: Alignement = 'left') {
    this.parties.push(`<text align="${align}"/><text em="${gras}"/><text dw="${double}" dh="${double}"/>`);
  }

  texte(t: string, o: { gras?: boolean; double?: boolean; align?: Alignement } = {}) {
    this.style(o.gras, o.double, o.align);
    this.parties.push(`<text>${echapper(pourImprimante(t))}&#10;</text>`);
    return this;
  }

  /** Ligne « libellé ............ montant » ajustée à la largeur. */
  ligne(gauche: string, droite: string, o: { gras?: boolean; double?: boolean } = {}) {
    const largeur = o.double ? Math.floor(this.colonnes / 2) : this.colonnes;
    const g = pourImprimante(gauche);
    const d = pourImprimante(droite);
    const place = largeur - d.length - 1;
    const tronque = g.length > place ? g.slice(0, Math.max(0, place)) : g;
    return this.texte(tronque + ' '.repeat(Math.max(1, largeur - tronque.length - d.length)) + d, o);
  }

  separateur() {
    return this.texte('-'.repeat(this.colonnes));
  }

  avance(n = 1) {
    this.parties.push(`<feed line="${n}"/>`);
    return this;
  }

  tiroir() {
    this.parties.push('<pulse drawer="drawer_1" time="pulse_100"/>');
    return this;
  }

  coupe() {
    this.parties.push('<feed line="3"/><cut type="feed"/>');
    return this;
  }

  xml() {
    return `<epos-print xmlns="http://www.epson-pos.com/schemas/2011/03/epos-print">${this.parties.join('')}</epos-print>`;
  }
}

export class ErreurImprimante extends Error {}

/** Envoie un document à l'imprimante (enveloppe SOAP de l'API ePOS-Print). */
export async function envoyer(doc: DocumentEpos, r = lireReglages()) {
  if (!eposActif(r)) throw new ErreurImprimante('Aucune imprimante réseau configurée sur cet appareil');
  const url = `${r.https ? 'https' : 'http'}://${r.adresse.trim()}/cgi-bin/epos/service.cgi?devid=${encodeURIComponent(r.deviceId)}&timeout=10000`;
  const corps = `<?xml version="1.0" encoding="utf-8"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body>${doc.xml()}</s:Body></s:Envelope>`;
  let reponse: Response;
  try {
    reponse = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/xml; charset=utf-8', SOAPAction: '""' }, body: corps, signal: AbortSignal.timeout(12_000) });
  } catch {
    throw new ErreurImprimante(`Imprimante injoignable (${r.adresse}). Vérifiez le Wi-Fi${r.https ? ' et que le certificat de l’imprimante a été accepté une fois dans le navigateur' : ''}.`);
  }
  const xml = await reponse.text();
  if (!reponse.ok || !/success="true"/.test(xml)) {
    const code = xml.match(/code="([^"]*)"/)?.[1] || `HTTP ${reponse.status}`;
    const messages: Record<string, string> = {
      EPTR_COVER_OPEN: 'capot ouvert',
      EPTR_REC_EMPTY: 'plus de papier',
      EPTR_CUTTER: 'erreur du massicot',
      EX_TIMEOUT: 'délai dépassé',
      DeviceNotFound: `périphérique « ${r.deviceId} » introuvable`,
    };
    throw new ErreurImprimante(`L’imprimante a refusé le ticket : ${messages[code] ?? code}`);
  }
}

// ───────────── Mises en page ─────────────

export function documentTicket(ticket: TicketApi, e: Etablissement, o: { duplicata?: boolean; tiroir?: boolean; colonnes?: number } = {}) {
  const d = new DocumentEpos(o.colonnes ?? lireReglages().colonnes);
  if (o.tiroir) d.tiroir();
  const annulation = ticket.type === 'ANNULATION';
  d.texte(e.raisonSociale, { gras: true, double: true, align: 'center' });
  d.texte(e.adresse, { align: 'center' }).texte(`${e.codePostal} ${e.ville}`, { align: 'center' });
  if (e.telephone) d.texte(`Tél. ${e.telephone}`, { align: 'center' });
  d.texte(`SIRET ${e.siret}`, { align: 'center' }).texte(`TVA intracom. ${e.tvaIntracom}`, { align: 'center' });
  d.separateur();
  if (o.duplicata) d.texte('*** DUPLICATA ***', { gras: true, align: 'center' });
  if (annulation) d.texte("*** TICKET D'ANNULATION ***", { gras: true, align: 'center' });
  d.ligne(`Ticket n° ${ticket.numeroJour || ticket.numeroProvisoire}`, formatDateHeure(ticket.creeLocalAt));
  d.ligne(LIBELLES_MODE_CONSO[ticket.modeConso], `Serveur : ${ticket.serveur.nom}`);
  if (ticket.sequence > 0) d.texte(`Séquence fiscale : ${ticket.sequence}`);
  if (ticket.creeHorsLigne) d.texte(`Vente hors ligne${ticket.numeroProvisoire ? ` (n° provisoire ${ticket.numeroProvisoire})` : ''}`);
  if (annulation && ticket.ticketAnnule) d.texte(`Annule le ticket n° ${ticket.ticketAnnule.numeroJour} du ${formatJour(ticket.ticketAnnule.dateJour)}`);
  if (annulation && ticket.motifAnnulation) d.texte(`Motif : ${ticket.motifAnnulation}`);
  d.separateur();
  for (const l of ticket.lignes) {
    const det = JSON.parse(l.detailsJson || '{}') as { options?: { nom: string }[]; composants?: { libelle: string; options?: { nom: string }[] }[]; supplements?: { nom: string; prixTtcCents: number }[] };
    d.ligne(`${l.quantite} x ${l.libelle}`, formatEuro(l.totalTtcCents + l.remiseCents));
    if (l.quantite !== 1) d.texte(`   PU ${formatEuro(l.prixUnitaireTtcCents)}`);
    if (det.options?.length) d.texte(`   ${det.options.map((x) => x.nom).join(', ')}`);
    for (const c of det.composants ?? []) d.texte(`   - ${c.libelle}${c.options?.length ? ` (${c.options.map((x) => x.nom).join(', ')})` : ''}`);
    for (const s of det.supplements ?? []) d.texte(`   + ${s.nom} ${formatEuro(s.prixTtcCents)}`);
    if (l.commentaire) d.texte(`   "${l.commentaire}"`);
    d.texte(`   TVA ${formatTaux(l.tauxBp)}${det.composants ? ' (mixte)' : ''}`);
  }
  d.separateur();
  if (ticket.remiseCents !== 0) {
    d.ligne('Sous-total', formatEuro(ticket.sousTotalTtcCents));
    d.ligne('Remise', `-${formatEuro(Math.abs(ticket.remiseCents))}`);
  }
  d.ligne('Total HT', formatEuro(ticket.totalHtCents));
  for (const v of ticket.ventilationTva) d.ligne(`TVA ${formatTaux(v.tauxBp)} sur ${formatEuro(v.baseHtCents)}`, formatEuro(v.tvaCents));
  d.ligne('Total TVA', formatEuro(ticket.totalTvaCents));
  d.ligne('TOTAL TTC', formatEuro(ticket.totalTtcCents), { gras: true, double: true });
  d.separateur();
  for (const p of ticket.paiements) d.ligne(LIBELLES_PAIEMENT[p.mode as ModePaiement] ?? p.mode, formatEuro(p.recuCents ?? p.montantCents));
  const rendu = ticket.paiements.reduce((s, p) => s + (p.renduCents ?? 0), 0);
  if (rendu > 0) d.ligne('Rendu monnaie', formatEuro(rendu), { gras: true });
  d.separateur();
  for (const l of e.piedTicket.split('\n')) d.texte(l, { align: 'center' });
  d.texte(ticket.hash ? `Empreinte : ${ticket.hash.slice(0, 32)}...` : 'Empreinte : en attente de synchronisation', { align: 'center' });
  return d.coupe();
}

/** Ticket Z / clôture mensuelle ou annuelle. */
export interface ClotureImprimable {
  type: string; periode: string; sequence: number; createdAt: string; nbTickets: number; hash: string;
  totalHtCents: number; totalTvaCents: number; totalTtcCents: number; grandTotalPerpetuelCents: number;
  especesTheoriquesCents: number | null; especesCompteesCents: number | null; ecartEspecesCents: number | null;
  details: {
    nbAnnulations: number; premiereSequence?: number | null; derniereSequence?: number | null; panierMoyenCents: number; totalRemisesCents: number; montantAnnulationsCents: number;
    fondCaisseCents?: number | null; parTva: { tauxBp: number; baseHtCents: number; tvaCents: number }[]; parPaiement: { mode: string; libelle: string; montantCents: number }[];
    parServeur: { serveurId: number; nom: string; nbTickets: number; totalTtcCents: number }[];
  };
}

export function documentCloture(c: ClotureImprimable, e: Etablissement, colonnes = lireReglages().colonnes) {
  const s = c.details;
  const d = new DocumentEpos(colonnes);
  const titre = c.type === 'JOUR' ? `TICKET Z - ${formatJour(c.periode)}` : c.type === 'MOIS' ? `CLÔTURE MENSUELLE - ${formatJour(c.periode)}` : `CLÔTURE ANNUELLE - ${c.periode}`;
  d.texte(e.raisonSociale, { gras: true, align: 'center' }).texte(`${e.adresse}, ${e.codePostal} ${e.ville}`, { align: 'center' }).texte(`SIRET ${e.siret} - TVA ${e.tvaIntracom}`, { align: 'center' });
  d.texte(titre, { gras: true, double: true, align: 'center' }).texte(`Clôture n° ${c.sequence} - ${formatDateHeure(c.createdAt)}`, { align: 'center' });
  d.separateur();
  d.ligne('Tickets', `${c.nbTickets} (dont ${s.nbAnnulations} annul.)`);
  if (s.premiereSequence) d.ligne('Séquences', `${s.premiereSequence} -> ${s.derniereSequence}`);
  d.ligne('Panier moyen', formatEuro(s.panierMoyenCents)).ligne('Remises', formatEuro(s.totalRemisesCents)).ligne('Annulations', formatEuro(s.montantAnnulationsCents));
  d.separateur();
  for (const t of s.parTva) d.ligne(`TVA ${formatTaux(t.tauxBp)} sur ${formatEuro(t.baseHtCents)}`, formatEuro(t.tvaCents));
  d.ligne('Total HT', formatEuro(c.totalHtCents)).ligne('Total TVA', formatEuro(c.totalTvaCents)).ligne('TOTAL TTC', formatEuro(c.totalTtcCents), { gras: true });
  d.separateur();
  for (const p of s.parPaiement) d.ligne(p.libelle, formatEuro(p.montantCents));
  d.separateur();
  for (const p of s.parServeur) d.ligne(`${p.nom} (${p.nbTickets})`, formatEuro(p.totalTtcCents));
  if (c.especesTheoriquesCents !== null) {
    d.separateur();
    d.ligne('Fond de caisse', formatEuro(s.fondCaisseCents ?? 0)).ligne('Espèces théoriques', formatEuro(c.especesTheoriquesCents)).ligne('Espèces comptées', formatEuro(c.especesCompteesCents ?? 0));
    d.ligne('Écart', formatEuro(c.ecartEspecesCents ?? 0, { signe: true }), { gras: true });
  }
  d.separateur();
  d.ligne('Grand total perpétuel', formatEuro(c.grandTotalPerpetuelCents));
  for (let i = 0; i < c.hash.length; i += d.colonnes) d.texte(c.hash.slice(i, i + d.colonnes));
  return d.coupe();
}

export function documentTest(r: ReglagesImprimante) {
  const d = new DocumentEpos(r.colonnes);
  d.texte('GustoSys', { gras: true, double: true, align: 'center' }).texte("Test d'impression", { align: 'center' }).separateur();
  d.ligne('Accents', 'é è à ç ô ù').ligne('Montant', formatEuro(1250)).ligne('Largeur', `${r.colonnes} colonnes`);
  d.texte('1234567890'.repeat(Math.ceil(r.colonnes / 10)).slice(0, r.colonnes));
  return d.coupe();
}

export function documentTiroir() {
  return new DocumentEpos().tiroir();
}
