import { describe, expect, it } from 'vitest';
import { DocumentEpos, documentTicket } from '../src/lib/imprimante';
import type { Etablissement, TicketApi } from '../src/lib/types';

const textes = (xml: string) => [...xml.matchAll(/<text>([^<]*)&#10;<\/text>/g)].map((m) => m[1].replace(/&amp;/g, '&').replace(/&quot;/g, '"'));

describe('Impression thermique ePOS', () => {
  it('aligne libellé et montant sur toute la largeur, sans espaces insécables', () => {
    const d = new DocumentEpos(48).ligne('Total HT', '1 234,50 €').ligne('Écart', '−12,00 €');
    const [l1, l2] = textes(d.xml());
    expect(l1).toHaveLength(48);
    expect(l1.endsWith('1 234,50 €')).toBe(true);
    expect(l2.endsWith('-12,00 €')).toBe(true);
    expect(d.xml()).not.toMatch(/ |−/);
  });

  it('en double largeur, la ligne tient dans la moitié des colonnes', () => {
    const [l] = textes(new DocumentEpos(48).ligne('TOTAL TTC', '11,00 €', { double: true }).xml());
    expect(l).toHaveLength(24);
  });

  it('tronque un libellé trop long sans écraser le montant', () => {
    const [l] = textes(new DocumentEpos(32).ligne('2 x Menu Pizza + boisson + dessert géant', '31,80 €').xml());
    expect(l).toHaveLength(32);
    expect(l.endsWith(' 31,80 €')).toBe(true);
  });

  it('échappe le XML et ouvre le tiroir avant le ticket', () => {
    const etab = { raisonSociale: 'A & B <Snack>', adresse: '1 rue', codePostal: '69002', ville: 'Lyon', siret: '1', tvaIntracom: 'FR', telephone: null, piedTicket: 'Merci' } as Etablissement;
    const ticket = {
      type: 'VENTE', numeroJour: 7, numeroProvisoire: null, creeLocalAt: '2026-12-12T12:00:00Z', modeConso: 'EMPORTER', serveur: { nom: 'Sarah' }, sequence: 42,
      creeHorsLigne: false, lignes: [{ id: 1, quantite: 1, libelle: 'Reine', totalTtcCents: 1100, remiseCents: 0, prixUnitaireTtcCents: 1100, tauxBp: 1000, detailsJson: '{}', commentaire: null }],
      remiseCents: 0, sousTotalTtcCents: 1100, totalHtCents: 1000, totalTvaCents: 100, totalTtcCents: 1100,
      ventilationTva: [{ tauxBp: 1000, baseHtCents: 1000, tvaCents: 100, ttcCents: 1100 }], paiements: [{ mode: 'ESPECES', montantCents: 1100, recuCents: 2000, renduCents: 900 }], hash: 'ab'.repeat(32),
    } as unknown as TicketApi;
    const xml = documentTicket(ticket, etab, { tiroir: true, colonnes: 48 }).xml();
    expect(xml).toContain('A &amp; B &lt;Snack&gt;');
    expect(xml.indexOf('<pulse')).toBeLessThan(xml.indexOf('<text>'));
    expect(xml).toContain('<cut type="feed"/>');
    const t = textes(xml);
    expect(t).toContain(`Rendu monnaie${' '.repeat(48 - 13 - 6)}9,00 €`);
    expect(t.some((x) => x.startsWith('Séquence fiscale : 42'))).toBe(true);
  });
});
