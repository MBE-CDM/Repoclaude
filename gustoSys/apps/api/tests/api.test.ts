import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';

let app: Express;
let prisma: typeof import('../src/db').prisma;
const jetons: Record<string, string> = {};
let catalogue: { produits: { id: number; nom: string; groupesOptions: { groupeId: number; choix: { id: number }[] }[]; etapes: { id: number; produitIds: number[] }[] }[] };

const produit = (nom: string) => catalogue.produits.find((p) => p.nom === nom)!;
const auth = (qui: string) => ({ Authorization: `Bearer ${jetons[qui]}` });
let n = 0;
const uuid = () => `test-${Date.now()}-${n++}`;

beforeAll(async () => {
  ({ prisma } = await import('../src/db'));
  const { creerApp } = await import('../src/app');
  app = creerApp();
  for (const [nom, pin] of [['admin', '1234'], ['karim', '2222'], ['sarah', '0000']]) {
    const r = await request(app).post('/api/auth/login').send({ pin });
    expect(r.status).toBe(200);
    jetons[nom] = r.body.jeton;
  }
  catalogue = (await request(app).get('/api/caisse/catalogue').set(auth('sarah'))).body;
});

describe('Authentification et rôles', () => {
  it('refuse un PIN inconnu', async () => {
    const r = await request(app).post('/api/auth/login').send({ pin: '9876' });
    expect(r.status).toBe(401);
  });
  it('refuse l’accès sans jeton', async () => {
    expect((await request(app).get('/api/caisse/catalogue')).status).toBe(401);
  });
  it('un serveur ne gère pas les utilisateurs ni le stock, mais le consulte', async () => {
    expect((await request(app).get('/api/admin/utilisateurs').set(auth('sarah'))).status).toBe(403);
    expect((await request(app).get('/api/stock/ingredients').set(auth('sarah'))).status).toBe(200);
    expect((await request(app).post('/api/stock/pertes').set(auth('sarah')).send({ ingredientId: 1, quantiteMilli: 1000, motif: 'casse' })).status).toBe(403);
  });
  it('un manager n’accède pas à la gestion des utilisateurs', async () => {
    expect((await request(app).get('/api/admin/utilisateurs').set(auth('karim'))).status).toBe(403);
    expect((await request(app).get('/api/admin/utilisateurs').set(auth('admin'))).status).toBe(200);
  });
  it('un PIN est unique et stocké haché', async () => {
    const r = await request(app).post('/api/admin/utilisateurs').set(auth('admin')).send({ nom: 'Doublon', role: 'SERVEUR', pin: '0000' });
    expect(r.status).toBe(409);
    const u = await prisma.utilisateur.findFirstOrThrow({ where: { nom: 'Sarah' } });
    expect(u.pinHmac).not.toContain('0000');
    expect(u.pinHmac).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('Stock et alertes', () => {
  it('présente 2 ingrédients sous le seuil et 1 en rupture', async () => {
    const r = await request(app).get('/api/stock/alertes').set(auth('karim'));
    expect(r.body.rupture.map((i: { nom: string }) => i.nom)).toEqual(['Chèvre']);
    expect(r.body.bas.map((i: { nom: string }) => i.nom).sort()).toEqual(['Champignons', 'Jambon']);
    expect(r.body.dlc.length).toBeGreaterThanOrEqual(2);
  });
  it('les produits au chèvre sont indisponibles', async () => {
    expect(catalogue.produits.find((p) => p.nom === 'Chèvre-miel')).toMatchObject({ disponibleSurPlace: false });
    expect(catalogue.produits.find((p) => p.nom === 'Margherita')).toMatchObject({ disponibleSurPlace: true });
  });
  it('liste de courses : 2 × seuil − stock', async () => {
    const r = await request(app).get('/api/stock/courses').set(auth('karim'));
    const jambon = r.body.lignes.find((l: { nom: string }) => l.nom === 'Jambon');
    expect(jambon.quantiteSuggereeMilli).toBe(2 * 2000 - 1500);
  });
  it('inventaire avec écart', async () => {
    const ing = await prisma.ingredient.findFirstOrThrow({ where: { nom: 'Baguette' } });
    const r = await request(app).post('/api/stock/inventaire').set(auth('karim')).send({ lignes: [{ ingredientId: ing.id, compteMilli: ing.stockMilli - 2000 }] });
    expect(r.status).toBe(201);
    expect(r.body.ecarts[0].ecartMilli).toBe(-2000);
  });
});

describe('Caisse', () => {
  it('refuse une vente tant que la caisse n’est pas ouverte, puis ouvre', async () => {
    const ouverte = (await request(app).get('/api/caisse/session').set(auth('sarah'))).body.session;
    if (!ouverte) {
      const v = await request(app).post('/api/caisse/tickets').set(auth('sarah')).send({
        clientUuid: uuid(), modeConso: 'SUR_PLACE', lignes: [{ cle: 'a', produitId: produit('Margherita').id, quantite: 1 }], paiements: [{ mode: 'CB', montantCents: 950 }],
      });
      expect(v.status).toBe(409);
      const o = await request(app).post('/api/caisse/session/ouvrir').set(auth('sarah')).send({ fondCaisseCents: 15000 });
      expect(o.status).toBe(201);
    }
  });

  it('vend, calcule la TVA, rend la monnaie et décrémente le stock', async () => {
    const reine = produit('Margherita');
    const mozzaAvant = await prisma.ingredient.findFirstOrThrow({ where: { nom: 'Mozzarella' } });
    const r = await request(app).post('/api/caisse/tickets').set(auth('sarah')).send({
      clientUuid: uuid(), modeConso: 'EMPORTER',
      lignes: [
        { cle: 'a', produitId: reine.id, quantite: 2, commentaire: 'Bien cuite' },
        { cle: 'b', produitId: produit('Coca 33 cl').id, quantite: 1 },
      ],
      paiements: [{ mode: 'ESPECES', montantCents: 2500 }],
    });
    expect(r.status).toBe(201);
    const t = r.body.ticket;
    expect(t.totalTtcCents).toBe(2 * 950 + 250);
    expect(t.paiements[0]).toMatchObject({ mode: 'ESPECES', montantCents: 2150, recuCents: 2500, renduCents: 350 });
    expect(t.ventilationTva.map((v: { tauxBp: number }) => v.tauxBp)).toEqual([550, 1000]); // canette à emporter : 5,5 %
    expect(t.hash).toMatch(/^[0-9a-f]{64}$/);
    const mozzaApres = await prisma.ingredient.findFirstOrThrow({ where: { nom: 'Mozzarella' } });
    expect(mozzaAvant.stockMilli - mozzaApres.stockMilli).toBe(240);
  });

  it('ignore un prix envoyé par le client (prix serveur uniquement)', async () => {
    const r = await request(app).post('/api/caisse/tickets').set(auth('sarah')).send({
      clientUuid: uuid(), modeConso: 'SUR_PLACE', lignes: [{ cle: 'a', produitId: produit('Cookie').id, quantite: 1, prixBaseTtcCents: 1 }], paiements: [{ mode: 'CB', montantCents: 200 }],
    });
    expect(r.status).toBe(201);
    expect(r.body.ticket.totalTtcCents).toBe(200);
  });

  it('exige le bon nombre de viandes pour un tacos', async () => {
    const tacos = produit('Tacos L (2 viandes)');
    const choix = tacos.groupesOptions[0].choix;
    const ko = await request(app).post('/api/caisse/tickets').set(auth('sarah')).send({
      clientUuid: uuid(), modeConso: 'SUR_PLACE', lignes: [{ cle: 'a', produitId: tacos.id, quantite: 1, options: [{ groupeId: tacos.groupesOptions[0].groupeId, choixId: choix[0].id }] }], paiements: [{ mode: 'CB', montantCents: 950 }],
    });
    expect(ko.status).toBe(400);
  });

  it('vend une formule en paiement mixte titre-restaurant + CB', async () => {
    const menu = produit('Menu Pizza + boisson + dessert');
    const [ep, eb, ed] = menu.etapes;
    const r = await request(app).post('/api/caisse/tickets').set(auth('sarah')).send({
      clientUuid: uuid(), modeConso: 'EMPORTER',
      lignes: [{ cle: 'a', produitId: menu.id, quantite: 1, composants: [{ etapeId: ep.id, produitId: produit('Reine').id }, { etapeId: eb.id, produitId: eb.produitIds[0] }, { etapeId: ed.id, produitId: ed.produitIds[0] }] }],
      paiements: [{ mode: 'TITRE_RESTAURANT', montantCents: 1000 }, { mode: 'CB', montantCents: 590 }],
    });
    expect(r.status).toBe(201);
    expect(r.body.ticket.totalTtcCents).toBe(1590);
    expect(r.body.ticket.ventilationTva.length).toBe(2);
  });

  it('refuse un titre-restaurant au-delà du plafond', async () => {
    const r = await request(app).post('/api/caisse/tickets').set(auth('sarah')).send({
      clientUuid: uuid(), modeConso: 'SUR_PLACE', lignes: [{ cle: 'a', produitId: produit('Reine').id, quantite: 3 }], paiements: [{ mode: 'TITRE_RESTAURANT', montantCents: 3300 }],
    });
    expect(r.status).toBe(400);
  });

  it('une remise par un serveur exige la validation d’un responsable', async () => {
    const corps = () => ({ clientUuid: uuid(), modeConso: 'SUR_PLACE', lignes: [{ cle: 'a', produitId: produit('Margherita').id, quantite: 1 }], remise: { type: 'POURCENT', valeur: 1000 }, paiements: [{ mode: 'CB', montantCents: 855 }] });
    expect((await request(app).post('/api/caisse/tickets').set(auth('sarah')).send(corps())).status).toBe(403);
    const v = await request(app).post('/api/auth/valider').set(auth('sarah')).send({ pin: '2222', permission: 'remise' });
    expect(v.status).toBe(200);
    const ok = await request(app).post('/api/caisse/tickets').set(auth('sarah')).send({ ...corps(), jetonValidation: v.body.jetonValidation });
    expect(ok.status).toBe(201);
    expect(ok.body.ticket.remiseCents).toBe(95);
    expect((await request(app).post('/api/auth/valider').set(auth('sarah')).send({ pin: '1111', permission: 'remise' })).status).toBe(403);
  });

  it('est idempotent sur clientUuid (synchronisation hors ligne)', async () => {
    const corps = { clientUuid: uuid(), modeConso: 'SUR_PLACE', lignes: [{ cle: 'a', produitId: produit('Cookie').id, quantite: 1 }], paiements: [{ mode: 'CB', montantCents: 200 }], horsLigne: true };
    const s = await request(app).post('/api/caisse/sync').set(auth('sarah')).send({ tickets: [corps, corps] });
    expect(s.body.resultats[0].ok).toBe(true);
    expect(s.body.resultats[1].doublon).toBe(true);
    expect(await prisma.ticket.count({ where: { clientUuid: corps.clientUuid } })).toBe(1);
  });

  it('annulation : interdite au serveur, crée un ticket négatif, ne supprime rien', async () => {
    const t = await request(app).post('/api/caisse/tickets').set(auth('sarah')).send({
      clientUuid: uuid(), modeConso: 'SUR_PLACE', lignes: [{ cle: 'a', produitId: produit('Bière 25 cl').id, quantite: 2 }], paiements: [{ mode: 'CB', montantCents: 700 }],
    });
    const id = t.body.ticket.id;
    expect((await request(app).post(`/api/caisse/tickets/${id}/annuler`).set(auth('sarah')).send({ motif: 'Erreur' })).status).toBe(403);
    expect((await request(app).post(`/api/caisse/tickets/${id}/annuler`).set(auth('karim')).send({})).status).toBe(400);
    const a = await request(app).post(`/api/caisse/tickets/${id}/annuler`).set(auth('karim')).send({ motif: 'Erreur de saisie' });
    expect(a.status).toBe(201);
    expect(a.body).toMatchObject({ type: 'ANNULATION', totalTtcCents: -700, ticketAnnuleId: id });
    expect(await prisma.ticket.findUnique({ where: { id } })).not.toBeNull();
    expect((await request(app).post(`/api/caisse/tickets/${id}/annuler`).set(auth('karim')).send({ motif: 'Encore' })).status).toBe(409);
  });

  it('bloque toute modification ou suppression d’un ticket (inaltérabilité)', async () => {
    await expect(prisma.ticket.update({ where: { id: 1 }, data: { totalTtcCents: 1 } })).rejects.toThrow(/INALTERABLE/);
    await expect(prisma.ticket.deleteMany({})).rejects.toThrow(/INALTERABLE/);
    await expect(prisma.journalAudit.deleteMany({})).rejects.toThrow(/INALTERABLE/);
  });
});

describe('Écrans de préparation (pizzaiolo, sandwichs)', () => {
  let ticketId = 0;
  const bonsDuTicket = async (poste: 'pizza' | 'sandwich', qui = 'marco') =>
    (await request(app).get(`/api/preparation/${poste}`).set(auth(qui))).body.actifs.filter((b: { ticketId: number }) => b.ticketId === ticketId);

  beforeAll(async () => {
    const r = await request(app).post('/api/auth/login').send({ pin: '3333' });
    expect(r.status).toBe(200);
    expect(r.body.utilisateur.role).toBe('PREPARATEUR');
    jetons.marco = r.body.jeton;
  });

  it('le préparateur ne voit que les écrans : pas la caisse ni le stock', async () => {
    expect((await request(app).get('/api/preparation/pizza').set(auth('marco'))).status).toBe(200);
    expect((await request(app).get('/api/caisse/catalogue').set(auth('marco'))).status).toBe(403);
    expect((await request(app).get('/api/stock/alertes').set(auth('marco'))).status).toBe(403);
    expect((await request(app).get('/api/preparation/boissons').set(auth('marco'))).status).toBe(400);
  });

  it('une vente envoie chaque article au bon poste ; les boissons nulle part', async () => {
    const menu = produit('Menu Pizza + boisson + dessert');
    const [ep, eb, ed] = menu.etapes;
    const r = await request(app).post('/api/caisse/tickets').set(auth('sarah')).send({
      clientUuid: uuid(), modeConso: 'EMPORTER',
      lignes: [
        { cle: 'a', produitId: produit('Jambon-beurre').id, quantite: 2, commentaire: 'Sans beurre' },
        { cle: 'b', produitId: produit('Coca 33 cl').id, quantite: 1 },
        { cle: 'c', produitId: menu.id, quantite: 1, composants: [{ etapeId: ep.id, produitId: produit('Reine').id }, { etapeId: eb.id, produitId: eb.produitIds[0] }, { etapeId: ed.id, produitId: ed.produitIds[0] }] },
      ],
      paiements: [{ mode: 'ESPECES', montantCents: 5000 }],
    });
    expect(r.status).toBe(201);
    ticketId = r.body.ticket.id;
    const [pizza] = await bonsDuTicket('pizza');
    expect(pizza).toMatchObject({ statut: 'A_PREPARER', modeConso: 'EMPORTER', numeroJour: r.body.ticket.numeroJour, serveurNom: 'Sarah', annule: false });
    expect(pizza.articles).toEqual([{ libelle: 'Reine', quantite: 1, details: [], commentaire: null, formule: 'Menu Pizza + boisson + dessert' }]);
    const [sandwich] = await bonsDuTicket('sandwich');
    expect(sandwich.articles).toEqual([{ libelle: 'Jambon-beurre', quantite: 2, details: [], commentaire: 'Sans beurre', formule: null }]);
    // Le serveur voit aussi les écrans (savoir si une commande est prête).
    expect((await bonsDuTicket('pizza', 'sarah')).length).toBe(1);
  });

  it('fait avancer une commande d’un cran, refuse les sauts et les doubles mises à jour', async () => {
    const [b] = await bonsDuTicket('pizza');
    const statut = (de: string, vers: string) => request(app).post(`/api/preparation/bons/${b.id}/statut`).set(auth('marco')).send({ de, vers });
    const r = await statut('A_PREPARER', 'EN_COURS');
    expect(r.status).toBe(200);
    expect(r.body.demarreAt).not.toBeNull();
    expect((await statut('A_PREPARER', 'EN_COURS')).status).toBe(409); // déjà fait sur un autre écran
    expect((await statut('EN_COURS', 'REMIS')).status).toBe(400);
    const retour = await statut('EN_COURS', 'A_PREPARER');
    expect(retour.body).toMatchObject({ statut: 'A_PREPARER', demarreAt: null });
    for (const [de, vers] of [['A_PREPARER', 'EN_COURS'], ['EN_COURS', 'PRET'], ['PRET', 'REMIS']]) expect((await statut(de, vers)).status).toBe(200);
    expect(await bonsDuTicket('pizza')).toEqual([]);
    const ecran = (await request(app).get('/api/preparation/pizza').set(auth('marco'))).body;
    expect(ecran.remis.some((x: { id: number }) => x.id === b.id)).toBe(true);
  });

  it('une annulation en caisse est signalée sur l’écran ; le bon ne peut plus que disparaître', async () => {
    const a = await request(app).post(`/api/caisse/tickets/${ticketId}/annuler`).set(auth('karim')).send({ motif: 'Client parti' });
    expect(a.status).toBe(201);
    const [b] = await bonsDuTicket('sandwich');
    expect(b.annule).toBe(true);
    const statut = (vers: string) => request(app).post(`/api/preparation/bons/${b.id}/statut`).set(auth('marco')).send({ de: 'A_PREPARER', vers });
    expect((await statut('EN_COURS')).status).toBe(409);
    expect((await statut('REMIS')).status).toBe(200);
    expect(await bonsDuTicket('sandwich')).toEqual([]);
  });
});

describe('Clôture et conformité', () => {
  it('rapport X puis ticket Z avec écart d’espèces', async () => {
    const x = await request(app).get('/api/cloture/x').set(auth('karim'));
    expect(x.status).toBe(200);
    const theoriques = x.body.especesTheoriquesCents;
    expect((await request(app).post('/api/cloture/z').set(auth('sarah')).send({ especesCompteesCents: theoriques })).status).toBe(403);
    const z = await request(app).post('/api/cloture/z').set(auth('karim')).send({ especesCompteesCents: theoriques - 200 });
    expect(z.status).toBe(201);
    expect(z.body.z.ecartEspecesCents).toBe(-200);
    expect(z.body.z.grandTotalPerpetuelCents).toBeGreaterThan(z.body.z.totalTtcCents);
  });

  it('a généré les clôtures mensuelles révolues', async () => {
    const mois = await request(app).get('/api/cloture?type=MOIS').set(auth('karim'));
    expect(mois.body.length).toBeGreaterThanOrEqual(1);
  });

  it('la chaîne de hash est intègre, et une falsification est détectée', async () => {
    const v = await request(app).get('/api/conformite/verifier').set(auth('admin'));
    expect(v.body.valide).toBe(true);
    expect(v.body.tickets.nombre).toBeGreaterThan(3000);
    const { prismaBrut } = await import('../src/db');
    const t = await prismaBrut.ticket.findFirstOrThrow({ where: { sequence: 10 } });
    await prismaBrut.ticket.update({ where: { id: t.id }, data: { totalTtcCents: t.totalTtcCents + 100 } });
    const v2 = await request(app).get('/api/conformite/verifier').set(auth('admin'));
    expect(v2.body.tickets).toMatchObject({ valide: false, ruptureSequence: 10 });
    await prismaBrut.ticket.update({ where: { id: t.id }, data: { totalTtcCents: t.totalTtcCents } });
  });

  it('archive signée vérifiable', async () => {
    const a = await request(app).post('/api/conformite/archives').set(auth('admin')).send({ du: '2026-11-01', au: '2026-12-31' });
    expect(a.status).toBe(201);
    const v = await request(app).get(`/api/conformite/archives/${a.body.archive.fichier}/verifier`).set(auth('admin'));
    expect(v.body.valide).toBe(true);
  });
});

describe('Charges, marges, tableau de bord et exports', () => {
  it('synthèse annuelle des charges par mois et catégorie', async () => {
    const r = await request(app).get('/api/charges/synthese?annee=2026').set(auth('karim'));
    expect(r.status).toBe(200);
    expect(r.body.parMois).toHaveLength(12);
    const janvier = r.body.parMois[0];
    expect(janvier.parCategorie.LOYER).toBe(180000);
    expect((await request(app).get('/api/charges').set(auth('sarah'))).status).toBe(403);
  });
  it('refuse une charge sans montant ni pourcentage', async () => {
    const r = await request(app).post('/api/charges').set(auth('karim')).send({ libelle: 'Vide', categorie: 'AUTRE', nature: 'FIXE', montantHtCents: 0, tauxTvaBp: 2000, date: '2026-12-01', periodicite: 'PONCTUELLE' });
    expect(r.status).toBe(400);
  });
  it('marges par produit et matrice', async () => {
    const r = await request(app).get('/api/marges/produits?du=2026-11-12&au=2026-12-11').set(auth('karim'));
    expect(r.status).toBe(200);
    const reine = r.body.produits.find((p: { nom: string }) => p.nom === 'Reine');
    expect(reine.coutMatiereCents).toBe(223 + 30); // recette + boîte à emporter
    expect(reine.quantite).toBeGreaterThan(0);
    expect(r.body.topVentes).toHaveLength(5);
  });
  it('marge globale, charges et seuil de rentabilité', async () => {
    const r = await request(app).get('/api/marges/global?du=2026-11-12&au=2026-12-11').set(auth('karim'));
    const g = r.body;
    expect(g.margeBruteCents).toBe(g.caHtCents - g.coutMatiereCents);
    expect(g.resultatNetCents).toBe(g.margeBruteCents - g.charges.totalHorsMatiereHtCents);
    expect(g.mois.seuilRentabiliteCents).toBeGreaterThan(0);
  });
  it('tableau de bord avec comparaison J-7', async () => {
    const r = await request(app).get('/api/dashboard?jour=2026-12-11').set(auth('karim'));
    expect(r.status).toBe(200);
    expect(r.body.courant.parHeure).toHaveLength(24);
    expect(r.body.j7.jour).toBe('2026-12-04');
    expect((await request(app).get('/api/dashboard').set(auth('sarah'))).status).toBe(403);
  });
  it('exports CSV et PDF', async () => {
    const csv = await request(app).get('/api/exports/tva.csv?du=2026-12-01&au=2026-12-11').set(auth('karim'));
    expect(csv.status).toBe(200);
    expect(csv.text).toContain('TOTAL;10');
    const pdf = await request(app).get('/api/exports/rapport.pdf?du=2026-12-01&au=2026-12-11').set(auth('karim')).buffer(true).parse((res, cb) => {
      const parts: Buffer[] = [];
      res.on('data', (c: Buffer) => parts.push(c));
      res.on('end', () => cb(null, Buffer.concat(parts)));
    });
    expect(pdf.status).toBe(200);
    expect((pdf.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');
  });
});

describe('Exécution multi-instances (PostgreSQL)', () => {
  it('des écritures chaînées concurrentes ne cassent jamais la chaîne (verrou consultatif)', async () => {
    const { auditer } = await import('../src/lib/audit');
    // Transactions parallèles sans file en mémoire : seul le verrou PostgreSQL les sérialise.
    await Promise.all(Array.from({ length: 15 }, (_, i) => prisma.$transaction((tx) => auditer('EXPORT', null, `concurrence:${i}`, { i }, tx))));
    const lignes = await prisma.journalAudit.findMany({ select: { sequence: true }, orderBy: { sequence: 'asc' } });
    expect(new Set(lignes.map((l) => l.sequence)).size).toBe(lignes.length);
    const v = await request(app).get('/api/conformite/verifier').set(auth('admin'));
    expect(v.body.audit.valide).toBe(true);
  });

  it('les photos produits sont stockées en base et servies par l’API', async () => {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64');
    const r = await request(app).post(`/api/admin/produits/${produit('Cookie').id}/photo`).set(auth('admin')).attach('photo', png, { filename: 'cookie.png', contentType: 'image/png' });
    expect(r.status).toBe(200);
    const f = await request(app).get(r.body.photoUrl);
    expect(f.status).toBe(200);
    expect(f.headers['content-type']).toBe('image/png');
    expect(Buffer.compare(f.body, png)).toBe(0);
  });

  it('bloque la connexion après 5 PIN erronés (compteur partagé en base)', async () => {
    await prisma.tentativeConnexion.deleteMany();
    for (let i = 0; i < 5; i++) expect((await request(app).post('/api/auth/login').send({ pin: '9999' })).status).toBe(401);
    const r = await request(app).post('/api/auth/login').send({ pin: '1234' });
    expect(r.status).toBe(429);
    expect(await prisma.tentativeConnexion.count()).toBe(1);
    await prisma.tentativeConnexion.deleteMany();
  });
});

describe('Initialisation de la démo en production', () => {
  const route = '/api/interne/initialiser-demo';
  it('répond 404 sans le bon secret', async () => {
    await request(app).post(route).set('X-Seed-Secret', 'mauvais').expect(404);
  });
  it('refuse une base déjà initialisée sans demande explicite de réinitialisation', async () => {
    const r = await request(app).post(route).set('X-Seed-Secret', 'secret-de-test-initialisation-demo').send({}).expect(409);
    expect(r.body.erreur).toMatch(/déjà initialisée/);
  });
  it("ne réinitialise jamais un établissement qui n'est pas celui de démonstration", async () => {
    const { prisma } = await import('../src/db');
    const avant = await prisma.etablissement.findUniqueOrThrow({ where: { id: 1 } });
    await prisma.etablissement.update({ where: { id: 1 }, data: { siret: '12345678900011' } });
    try {
      await request(app).post(route).set('X-Seed-Secret', 'secret-de-test-initialisation-demo').send({ reinitialiser: true }).expect(409);
      expect(await prisma.ticket.count()).toBeGreaterThan(0);
    } finally {
      await prisma.etablissement.update({ where: { id: 1 }, data: { siret: avant.siret } });
    }
  });
});
