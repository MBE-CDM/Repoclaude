/**
 * Données de démonstration GustoSys.
 * - Établissement, 4 comptes, catalogue complet avec fiches recettes
 * - Stocks : 2 ingrédients sous le seuil, 1 en rupture, 2 DLC proches
 * - Charges fixes et variables
 * - 30 jours d'historique de ventes chaînées (+ la journée en cours), avec tickets Z
 */
import { ajouterJours, calculerTicket, debutJourParis, heureParis, jourParis, jourSemaineParis, type ModeConso, type PaiementSaisi } from '@gustosys/shared';
import { prisma, prismaBrut } from '../db';
import { hacherPin } from '../modules/auth/service';
import { catalogueComplet } from '../modules/admin/catalogue';
import { chiffrerVente, preparerLignes, donneesAnnulation, inscrireTicket, type Catalogue, type LigneEntree, type TicketEntree } from '../modules/caisse/service';
import { clotureJournaliere } from '../modules/cloture/service';
import { creerBons } from '../modules/preparation/service';
import { auditer } from '../lib/audit';

// Générateur pseudo-aléatoire déterministe (mêmes données à chaque seed).
let graine = 20261212;
function alea() {
  graine |= 0;
  graine = (graine + 0x6d2b79f5) | 0;
  let t = Math.imul(graine ^ (graine >>> 15), 1 | graine);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const entre = (a: number, b: number) => a + Math.floor(alea() * (b - a + 1));
function tirer<T>(liste: T[], poids?: number[]): T {
  const p = poids ?? liste.map(() => 1);
  let r = alea() * p.reduce((a, b) => a + b, 0);
  for (let i = 0; i < liste.length; i++) if ((r -= p[i]) < 0) return liste[i];
  return liste[liste.length - 1];
}

async function vider() {
  const tables = [
    'TicketTva', 'Paiement', 'LigneTicket', 'Ticket', 'Cloture', 'SessionCaisse', 'TicketAttente', 'JournalAudit', 'ArchiveExport',
    'MouvementStock', 'HistoriquePrix', 'FormuleEtapeProduit', 'FormuleEtape', 'ProduitGroupeOption', 'ProduitSupplement', 'RecetteLigne',
    'OptionChoix', 'GroupeOption', 'Supplement', 'Produit', 'Categorie', 'Ingredient', 'Fournisseur', 'Charge', 'Utilisateur', 'Etablissement',
  ];
  await prismaBrut.$executeRawUnsafe(`TRUNCATE ${[...tables, 'Fichier', 'TentativeConnexion'].map((t) => `"${t}"`).join(', ')} RESTART IDENTITY CASCADE`);
}

function cleTva(siren: string) {
  return ((12 + 3 * (Number(siren) % 97)) % 97).toString().padStart(2, '0');
}

/** Génère le jeu de démonstration complet (efface la base !). Renvoie un résumé. */
/** SIRET de l'établissement fictif : permet de reconnaître une base de démonstration. */
export const SIRET_DEMO = '90123456700018';

export async function seederDemo(journal: (m: string) => void = (m) => process.stdout.write(m), { jours = 30 }: { jours?: number } = {}) {
  const debut = Date.now();
  journal('→ Réinitialisation de la base\n');
  await vider();
  const aujourdhui = jourParis();

  // ───────────── Établissement & comptes ─────────────
  const siren = '901234567';
  await prisma.etablissement.create({
    data: {
      id: 1, raisonSociale: 'SAS Le Gusto Snack', adresse: '12 rue de la République', codePostal: '69002', ville: 'Lyon',
      siret: `${siren}00018`, tvaIntracom: `FR${cleTva(siren)}${siren}`, telephone: '04 78 00 00 00',
      piedTicket: 'Merci de votre visite et à bientôt !\nTicket à conserver.',
      plafondTitreRestoCents: 2500, foodCostCibleBp: 3000, foodCostAlerteBp: 3500, coefCibleCentiemes: 330, commissionLivraisonBp: 3000,
    },
  });
  const comptes = [
    { nom: 'Admin', pin: '1234', role: 'ADMIN' },
    { nom: 'Karim', pin: '2222', role: 'MANAGER' },
    { nom: 'Sarah', pin: '0000', role: 'SERVEUR' },
    { nom: 'Lucas', pin: '1111', role: 'SERVEUR' },
    { nom: 'Marco', pin: '3333', role: 'PREPARATEUR' }, // pizzaiolo
    { nom: 'Inès', pin: '4444', role: 'PREPARATEUR' }, // sandwichs & tacos
  ];
  const u: Record<string, number> = {};
  for (const c of comptes) u[c.nom] = (await prisma.utilisateur.create({ data: { nom: c.nom, role: c.role, pinHmac: hacherPin(c.pin) } })).id;

  // ───────────── Fournisseurs ─────────────
  const f: Record<string, number> = {};
  for (const [cle, nom, tel] of [
    ['pizza', 'Pizza Pro Distribution', '04 72 11 22 33'],
    ['grossiste', 'Grossiste Rhône Alimentaire', '04 78 44 55 66'],
    ['viande', 'Boucherie Centrale', '04 78 77 88 99'],
    ['boissons', 'Boissons Express', '04 72 12 34 56'],
    ['emballage', 'Emballages & Co', '04 72 98 76 54'],
  ]) f[cle] = (await prisma.fournisseur.create({ data: { nom, telephone: tel, contact: 'Service commercial' } })).id;

  // ───────────── Ingrédients ─────────────
  // [nom, unité, prix HT €, stock, seuil, fournisseur, dlc (jours)]
  const ingDefs: [string, 'KG' | 'L' | 'PIECE', number, number, number, string, number?][] = [
    ['Pâte à pizza', 'PIECE', 0.45, 80, 20, 'pizza'],
    ['Sauce tomate', 'KG', 2.2, 10, 3, 'pizza'],
    ['Mozzarella', 'KG', 7.5, 15, 4, 'pizza', 1],
    ['Jambon', 'KG', 9.0, 1.5, 2, 'grossiste'], // sous le seuil
    ['Champignons', 'KG', 4.0, 0.8, 1, 'grossiste'], // sous le seuil
    ['Chèvre', 'KG', 12.0, 0, 1, 'grossiste'], // rupture
    ['Merguez', 'KG', 10.0, 4, 1, 'viande'],
    ['Baguette', 'PIECE', 0.35, 60, 20, 'grossiste'],
    ['Pain panini', 'PIECE', 0.4, 40, 10, 'grossiste'],
    ['Tortilla tacos', 'PIECE', 0.22, 100, 30, 'grossiste'],
    ['Viande kebab', 'KG', 9.5, 10, 3, 'viande'],
    ['Poulet mariné', 'KG', 8.0, 12, 4, 'viande'],
    ['Viande hachée', 'KG', 9.0, 8, 3, 'viande'],
    ['Frites surgelées', 'KG', 1.8, 25, 8, 'grossiste'],
    ['Sauce fromagère', 'KG', 4.0, 8, 2, 'grossiste'],
    ['Canette Coca', 'PIECE', 0.55, 96, 24, 'boissons'],
    ['Eau 50 cl', 'PIECE', 0.2, 48, 12, 'boissons'],
    ['Bière 25 cl', 'PIECE', 0.9, 48, 12, 'boissons'],
    ['Tiramisu', 'PIECE', 0.95, 20, 6, 'grossiste', 2],
    ['Boîte à pizza', 'PIECE', 0.3, 150, 50, 'emballage'],
    // Compléments nécessaires aux fiches recettes (non listés dans le cahier des charges)
    ['Cordon bleu', 'PIECE', 0.6, 40, 10, 'viande'],
    ['Nuggets', 'KG', 6.5, 5, 1.5, 'viande'],
    ['Canette Ice Tea', 'PIECE', 0.5, 48, 12, 'boissons'],
    ['Part de tarte au daim', 'PIECE', 1.1, 16, 5, 'grossiste'],
    ['Cookie', 'PIECE', 0.35, 40, 10, 'grossiste'],
    ['Œuf', 'PIECE', 0.22, 60, 15, 'grossiste'],
  ];
  const ing: Record<string, number> = {};
  for (const [nom, unite, prix, stock, seuil, fourn, dlc] of ingDefs) {
    const i = await prisma.ingredient.create({
      data: {
        nom, unite, prixAchatHtCents: Math.round(prix * 100), stockMilli: Math.round(stock * 1000), seuilMilli: Math.round(seuil * 1000),
        fournisseurId: f[fourn], dlc: dlc !== undefined ? ajouterJours(aujourdhui, dlc) : null,
      },
    });
    ing[nom] = i.id;
    if (stock > 0) {
      await prisma.mouvementStock.create({
        data: { ingredientId: i.id, type: 'ENTREE', quantiteMilli: i.stockMilli, stockAvantMilli: 0, stockApresMilli: i.stockMilli, motif: 'Stock initial', prixUnitaireHtCents: i.prixAchatHtCents, utilisateurId: u.Admin },
      });
    }
  }

  // ───────────── Catégories ─────────────
  const cat: Record<string, number> = {};
  for (const [i, [nom, couleur, poste]] of [
    ['Pizzas', '#DC2626', 'PIZZA'], ['Sandwichs', '#D97706', 'SANDWICH'], ['Tacos', '#EA580C', 'SANDWICH'],
    ['Boissons', '#2563EB', null], ['Desserts', '#DB2777', null], ['Formules', '#059669', null],
  ].entries()) cat[nom!] = (await prisma.categorie.create({ data: { nom: nom!, couleur: couleur!, ordre: i, poste } })).id;

  // ───────────── Suppléments & options ─────────────
  const supFromage = await prisma.supplement.create({ data: { nom: 'Fromage', prixTtcCents: 100, ingredientId: ing['Mozzarella'], quantiteMilli: 30 } });
  const supViande = await prisma.supplement.create({ data: { nom: 'Viande', prixTtcCents: 200, ingredientId: ing['Poulet mariné'], quantiteMilli: 80 } });
  const supOeuf = await prisma.supplement.create({ data: { nom: 'Œuf', prixTtcCents: 80, ingredientId: ing['Œuf'], quantiteMilli: 1000 } });
  const groupeViande = await prisma.groupeOption.create({
    data: {
      nom: 'Viande',
      choix: {
        create: [
          { nom: 'Poulet', ingredientId: ing['Poulet mariné'], quantiteMilli: 120 },
          { nom: 'Viande hachée', ingredientId: ing['Viande hachée'], quantiteMilli: 120 },
          { nom: 'Cordon bleu', ingredientId: ing['Cordon bleu'], quantiteMilli: 1000 },
          { nom: 'Merguez', ingredientId: ing['Merguez'], quantiteMilli: 100 },
          { nom: 'Nuggets', ingredientId: ing['Nuggets'], quantiteMilli: 110 },
        ],
      },
    },
  });

  // ───────────── Produits ─────────────
  type R = [string, number, boolean?];
  const p: Record<string, number> = {};
  async function produit(nom: string, categorie: string, prix: number, recette: R[], o: { tvaEmp?: number; tvaSur?: number; sup?: number[]; viandes?: number; ordre?: number } = {}) {
    const x = await prisma.produit.create({
      data: {
        nom, categorieId: cat[categorie], prixTtcCents: Math.round(prix * 100), tvaSurPlaceBp: o.tvaSur ?? 1000, tvaEmporterBp: o.tvaEmp ?? 1000, ordre: o.ordre ?? 0,
        recette: { create: recette.map(([n, q, emp]) => ({ ingredientId: ing[n], quantiteMilli: Math.round(q * 1000), emporterSeulement: emp ?? false })) },
        supplements: { create: (o.sup ?? []).map((supplementId) => ({ supplementId })) },
        groupesOptions: o.viandes ? { create: [{ groupeId: groupeViande.id, nbChoix: o.viandes }] } : undefined,
      },
    });
    p[nom] = x.id;
  }
  const supPizza = [supFromage.id, supViande.id, supOeuf.id];
  const boite: R = ['Boîte à pizza', 1, true];
  await produit('Margherita', 'Pizzas', 9.5, [['Pâte à pizza', 1], ['Sauce tomate', 0.08], ['Mozzarella', 0.12], boite], { sup: supPizza, ordre: 1 });
  await produit('Reine', 'Pizzas', 11.0, [['Pâte à pizza', 1], ['Sauce tomate', 0.08], ['Mozzarella', 0.12], ['Jambon', 0.06], ['Champignons', 0.04], boite], { sup: supPizza, ordre: 2 });
  await produit('4 Fromages', 'Pizzas', 12.5, [['Pâte à pizza', 1], ['Sauce tomate', 0.06], ['Mozzarella', 0.1], ['Chèvre', 0.04], ['Sauce fromagère', 0.05], boite], { sup: supPizza, ordre: 3 });
  await produit('Orientale', 'Pizzas', 12.0, [['Pâte à pizza', 1], ['Sauce tomate', 0.08], ['Mozzarella', 0.1], ['Merguez', 0.08], boite], { sup: supPizza, ordre: 4 });
  await produit('Calzone', 'Pizzas', 12.0, [['Pâte à pizza', 1], ['Sauce tomate', 0.08], ['Mozzarella', 0.12], ['Jambon', 0.06], boite], { sup: supPizza, ordre: 5 });
  await produit('Chèvre-miel', 'Pizzas', 12.5, [['Pâte à pizza', 1], ['Sauce tomate', 0.06], ['Mozzarella', 0.08], ['Chèvre', 0.08], boite], { sup: supPizza, ordre: 6 });

  const supSandwich = [supFromage.id, supViande.id, supOeuf.id];
  await produit('Jambon-beurre', 'Sandwichs', 4.5, [['Baguette', 1], ['Jambon', 0.06]], { sup: [supFromage.id], ordre: 1 });
  await produit('Poulet crudités', 'Sandwichs', 6.0, [['Baguette', 1], ['Poulet mariné', 0.1]], { sup: supSandwich, ordre: 2 });
  await produit('Américain steak-frites', 'Sandwichs', 7.5, [['Baguette', 1], ['Viande hachée', 0.12], ['Frites surgelées', 0.15]], { sup: supSandwich, ordre: 3 });
  await produit('Kebab', 'Sandwichs', 7.5, [['Baguette', 1], ['Viande kebab', 0.15], ['Frites surgelées', 0.1]], { sup: supSandwich, ordre: 4 });
  await produit('Panini 3 fromages', 'Sandwichs', 5.5, [['Pain panini', 1], ['Mozzarella', 0.05], ['Chèvre', 0.03], ['Sauce fromagère', 0.03]], { ordre: 5 });

  const supTacos = [supFromage.id, supViande.id, supOeuf.id];
  await produit('Tacos M (1 viande)', 'Tacos', 7.5, [['Tortilla tacos', 1], ['Frites surgelées', 0.1], ['Sauce fromagère', 0.06]], { sup: supTacos, viandes: 1, ordre: 1 });
  await produit('Tacos L (2 viandes)', 'Tacos', 9.5, [['Tortilla tacos', 1], ['Frites surgelées', 0.14], ['Sauce fromagère', 0.08]], { sup: supTacos, viandes: 2, ordre: 2 });
  await produit('Tacos XL (3 viandes)', 'Tacos', 12.0, [['Tortilla tacos', 2], ['Frites surgelées', 0.18], ['Sauce fromagère', 0.1]], { sup: supTacos, viandes: 3, ordre: 3 });

  // Boissons sans alcool : 10 % sur place, 5,5 % à emporter (conditionnement fermé). Bière : 20 %.
  await produit('Coca 33 cl', 'Boissons', 2.5, [['Canette Coca', 1]], { tvaEmp: 550, ordre: 1 });
  await produit('Eau 50 cl', 'Boissons', 1.5, [['Eau 50 cl', 1]], { tvaEmp: 550, ordre: 2 });
  await produit('Ice Tea 33 cl', 'Boissons', 2.5, [['Canette Ice Tea', 1]], { tvaEmp: 550, ordre: 3 });
  await produit('Bière 25 cl', 'Boissons', 3.5, [['Bière 25 cl', 1]], { tvaSur: 2000, tvaEmp: 2000, ordre: 4 });

  // Desserts emballés : 5,5 % à emporter.
  await produit('Tiramisu', 'Desserts', 4.0, [['Tiramisu', 1]], { tvaEmp: 550, ordre: 1 });
  await produit('Tarte au daim', 'Desserts', 4.5, [['Part de tarte au daim', 1]], { tvaEmp: 550, ordre: 2 });
  await produit('Cookie', 'Desserts', 2.0, [['Cookie', 1]], { tvaEmp: 550, ordre: 3 });

  // ───────────── Formules ─────────────
  const pizzas = ['Margherita', 'Reine', '4 Fromages', 'Orientale', 'Calzone', 'Chèvre-miel'].map((n) => p[n]);
  const canettes = [p['Coca 33 cl'], p['Ice Tea 33 cl']];
  const boissons = [p['Coca 33 cl'], p['Eau 50 cl'], p['Ice Tea 33 cl']];
  const desserts = [p['Tiramisu'], p['Tarte au daim'], p['Cookie']];
  const menuTacos = await prisma.produit.create({
    data: {
      nom: 'Menu Tacos M + boisson', categorieId: cat['Formules'], prixTtcCents: 950, estFormule: true, ordre: 1,
      etapesFormule: { create: [
        { libelle: 'Tacos M', ordre: 0, produits: { create: [{ produitId: p['Tacos M (1 viande)'] }] } },
        { libelle: 'Boisson 33 cl', ordre: 1, produits: { create: canettes.map((produitId) => ({ produitId })) } },
      ] },
    },
  });
  const menuPizza = await prisma.produit.create({
    data: {
      nom: 'Menu Pizza + boisson + dessert', categorieId: cat['Formules'], prixTtcCents: 1590, estFormule: true, ordre: 2,
      etapesFormule: { create: [
        { libelle: 'Pizza', ordre: 0, produits: { create: pizzas.map((produitId) => ({ produitId })) } },
        { libelle: 'Boisson', ordre: 1, produits: { create: boissons.map((produitId) => ({ produitId })) } },
        { libelle: 'Dessert', ordre: 2, produits: { create: desserts.map((produitId) => ({ produitId })) } },
      ] },
    },
  });

  // ───────────── Charges ─────────────
  const debutCharges = '2026-01-01';
  const charges: [string, string, string, number, number][] = [
    ['Loyer local commercial', 'LOYER', 'FIXE', 1800, 2000],
    ['Électricité / gaz', 'ENERGIE', 'FIXE', 450, 2000],
    ['Salaires bruts', 'SALAIRES', 'FIXE', 4200, 0],
    ['Charges sociales URSSAF', 'URSSAF', 'FIXE', 1900, 0],
    ['Assurance multirisque', 'ASSURANCE', 'FIXE', 120, 0],
    ['Expert-comptable', 'COMPTABLE', 'FIXE', 180, 2000],
    ['TPE + logiciel de caisse', 'TPE', 'FIXE', 60, 2000],
    ['Box internet', 'INTERNET', 'FIXE', 40, 2000],
    ['Emballages', 'EMBALLAGES', 'VARIABLE', 300, 2000],
  ];
  for (const [libelle, categorie, nature, montant, tva] of charges) {
    await prisma.charge.create({ data: { libelle, categorie, nature, montantHtCents: montant * 100, tauxTvaBp: tva, date: debutCharges, periodicite: 'MENSUELLE' } });
  }
  await prisma.charge.create({
    data: { libelle: 'Commission Uber Eats / Deliveroo', categorie: 'LIVRAISON', nature: 'VARIABLE', montantHtCents: 0, pourcentCaBp: 3000, baseCa: 'LIVRAISON', tauxTvaBp: 2000, date: debutCharges, periodicite: 'MENSUELLE' },
  });

  // ───────────── Historique des ventes ─────────────
  const catalogue: Catalogue = await catalogueComplet();
  // Pour l'historique, on considère tout le catalogue disponible (le chèvre n'est en rupture qu'aujourd'hui).
  const choixViande = (await prisma.optionChoix.findMany({ where: { groupeId: groupeViande.id } })).map((c) => c.id);
  const etapesPizza = await prisma.formuleEtape.findMany({ where: { formuleId: menuPizza.id }, orderBy: { ordre: 'asc' } });
  const etapesTacos = await prisma.formuleEtape.findMany({ where: { formuleId: menuTacos.id }, orderBy: { ordre: 'asc' } });
  const viandes = (n: number) => Array.from({ length: n }, () => ({ groupeId: groupeViande.id, choixId: tirer(choixViande, [5, 3, 2, 2, 2]) }));
  const COMMENTAIRES = ['Sans oignons', 'Bien cuite', 'Sauce à part', 'Sans tomate', 'Très chaud', 'Peu de sauce'];

  let nCle = 0;
  function lignePlat(): LigneEntree {
    const cle = `l${nCle++}`;
    const famille = tirer(['pizza', 'sandwich', 'tacos', 'menuPizza', 'menuTacos'], [30, 22, 22, 12, 14]);
    const commentaire = alea() < 0.08 ? tirer(COMMENTAIRES) : undefined;
    const supplements = alea() < 0.12 ? [tirer([supFromage.id, supViande.id, supOeuf.id], [6, 3, 2])] : [];
    if (famille === 'pizza') {
      return { cle, produitId: tirer(pizzas, [5, 6, 3, 4, 3, 3]), quantite: 1, supplementIds: supplements, commentaire };
    }
    if (famille === 'sandwich') {
      const nom = tirer(['Jambon-beurre', 'Poulet crudités', 'Américain steak-frites', 'Kebab', 'Panini 3 fromages'], [3, 3, 4, 6, 2]);
      return { cle, produitId: p[nom], quantite: 1, supplementIds: nom === 'Panini 3 fromages' ? [] : nom === 'Jambon-beurre' ? supplements.filter((s) => s === supFromage.id) : supplements, commentaire };
    }
    if (famille === 'tacos') {
      const [nom, n] = tirer<[string, number]>([['Tacos M (1 viande)', 1], ['Tacos L (2 viandes)', 2], ['Tacos XL (3 viandes)', 3]], [5, 4, 2]);
      return { cle, produitId: p[nom], quantite: 1, supplementIds: supplements, options: viandes(n), commentaire };
    }
    if (famille === 'menuPizza') {
      return {
        cle, produitId: menuPizza.id, quantite: 1, commentaire,
        composants: [
          { etapeId: etapesPizza[0].id, produitId: tirer(pizzas, [5, 6, 3, 4, 3, 3]) },
          { etapeId: etapesPizza[1].id, produitId: tirer(boissons, [6, 2, 3]) },
          { etapeId: etapesPizza[2].id, produitId: tirer(desserts, [4, 2, 3]) },
        ],
      };
    }
    return {
      cle, produitId: menuTacos.id, quantite: 1, commentaire,
      composants: [
        { etapeId: etapesTacos[0].id, produitId: p['Tacos M (1 viande)'], options: viandes(1) },
        { etapeId: etapesTacos[1].id, produitId: tirer(canettes, [3, 2]) },
      ],
    };
  }
  function ligneAccompagnement(): LigneEntree {
    const nom = tirer(['Coca 33 cl', 'Eau 50 cl', 'Ice Tea 33 cl', 'Bière 25 cl', 'Tiramisu', 'Tarte au daim', 'Cookie'], [8, 4, 4, 2, 2, 1, 3]);
    return { cle: `l${nCle++}`, produitId: p[nom], quantite: 1 };
  }
  function commande(): LigneEntree[] {
    const nbPlats = tirer([1, 2, 3], [70, 25, 5]);
    const lignes = Array.from({ length: nbPlats }, lignePlat);
    const nbAcc = tirer([0, 1, 2], [50, 38, 12]);
    for (let i = 0; i < nbAcc; i++) lignes.push(ligneAccompagnement());
    // Regroupe les lignes identiques sans options.
    const fusion: LigneEntree[] = [];
    for (const l of lignes) {
      const meme = fusion.find((x) => x.produitId === l.produitId && !x.options && !l.options && !x.composants && !l.composants && !x.commentaire && !l.commentaire && !(x.supplementIds?.length) && !(l.supplementIds?.length));
      if (meme) meme.quantite += 1;
      else fusion.push(l);
    }
    return fusion;
  }
  function paiements(total: number): PaiementSaisi[] {
    const mode = tirer(['CB', 'ESPECES', 'TR', 'TR+CB'], [56, 24, 12, 8]);
    if (mode === 'CB' || total === 0) return total ? [{ mode: 'CB', montantCents: total }] : [];
    if (mode === 'ESPECES') {
      const recu = alea() < 0.35 ? total : Math.ceil(total / tirer([500, 1000, 2000], [3, 4, 3])) * tirer([500, 1000, 2000], [3, 4, 3]);
      return [{ mode: 'ESPECES', montantCents: Math.max(total, recu) }];
    }
    if (mode === 'TR' && total <= 2500) return [{ mode: 'TITRE_RESTAURANT', montantCents: total }];
    const tr = Math.min(tirer([900, 1000, 1100, 1200, 2000], [2, 3, 2, 2, 1]), total - 1, 2500);
    return tr > 0 ? [{ mode: 'TITRE_RESTAURANT', montantCents: tr }, { mode: 'CB', montantCents: total - tr }] : [{ mode: 'CB', montantCents: total }];
  }

  const HEURES = [11, 12, 13, 14, 15, 18, 19, 20, 21, 22];
  const POIDS_HEURES = [3, 20, 22, 8, 2, 4, 14, 18, 14, 6];
  const BASE_JOUR = [95, 82, 85, 92, 100, 135, 148]; // dimanche → samedi
  const serveurs = [u.Sarah, u.Lucas, u.Karim];
  const etab = await prisma.etablissement.findUniqueOrThrow({ where: { id: 1 } });
  let chaine: { sequence: number; hash: string } | undefined;
  let totalTickets = 0;
  let totalCa = 0;

  for (let decalage = jours; decalage >= 0; decalage--) {
    const jour = ajouterJours(aujourdhui, -decalage);
    const minuit = debutJourParis(jour).getTime();
    const a = (h: number, m = 0) => new Date(minuit + (h * 60 + m) * 60_000);
    const estAujourdhui = decalage === 0;
    const heureMax = estAujourdhui ? heureParis(new Date()) : 24;
    if (estAujourdhui && heureMax < 11) break;
    const dow = jourSemaineParis(a(12));
    const nb = Math.max(80, Math.min(150, Math.round(BASE_JOUR[dow] * (0.92 + alea() * 0.16))));

    await prisma.$transaction(async (tx) => {
      const session = await tx.sessionCaisse.create({ data: { dateJour: jour, ouvertParId: u.Karim, fondCaisseCents: 15000, ouvertAt: a(10, 45) } });
      await auditer('OUVERTURE_CAISSE', u.Karim, `session:${session.id}`, { fondCaisseCents: 15000 }, tx, a(10, 45));
      const instants = Array.from({ length: nb }, () => {
        const h = tirer(HEURES, POIDS_HEURES);
        return a(h, entre(0, 59)).getTime() + entre(0, 59) * 1000;
      }).filter((t) => !estAujourdhui || t < Date.now() - 60_000).sort((x, y) => x - y);

      const vendus: number[] = [];
      const recents: { ticket: { id: number; dateJour: string; numeroJour: number; modeConso: string }; lignes: Parameters<typeof creerBons>[3]; serveurId: number; quand: Date }[] = [];
      for (const t of instants) {
        const quand = new Date(t);
        const mode: ModeConso = tirer(['SUR_PLACE', 'EMPORTER', 'LIVRAISON'], [45, 40, 15]);
        const serveurId = tirer(serveurs, [45, 40, 15]);
        const remise = alea() < 0.02 ? { type: 'POURCENT' as const, valeur: 1000 } : null;
        const entree: TicketEntree = { clientUuid: `seed-${jour}-${t}-${entre(0, 1e6)}`, modeConso: mode, lignes: commande(), remise, paiements: [] };
        // Premier calcul pour connaître le total, puis encaissement réaliste.
        const essai = calculerTicket(preparerLignes(catalogue, mode, entree.lignes).map((x) => x.saisie), remise);
        entree.paiements = paiements(essai.totalTtcCents);
        const v = chiffrerVente(catalogue, entree, etab.plafondTitreRestoCents);
        const ticket = await inscrireTicket(tx, {
          clientUuid: entree.clientUuid, type: 'VENTE', modeConso: mode, sessionCaisseId: session.id, dateJour: jour, serveurId,
          sousTotalTtcCents: v.calcul.sousTotalTtcCents, remiseType: remise?.type, remiseValeur: remise?.valeur, remiseCents: v.calcul.remiseCents,
          remiseValideeParId: remise ? u.Karim : null, totalHtCents: v.calcul.totalHtCents, totalTvaCents: v.calcul.totalTvaCents,
          totalTtcCents: v.calcul.totalTtcCents, coutMatiereCents: v.coutMatiereCents, creeLocalAt: quand, createdAt: quand, lignes: v.lignes,
          paiements: v.paiement.paiements.map((x) => ({ mode: x.mode, montantCents: x.montantCents, recuCents: x.recuCents ?? null, renduCents: x.renduCents ?? null })),
          ventilationTva: v.calcul.ventilation.map((x) => ({ tauxBp: x.tauxBp, baseHtCents: x.htCents, tvaCents: x.tvaCents, ttcCents: x.ttcCents })),
        }, chaine);
        chaine = { sequence: ticket.sequence, hash: ticket.hash };
        vendus.push(ticket.id);
        if (estAujourdhui) recents.push({ ticket, lignes: v.lignes, serveurId, quand });
        totalTickets++;
        totalCa += ticket.totalTtcCents;
        if (remise) await auditer('REMISE', u.Karim, `ticket:${ticket.id}`, { numero: ticket.numeroJour, type: 'POURCENT', valeur: 1000, montantCents: v.calcul.remiseCents }, tx, quand);
      }

      // Une annulation tous les deux jours environ.
      if (vendus.length > 10 && alea() < 0.5) {
        const cible = await tx.ticket.findUniqueOrThrow({ where: { id: tirer(vendus) }, include: { lignes: { orderBy: { id: 'asc' } }, paiements: { orderBy: { id: 'asc' } }, ventilationTva: true } });
        const quand = new Date(cible.creeLocalAt.getTime() + 4 * 60_000);
        const motif = tirer(['Erreur de saisie', 'Client parti avant paiement', 'Commande en double']);
        const an = await inscrireTicket(tx, donneesAnnulation(cible, motif, u.Karim, u.Karim, session, quand), chaine);
        chaine = { sequence: an.sequence, hash: an.hash };
        totalTickets++;
        totalCa += an.totalTtcCents;
        await auditer('ANNULATION', u.Karim, `ticket:${cible.id}`, { numero: cible.numeroJour, montantCents: cible.totalTtcCents, motif }, tx, quand);
      }
      if (alea() < 0.3) await auditer('OUVERTURE_TIROIR', tirer(serveurs), 'tiroir', { motif: 'Échange de monnaie' }, tx, a(16, entre(0, 59)));

      // Journée en cours : les dernières commandes sont encore sur les écrans de préparation.
      if (estAujourdhui) {
        const noms = Object.fromEntries(Object.entries(u).map(([nom, uid]) => [uid, nom]));
        const statuts = ['PRET', 'PRET', 'EN_COURS', 'EN_COURS', 'A_PREPARER', 'A_PREPARER', 'A_PREPARER'] as const;
        const derniers = recents.slice(-statuts.length);
        for (const [i, r] of derniers.entries()) {
          await creerBons(tx, r.ticket, noms[r.serveurId] ?? '', r.lignes, catalogue);
          const s = statuts[statuts.length - derniers.length + i];
          const plus = (min: number) => new Date(r.quand.getTime() + min * 60_000);
          await tx.bonPreparation.updateMany({
            where: { ticketId: r.ticket.id },
            data: { creeAt: r.quand, statut: s, demarreAt: s === 'A_PREPARER' ? null : plus(1), pretAt: s === 'PRET' ? plus(8) : null },
          });
        }
      }

      if (!estAujourdhui) {
        const theoriques = await tx.paiement.aggregate({ where: { mode: 'ESPECES', ticket: { sessionCaisseId: session.id } }, _sum: { montantCents: true } });
        const ecart = tirer([0, 0, 0, 0, -50, -120, 20, 100]);
        await clotureJournaliere(15000 + (theoriques._sum.montantCents ?? 0) + ecart, u.Karim, { maintenant: a(23, 20), tx });
      }
    }, { timeout: 120_000 });
    journal(`\r→ Historique : ${jour} (${totalTickets} tickets)   `);
  }
  const resume = { secondes: Math.round((Date.now() - debut) / 100) / 10, tickets: totalTickets, caTtcCents: totalCa };
  journal(`\n✓ Seed terminé en ${resume.secondes} s — ${totalTickets} tickets, CA ${(totalCa / 100).toFixed(2)} €\n`);
  return resume;
}
