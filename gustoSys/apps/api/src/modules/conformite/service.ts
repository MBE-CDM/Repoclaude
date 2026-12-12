import { ajouterJours, debutJourParis, formatDecimal, formatDateHeure, formatTaux } from '@gustosys/shared';
import { canonique, sha256, signerHmac, verifierChaine } from '@gustosys/shared/hash';
import { config } from '../../config';
import { prisma } from '../../db';
import { versCsv } from '../../lib/csv';
import { HttpError } from '../../lib/erreurs';
import { ecrireFichier, lireFichier } from '../../lib/upload';
import { contenuAudit } from '../../lib/audit';
import { contenuTicket } from '../caisse/service';
import { contenuCloture } from '../cloture/service';

/** Recalcule les trois chaînes (tickets, clôtures, journal d'audit) et signale la première rupture. */
export async function verifierIntegrite() {
  const tickets = await prisma.ticket.findMany({ orderBy: { sequence: 'asc' }, include: { lignes: { orderBy: { id: 'asc' } }, paiements: { orderBy: { id: 'asc' } }, ventilationTva: true } });
  const t = verifierChaine(tickets.map((x) => ({ sequence: x.sequence, hashPrecedent: x.hashPrecedent, hash: x.hash, contenu: contenuTicket(x) })));
  const clotures = await prisma.cloture.findMany({ orderBy: { sequence: 'asc' } });
  const c = verifierChaine(clotures.map((x) => ({ sequence: x.sequence, hashPrecedent: x.hashPrecedent, hash: x.hash, contenu: contenuCloture(x) })));
  const audits = await prisma.journalAudit.findMany({ orderBy: { sequence: 'asc' } });
  const a = verifierChaine(audits.map((x) => ({ sequence: x.sequence, hashPrecedent: x.hashPrecedent, hash: x.hash, contenu: contenuAudit(x) })));
  return {
    valide: t.valide && c.valide && a.valide,
    verifieLe: new Date().toISOString(),
    tickets: { ...t, nombre: tickets.length, dernierHash: tickets.at(-1)?.hash ?? null },
    clotures: { ...c, nombre: clotures.length, dernierHash: clotures.at(-1)?.hash ?? null },
    audit: { ...a, nombre: audits.length, dernierHash: audits.at(-1)?.hash ?? null },
  };
}

/**
 * Archive fiscale signée d'une période : un JSON complet + un CSV des lignes,
 * et un manifeste contenant leurs empreintes SHA-256 signées (HMAC-SHA256).
 */
export async function creerArchive(du: string, au: string, utilisateurId: number) {
  const tickets = await prisma.ticket.findMany({
    where: { dateJour: { gte: du, lte: au } },
    orderBy: { sequence: 'asc' },
    include: { lignes: { orderBy: { id: 'asc' } }, paiements: { orderBy: { id: 'asc' } }, ventilationTva: true, serveur: { select: { nom: true } } },
  });
  const clotures = await prisma.cloture.findMany({ where: { OR: [{ type: 'JOUR', periode: { gte: du, lte: au } }, { type: { in: ['MOIS', 'ANNEE'] }, periode: { gte: du.slice(0, 4), lte: au } }] }, orderBy: { sequence: 'asc' } });
  const audits = await prisma.journalAudit.findMany({ where: { createdAt: { gte: debutJourParis(du), lt: debutJourParis(ajouterJours(au, 1)) } }, orderBy: { sequence: 'asc' } });
  const etablissement = await prisma.etablissement.findUnique({ where: { id: 1 } });

  const json = JSON.stringify({ format: 'gustosys-archive-1', genereLe: new Date().toISOString(), periode: { du, au }, etablissement, tickets, clotures, journalAudit: audits }, null, 1);
  const csv = versCsv(
    ['Séquence', 'Date', 'N° jour', 'Type', 'Mode', 'Serveur', 'Produit', 'Quantité', 'PU TTC', 'Taux TVA', 'Total HT', 'TVA', 'Total TTC', 'Hash ticket'],
    tickets.flatMap((t) => t.lignes.map((l) => [
      t.sequence, formatDateHeure(t.creeLocalAt, true), t.numeroJour, t.type, t.modeConso, t.serveur.nom, l.libelle, l.quantite,
      formatDecimal(l.prixUnitaireTtcCents), formatTaux(l.tauxBp), formatDecimal(l.totalHtCents), formatDecimal(l.totalTvaCents), formatDecimal(l.totalTtcCents), t.hash,
    ])),
  );
  const base = `archive_${du}_${au}_${Date.now()}`;
  const fichierJson = `${base}.json`;
  const fichierCsv = `${base}.csv`;
  await ecrireFichier(fichierJson, 'ARCHIVE', 'application/json; charset=utf-8', json);
  await ecrireFichier(fichierCsv, 'ARCHIVE', 'text/csv; charset=utf-8', csv);
  const manifeste = {
    periode: { du, au },
    fichiers: [{ nom: fichierJson, sha256: sha256(json) }, { nom: fichierCsv, sha256: sha256(csv) }],
    nbTickets: tickets.length,
    premiereSequence: tickets[0]?.sequence ?? null,
    derniereSequence: tickets.at(-1)?.sequence ?? null,
    dernierHashTicket: tickets.at(-1)?.hash ?? null,
    genereLe: new Date().toISOString(),
    algorithme: 'HMAC-SHA256',
  };
  const empreinte = sha256(canonique(manifeste));
  const signature = signerHmac(config.archiveSecret, empreinte);
  const fichierSig = `${base}.signature.json`;
  await ecrireFichier(fichierSig, 'ARCHIVE', 'application/json; charset=utf-8', JSON.stringify({ ...manifeste, empreinte, signature }, null, 2));
  const archive = await prisma.archiveExport.create({ data: { periodeDebut: du, periodeFin: au, fichier: base, sha256: empreinte, signature, utilisateurId } });
  return { archive, fichiers: [fichierJson, fichierCsv, fichierSig] };
}

/** Vérifie qu'une archive n'a pas été modifiée depuis sa création. */
export async function verifierArchive(base: string) {
  const lire = async (nom: string) => {
    const f = await lireFichier(nom, 'ARCHIVE');
    if (!f) throw new HttpError(404, `Fichier d’archive introuvable : ${nom}`);
    return Buffer.from(f.contenu).toString('utf8');
  };
  const sig = JSON.parse(await lire(`${base}.signature.json`));
  const { empreinte, signature, ...manifeste } = sig;
  let fichiersOk = true;
  for (const f of manifeste.fichiers as { nom: string; sha256: string }[]) if (sha256(await lire(f.nom)) !== f.sha256) fichiersOk = false;
  const empreinteOk = sha256(canonique(manifeste)) === empreinte;
  const signatureOk = signerHmac(config.archiveSecret, empreinte) === signature;
  return { valide: fichiersOk && empreinteOk && signatureOk, fichiersOk, empreinteOk, signatureOk };
}
