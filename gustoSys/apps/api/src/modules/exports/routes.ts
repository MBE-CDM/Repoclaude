import { Router, type Response } from 'express';
import PDFDocument from 'pdfkit';
import { formatDate, formatDateHeure, formatDecimal, formatEuro, formatJour, formatTaux, LIBELLES_CATEGORIE_CHARGE, LIBELLES_MODE_CONSO, LIBELLES_PAIEMENT, type CategorieCharge, type ModeConso, type ModePaiement } from '@gustosys/shared';
import { prisma } from '../../db';
import { h } from '../../lib/erreurs';
import { auditer } from '../../lib/audit';
import { versCsv } from '../../lib/csv';
import { exiger, session } from '../../middleware/auth';
import { chargesPeriode } from '../charges/service';
import { margeGlobale, margesProduits } from '../marges/service';
import { periode } from '../marges/routes';

export const exportsRoutes = Router();
exportsRoutes.use(exiger('statistiques'));

function envoyerCsv(res: Response, nom: string, contenu: string) {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${nom}"`);
  res.send(contenu);
}

exportsRoutes.get('/ventes.csv', h(async (req, res) => {
  const { du, au } = periode(req.query);
  const tickets = await prisma.ticket.findMany({
    where: { dateJour: { gte: du, lte: au } },
    include: { paiements: true, serveur: { select: { nom: true } }, ventilationTva: true },
    orderBy: { sequence: 'asc' },
  });
  const csv = versCsv(
    ['Date', 'Heure', 'N° ticket', 'Séquence', 'Type', 'Mode', 'Serveur', 'Total HT', 'TVA 5,5 %', 'TVA 10 %', 'TVA 20 %', 'Total TVA', 'Remise', 'Total TTC', 'Espèces', 'CB', 'Titre-restaurant', 'Motif annulation'],
    tickets.map((t) => {
      const tva = (bp: number) => formatDecimal(t.ventilationTva.find((v) => v.tauxBp === bp)?.tvaCents ?? 0);
      const pay = (m: string) => formatDecimal(t.paiements.filter((p) => p.mode === m).reduce((s, p) => s + p.montantCents, 0));
      return [
        formatJour(t.dateJour), formatDateHeure(t.creeLocalAt).slice(11), t.numeroJour, t.sequence, t.type === 'VENTE' ? 'Vente' : 'Annulation',
        LIBELLES_MODE_CONSO[t.modeConso as ModeConso], t.serveur.nom, formatDecimal(t.totalHtCents), tva(550), tva(1000), tva(2000),
        formatDecimal(t.totalTvaCents), formatDecimal(t.remiseCents), formatDecimal(t.totalTtcCents), pay('ESPECES'), pay('CB'), pay('TITRE_RESTAURANT'), t.motifAnnulation,
      ];
    }),
  );
  await auditer('EXPORT', session(req).uid, 'ventes.csv', { du, au });
  envoyerCsv(res, `ventes_${du}_${au}.csv`, csv);
}));

exportsRoutes.get('/tva.csv', h(async (req, res) => {
  const { du, au } = periode(req.query);
  const lignes = await prisma.ticketTva.findMany({ where: { ticket: { dateJour: { gte: du, lte: au } } }, include: { ticket: { select: { dateJour: true } } } });
  const parJour = new Map<string, Map<number, { ht: number; tva: number; ttc: number }>>();
  for (const l of lignes) {
    const j = parJour.get(l.ticket.dateJour) ?? new Map();
    const v = j.get(l.tauxBp) ?? { ht: 0, tva: 0, ttc: 0 };
    v.ht += l.baseHtCents;
    v.tva += l.tvaCents;
    v.ttc += l.ttcCents;
    j.set(l.tauxBp, v);
    parJour.set(l.ticket.dateJour, j);
  }
  const rows: (string | number)[][] = [];
  const totaux = new Map<number, { ht: number; tva: number; ttc: number }>();
  for (const [jour, taux] of [...parJour.entries()].sort()) {
    for (const [bp, v] of [...taux.entries()].sort((a, b) => a[0] - b[0])) {
      rows.push([formatJour(jour), formatTaux(bp), formatDecimal(v.ht), formatDecimal(v.tva), formatDecimal(v.ttc)]);
      const t = totaux.get(bp) ?? { ht: 0, tva: 0, ttc: 0 };
      t.ht += v.ht; t.tva += v.tva; t.ttc += v.ttc;
      totaux.set(bp, t);
    }
  }
  for (const [bp, v] of [...totaux.entries()].sort((a, b) => a[0] - b[0])) rows.push(['TOTAL', formatTaux(bp), formatDecimal(v.ht), formatDecimal(v.tva), formatDecimal(v.ttc)]);
  await auditer('EXPORT', session(req).uid, 'tva.csv', { du, au });
  envoyerCsv(res, `tva-collectee_${du}_${au}.csv`, versCsv(['Date', 'Taux', 'Base HT', 'TVA collectée', 'TTC'], rows));
}));

exportsRoutes.get('/charges.csv', h(async (req, res) => {
  const { du, au } = periode(req.query);
  const c = await chargesPeriode(du, au);
  const cats = [...new Set(c.parMois.flatMap((m) => Object.keys(m.parCategorie)))];
  const rows = c.parMois.map((m) => [m.mois, ...cats.map((k) => formatDecimal(m.parCategorie[k] ?? 0)), formatDecimal(m.montantHtCents)]);
  rows.push(['TOTAL', ...cats.map((k) => formatDecimal(c.parCategorie.find((x) => x.categorie === k)?.montantHtCents ?? 0)), formatDecimal(c.totalHtCents)]);
  await auditer('EXPORT', session(req).uid, 'charges.csv', { du, au });
  envoyerCsv(res, `charges_${du}_${au}.csv`, versCsv(['Mois', ...cats.map((k) => LIBELLES_CATEGORIE_CHARGE[k as CategorieCharge] ?? k), 'Total HT'], rows));
}));

exportsRoutes.get('/marges.csv', h(async (req, res) => {
  const { du, au } = periode(req.query);
  const m = await margesProduits(du, au);
  const rows = m.produits.map((p) => [
    p.nom, p.categorie, formatDecimal(p.prixTtcCents), formatDecimal(p.prixHtCents), formatDecimal(p.coutMatiereCents), formatDecimal(p.margeBruteCents),
    formatTaux(p.tauxMargeBp), formatTaux(p.foodCostBp), p.coefficientCentiemes ? (p.coefficientCentiemes / 100).toFixed(2).replace('.', ',') : '',
    p.prixConseilleTtcCents ? formatDecimal(p.prixConseilleTtcCents) : '', p.quantite, formatDecimal(p.caHtCents), formatDecimal(p.margeRealiseeCents), p.libelleQuadrant,
  ]);
  await auditer('EXPORT', session(req).uid, 'marges.csv', { du, au });
  envoyerCsv(res, `marges_${du}_${au}.csv`, versCsv(
    ['Produit', 'Catégorie', 'Prix TTC', 'Prix HT', 'Coût matière', 'Marge brute', 'Taux de marge', 'Food cost', 'Coefficient', 'Prix conseillé TTC', 'Quantité vendue', 'CA HT', 'Marge réalisée', 'Classement'],
    rows,
  ));
}));

/** Rapport PDF de synthèse pour l'expert-comptable. */
exportsRoutes.get('/rapport.pdf', h(async (req, res) => {
  const { du, au } = periode(req.query);
  const [etab, g, m, tva, pay] = await Promise.all([
    prisma.etablissement.findUniqueOrThrow({ where: { id: 1 } }),
    margeGlobale(du, au),
    margesProduits(du, au),
    prisma.ticketTva.groupBy({ by: ['tauxBp'], where: { ticket: { dateJour: { gte: du, lte: au } } }, _sum: { baseHtCents: true, tvaCents: true, ttcCents: true } }),
    prisma.paiement.groupBy({ by: ['mode'], where: { ticket: { dateJour: { gte: du, lte: au } } }, _sum: { montantCents: true } }),
  ]);
  await auditer('EXPORT', session(req).uid, 'rapport.pdf', { du, au });

  const e = (c: number) => formatEuro(c).replace('−', '-');
  const doc = new PDFDocument({ size: 'A4', margin: 48, info: { Title: `Rapport ${du} – ${au}`, Author: etab.raisonSociale } });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="rapport_${du}_${au}.pdf"`);
  doc.pipe(res);

  doc.font('Helvetica-Bold').fontSize(18).text(etab.raisonSociale);
  doc.font('Helvetica').fontSize(9).fillColor('#555')
    .text(`${etab.adresse}, ${etab.codePostal} ${etab.ville} · SIRET ${etab.siret} · TVA ${etab.tvaIntracom}`);
  doc.moveDown(0.5).fillColor('#000').fontSize(13).font('Helvetica-Bold').text(`Rapport d'activité du ${formatJour(du)} au ${formatJour(au)}`);
  doc.font('Helvetica').fontSize(8).fillColor('#777').text(`Édité le ${formatDateHeure(new Date())}`).fillColor('#000');

  const titre = (t: string) => doc.moveDown(1).font('Helvetica-Bold').fontSize(12).text(t).moveDown(0.3).font('Helvetica').fontSize(10);
  const tableau = (entetes: string[], lignes: string[][], largeurs: number[]) => {
    const x0 = doc.page.margins.left;
    const ligne = (cells: string[], gras = false) => {
      if (doc.y > doc.page.height - 80) doc.addPage();
      const y = doc.y;
      let x = x0;
      doc.font(gras ? 'Helvetica-Bold' : 'Helvetica').fontSize(9);
      cells.forEach((c, i) => {
        doc.text(c, x, y, { width: largeurs[i] - 6, align: i === 0 ? 'left' : 'right' });
        x += largeurs[i];
      });
      doc.x = x0;
      doc.y = y + 15;
    };
    ligne(entetes, true);
    doc.moveTo(x0, doc.y - 3).lineTo(x0 + largeurs.reduce((a, b) => a + b, 0), doc.y - 3).strokeColor('#bbb').stroke();
    lignes.forEach((l, i) => ligne(l, i === lignes.length - 1 && l[0] === 'Total'));
  };

  titre('Synthèse');
  tableau(['Indicateur', 'Montant'], [
    ['Chiffre d’affaires TTC', e(g.caTtcCents)],
    ['Chiffre d’affaires HT', e(g.caHtCents)],
    ['Coût matière consommé', e(g.coutMatiereCents)],
    ['Marge brute', `${e(g.margeBruteCents)} (${formatTaux(g.tauxMargeBp)})`],
    ['Charges (hors achats matière)', e(g.charges.totalHorsMatiereHtCents)],
    ['Résultat net estimé', e(g.resultatNetCents)],
    ['Nombre de tickets', String(g.nbTickets)],
  ], [300, 200]);

  titre('TVA collectée par taux');
  const tvaRows = tva.sort((a, b) => a.tauxBp - b.tauxBp).map((t) => [formatTaux(t.tauxBp), e(t._sum.baseHtCents ?? 0), e(t._sum.tvaCents ?? 0), e(t._sum.ttcCents ?? 0)]);
  tvaRows.push(['Total', e(tva.reduce((s, t) => s + (t._sum.baseHtCents ?? 0), 0)), e(tva.reduce((s, t) => s + (t._sum.tvaCents ?? 0), 0)), e(tva.reduce((s, t) => s + (t._sum.ttcCents ?? 0), 0))]);
  tableau(['Taux', 'Base HT', 'TVA', 'TTC'], tvaRows, [125, 125, 125, 125]);

  titre('Encaissements par mode de paiement');
  tableau(['Mode', 'Montant'], pay.map((p) => [LIBELLES_PAIEMENT[p.mode as ModePaiement] ?? p.mode, e(p._sum.montantCents ?? 0)]), [300, 200]);

  titre('Charges par catégorie (HT)');
  const chRows = g.charges.parCategorie.map((c) => [LIBELLES_CATEGORIE_CHARGE[c.categorie], e(c.montantHtCents)]);
  chRows.push(['Total', e(g.charges.totalHtCents)]);
  tableau(['Catégorie', 'Montant HT'], chRows, [300, 200]);

  titre('Marges par produit');
  tableau(
    ['Produit', 'Qté', 'CA HT', 'Coût mat.', 'Marge', 'Food cost'],
    m.produits.filter((p) => p.quantite > 0).sort((a, b) => b.caHtCents - a.caHtCents).map((p) => [p.nom, String(p.quantite), e(p.caHtCents), e(p.coutMatiereVenduCents), e(p.margeRealiseeCents), formatTaux(p.foodCostBp)]),
    [170, 45, 80, 75, 75, 55],
  );

  doc.moveDown(2).fontSize(7).fillColor('#888').text(`Document généré par GustoSys le ${formatDate(new Date())}. Données issues des tickets chaînés (SHA-256) et des clôtures journalières.`, doc.page.margins.left);
  doc.end();
}));
