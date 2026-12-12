-- CreateTable
CREATE TABLE "Etablissement" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "raisonSociale" TEXT NOT NULL,
    "adresse" TEXT NOT NULL,
    "codePostal" TEXT NOT NULL,
    "ville" TEXT NOT NULL,
    "siret" TEXT NOT NULL,
    "tvaIntracom" TEXT NOT NULL,
    "telephone" TEXT,
    "piedTicket" TEXT NOT NULL DEFAULT 'Merci de votre visite !',
    "plafondTitreRestoCents" INTEGER NOT NULL DEFAULT 2500,
    "foodCostCibleBp" INTEGER NOT NULL DEFAULT 3000,
    "foodCostAlerteBp" INTEGER NOT NULL DEFAULT 3500,
    "coefCibleCentiemes" INTEGER NOT NULL DEFAULT 330,
    "commissionLivraisonBp" INTEGER NOT NULL DEFAULT 3000,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Utilisateur" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "nom" TEXT NOT NULL,
    "pinHmac" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "Categorie" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "nom" TEXT NOT NULL,
    "ordre" INTEGER NOT NULL DEFAULT 0,
    "couleur" TEXT NOT NULL DEFAULT '#F59E0B',
    "actif" BOOLEAN NOT NULL DEFAULT true
);

-- CreateTable
CREATE TABLE "Produit" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "nom" TEXT NOT NULL,
    "categorieId" INTEGER NOT NULL,
    "prixTtcCents" INTEGER NOT NULL,
    "tvaSurPlaceBp" INTEGER NOT NULL DEFAULT 1000,
    "tvaEmporterBp" INTEGER NOT NULL DEFAULT 1000,
    "couleur" TEXT,
    "photoUrl" TEXT,
    "ordre" INTEGER NOT NULL DEFAULT 0,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "estFormule" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Produit_categorieId_fkey" FOREIGN KEY ("categorieId") REFERENCES "Categorie" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "HistoriquePrix" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "produitId" INTEGER NOT NULL,
    "ancienCents" INTEGER NOT NULL,
    "nouveauCents" INTEGER NOT NULL,
    "utilisateurId" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "HistoriquePrix_produitId_fkey" FOREIGN KEY ("produitId") REFERENCES "Produit" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "HistoriquePrix_utilisateurId_fkey" FOREIGN KEY ("utilisateurId") REFERENCES "Utilisateur" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "RecetteLigne" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "produitId" INTEGER NOT NULL,
    "ingredientId" INTEGER NOT NULL,
    "quantiteMilli" INTEGER NOT NULL,
    "emporterSeulement" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "RecetteLigne_produitId_fkey" FOREIGN KEY ("produitId") REFERENCES "Produit" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "RecetteLigne_ingredientId_fkey" FOREIGN KEY ("ingredientId") REFERENCES "Ingredient" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Supplement" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "nom" TEXT NOT NULL,
    "prixTtcCents" INTEGER NOT NULL,
    "ingredientId" INTEGER,
    "quantiteMilli" INTEGER NOT NULL DEFAULT 0,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "Supplement_ingredientId_fkey" FOREIGN KEY ("ingredientId") REFERENCES "Ingredient" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ProduitSupplement" (
    "produitId" INTEGER NOT NULL,
    "supplementId" INTEGER NOT NULL,

    PRIMARY KEY ("produitId", "supplementId"),
    CONSTRAINT "ProduitSupplement_produitId_fkey" FOREIGN KEY ("produitId") REFERENCES "Produit" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ProduitSupplement_supplementId_fkey" FOREIGN KEY ("supplementId") REFERENCES "Supplement" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "GroupeOption" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "nom" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "OptionChoix" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "groupeId" INTEGER NOT NULL,
    "nom" TEXT NOT NULL,
    "ingredientId" INTEGER,
    "quantiteMilli" INTEGER NOT NULL DEFAULT 0,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "OptionChoix_groupeId_fkey" FOREIGN KEY ("groupeId") REFERENCES "GroupeOption" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "OptionChoix_ingredientId_fkey" FOREIGN KEY ("ingredientId") REFERENCES "Ingredient" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ProduitGroupeOption" (
    "produitId" INTEGER NOT NULL,
    "groupeId" INTEGER NOT NULL,
    "nbChoix" INTEGER NOT NULL,

    PRIMARY KEY ("produitId", "groupeId"),
    CONSTRAINT "ProduitGroupeOption_produitId_fkey" FOREIGN KEY ("produitId") REFERENCES "Produit" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ProduitGroupeOption_groupeId_fkey" FOREIGN KEY ("groupeId") REFERENCES "GroupeOption" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FormuleEtape" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "formuleId" INTEGER NOT NULL,
    "libelle" TEXT NOT NULL,
    "ordre" INTEGER NOT NULL,
    CONSTRAINT "FormuleEtape_formuleId_fkey" FOREIGN KEY ("formuleId") REFERENCES "Produit" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FormuleEtapeProduit" (
    "etapeId" INTEGER NOT NULL,
    "produitId" INTEGER NOT NULL,

    PRIMARY KEY ("etapeId", "produitId"),
    CONSTRAINT "FormuleEtapeProduit_etapeId_fkey" FOREIGN KEY ("etapeId") REFERENCES "FormuleEtape" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "FormuleEtapeProduit_produitId_fkey" FOREIGN KEY ("produitId") REFERENCES "Produit" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Fournisseur" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "nom" TEXT NOT NULL,
    "contact" TEXT,
    "telephone" TEXT,
    "email" TEXT,
    "actif" BOOLEAN NOT NULL DEFAULT true
);

-- CreateTable
CREATE TABLE "Ingredient" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "nom" TEXT NOT NULL,
    "unite" TEXT NOT NULL,
    "stockMilli" INTEGER NOT NULL,
    "seuilMilli" INTEGER NOT NULL,
    "prixAchatHtCents" INTEGER NOT NULL,
    "fournisseurId" INTEGER,
    "dlc" TEXT,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "Ingredient_fournisseurId_fkey" FOREIGN KEY ("fournisseurId") REFERENCES "Fournisseur" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "MouvementStock" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "ingredientId" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "quantiteMilli" INTEGER NOT NULL,
    "stockAvantMilli" INTEGER NOT NULL,
    "stockApresMilli" INTEGER NOT NULL,
    "prixUnitaireHtCents" INTEGER,
    "motif" TEXT,
    "ticketId" INTEGER,
    "utilisateurId" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MouvementStock_ingredientId_fkey" FOREIGN KEY ("ingredientId") REFERENCES "Ingredient" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "MouvementStock_utilisateurId_fkey" FOREIGN KEY ("utilisateurId") REFERENCES "Utilisateur" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SessionCaisse" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "dateJour" TEXT NOT NULL,
    "ouvertAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ouvertParId" INTEGER NOT NULL,
    "fondCaisseCents" INTEGER NOT NULL,
    "fermeAt" DATETIME,
    "fermeParId" INTEGER,
    "especesCompteesCents" INTEGER,
    CONSTRAINT "SessionCaisse_ouvertParId_fkey" FOREIGN KEY ("ouvertParId") REFERENCES "Utilisateur" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "SessionCaisse_fermeParId_fkey" FOREIGN KEY ("fermeParId") REFERENCES "Utilisateur" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Ticket" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "sequence" INTEGER NOT NULL,
    "clientUuid" TEXT NOT NULL,
    "numeroJour" INTEGER NOT NULL,
    "numeroProvisoire" TEXT,
    "dateJour" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "modeConso" TEXT NOT NULL,
    "sessionCaisseId" INTEGER NOT NULL,
    "serveurId" INTEGER NOT NULL,
    "sousTotalTtcCents" INTEGER NOT NULL,
    "remiseType" TEXT,
    "remiseValeur" INTEGER,
    "remiseCents" INTEGER NOT NULL DEFAULT 0,
    "remiseValideeParId" INTEGER,
    "totalHtCents" INTEGER NOT NULL,
    "totalTvaCents" INTEGER NOT NULL,
    "totalTtcCents" INTEGER NOT NULL,
    "coutMatiereCents" INTEGER NOT NULL DEFAULT 0,
    "ticketAnnuleId" INTEGER,
    "motifAnnulation" TEXT,
    "annuleParId" INTEGER,
    "creeHorsLigne" BOOLEAN NOT NULL DEFAULT false,
    "creeLocalAt" DATETIME NOT NULL,
    "hashPrecedent" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Ticket_sessionCaisseId_fkey" FOREIGN KEY ("sessionCaisseId") REFERENCES "SessionCaisse" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Ticket_serveurId_fkey" FOREIGN KEY ("serveurId") REFERENCES "Utilisateur" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Ticket_remiseValideeParId_fkey" FOREIGN KEY ("remiseValideeParId") REFERENCES "Utilisateur" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Ticket_ticketAnnuleId_fkey" FOREIGN KEY ("ticketAnnuleId") REFERENCES "Ticket" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Ticket_annuleParId_fkey" FOREIGN KEY ("annuleParId") REFERENCES "Utilisateur" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "LigneTicket" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "ticketId" INTEGER NOT NULL,
    "produitId" INTEGER NOT NULL,
    "libelle" TEXT NOT NULL,
    "quantite" INTEGER NOT NULL,
    "prixUnitaireTtcCents" INTEGER NOT NULL,
    "tauxBp" INTEGER NOT NULL,
    "remiseCents" INTEGER NOT NULL DEFAULT 0,
    "totalTtcCents" INTEGER NOT NULL,
    "totalHtCents" INTEGER NOT NULL,
    "totalTvaCents" INTEGER NOT NULL,
    "coutMatiereCents" INTEGER NOT NULL,
    "commentaire" TEXT,
    "detailsJson" TEXT NOT NULL DEFAULT '{}',
    CONSTRAINT "LigneTicket_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "LigneTicket_produitId_fkey" FOREIGN KEY ("produitId") REFERENCES "Produit" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TicketTva" (
    "ticketId" INTEGER NOT NULL,
    "tauxBp" INTEGER NOT NULL,
    "baseHtCents" INTEGER NOT NULL,
    "tvaCents" INTEGER NOT NULL,
    "ttcCents" INTEGER NOT NULL,

    PRIMARY KEY ("ticketId", "tauxBp"),
    CONSTRAINT "TicketTva_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Paiement" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "ticketId" INTEGER NOT NULL,
    "mode" TEXT NOT NULL,
    "montantCents" INTEGER NOT NULL,
    "recuCents" INTEGER,
    "renduCents" INTEGER,
    CONSTRAINT "Paiement_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TicketAttente" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "clientUuid" TEXT NOT NULL,
    "libelle" TEXT NOT NULL,
    "serveurId" INTEGER NOT NULL,
    "contenuJson" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Cloture" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "sequence" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "periode" TEXT NOT NULL,
    "sessionCaisseId" INTEGER,
    "premiereSequence" INTEGER,
    "derniereSequence" INTEGER,
    "nbTickets" INTEGER NOT NULL,
    "totalHtCents" INTEGER NOT NULL,
    "totalTvaCents" INTEGER NOT NULL,
    "totalTtcCents" INTEGER NOT NULL,
    "grandTotalPerpetuelCents" INTEGER NOT NULL,
    "especesTheoriquesCents" INTEGER,
    "especesCompteesCents" INTEGER,
    "ecartEspecesCents" INTEGER,
    "detailsJson" TEXT NOT NULL,
    "utilisateurId" INTEGER NOT NULL,
    "hashPrecedent" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Cloture_sessionCaisseId_fkey" FOREIGN KEY ("sessionCaisseId") REFERENCES "SessionCaisse" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "JournalAudit" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "sequence" INTEGER NOT NULL,
    "action" TEXT NOT NULL,
    "utilisateurId" INTEGER,
    "cible" TEXT,
    "detailsJson" TEXT NOT NULL DEFAULT '{}',
    "hashPrecedent" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "JournalAudit_utilisateurId_fkey" FOREIGN KEY ("utilisateurId") REFERENCES "Utilisateur" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ArchiveExport" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "periodeDebut" TEXT NOT NULL,
    "periodeFin" TEXT NOT NULL,
    "fichier" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "signature" TEXT NOT NULL,
    "utilisateurId" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "Charge" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "libelle" TEXT NOT NULL,
    "categorie" TEXT NOT NULL,
    "nature" TEXT NOT NULL,
    "montantHtCents" INTEGER NOT NULL,
    "tauxTvaBp" INTEGER NOT NULL DEFAULT 2000,
    "pourcentCaBp" INTEGER,
    "baseCa" TEXT,
    "date" TEXT NOT NULL,
    "dateFin" TEXT,
    "periodicite" TEXT NOT NULL,
    "justificatif" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE UNIQUE INDEX "Utilisateur_pinHmac_key" ON "Utilisateur"("pinHmac");

-- CreateIndex
CREATE UNIQUE INDEX "Categorie_nom_key" ON "Categorie"("nom");

-- CreateIndex
CREATE UNIQUE INDEX "RecetteLigne_produitId_ingredientId_key" ON "RecetteLigne"("produitId", "ingredientId");

-- CreateIndex
CREATE UNIQUE INDEX "Supplement_nom_key" ON "Supplement"("nom");

-- CreateIndex
CREATE UNIQUE INDEX "GroupeOption_nom_key" ON "GroupeOption"("nom");

-- CreateIndex
CREATE UNIQUE INDEX "Fournisseur_nom_key" ON "Fournisseur"("nom");

-- CreateIndex
CREATE UNIQUE INDEX "Ingredient_nom_key" ON "Ingredient"("nom");

-- CreateIndex
CREATE INDEX "MouvementStock_ingredientId_createdAt_idx" ON "MouvementStock"("ingredientId", "createdAt");

-- CreateIndex
CREATE INDEX "MouvementStock_type_createdAt_idx" ON "MouvementStock"("type", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Ticket_sequence_key" ON "Ticket"("sequence");

-- CreateIndex
CREATE UNIQUE INDEX "Ticket_clientUuid_key" ON "Ticket"("clientUuid");

-- CreateIndex
CREATE UNIQUE INDEX "Ticket_ticketAnnuleId_key" ON "Ticket"("ticketAnnuleId");

-- CreateIndex
CREATE UNIQUE INDEX "Ticket_hash_key" ON "Ticket"("hash");

-- CreateIndex
CREATE INDEX "Ticket_dateJour_idx" ON "Ticket"("dateJour");

-- CreateIndex
CREATE INDEX "Ticket_creeLocalAt_idx" ON "Ticket"("creeLocalAt");

-- CreateIndex
CREATE UNIQUE INDEX "Ticket_dateJour_numeroJour_key" ON "Ticket"("dateJour", "numeroJour");

-- CreateIndex
CREATE UNIQUE INDEX "TicketAttente_clientUuid_key" ON "TicketAttente"("clientUuid");

-- CreateIndex
CREATE UNIQUE INDEX "Cloture_sequence_key" ON "Cloture"("sequence");

-- CreateIndex
CREATE UNIQUE INDEX "Cloture_sessionCaisseId_key" ON "Cloture"("sessionCaisseId");

-- CreateIndex
CREATE UNIQUE INDEX "Cloture_hash_key" ON "Cloture"("hash");

-- CreateIndex
CREATE UNIQUE INDEX "Cloture_type_periode_key" ON "Cloture"("type", "periode");

-- CreateIndex
CREATE UNIQUE INDEX "JournalAudit_sequence_key" ON "JournalAudit"("sequence");

-- CreateIndex
CREATE UNIQUE INDEX "JournalAudit_hash_key" ON "JournalAudit"("hash");

-- CreateIndex
CREATE INDEX "JournalAudit_action_createdAt_idx" ON "JournalAudit"("action", "createdAt");
