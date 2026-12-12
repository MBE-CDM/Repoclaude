-- CreateTable
CREATE TABLE "Etablissement" (
    "id" INTEGER NOT NULL DEFAULT 1,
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
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Etablissement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Utilisateur" (
    "id" SERIAL NOT NULL,
    "nom" TEXT NOT NULL,
    "pinHmac" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Utilisateur_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Categorie" (
    "id" SERIAL NOT NULL,
    "nom" TEXT NOT NULL,
    "ordre" INTEGER NOT NULL DEFAULT 0,
    "couleur" TEXT NOT NULL DEFAULT '#F59E0B',
    "actif" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Categorie_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Produit" (
    "id" SERIAL NOT NULL,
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
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Produit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HistoriquePrix" (
    "id" SERIAL NOT NULL,
    "produitId" INTEGER NOT NULL,
    "ancienCents" INTEGER NOT NULL,
    "nouveauCents" INTEGER NOT NULL,
    "utilisateurId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HistoriquePrix_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecetteLigne" (
    "id" SERIAL NOT NULL,
    "produitId" INTEGER NOT NULL,
    "ingredientId" INTEGER NOT NULL,
    "quantiteMilli" INTEGER NOT NULL,
    "emporterSeulement" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "RecetteLigne_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Supplement" (
    "id" SERIAL NOT NULL,
    "nom" TEXT NOT NULL,
    "prixTtcCents" INTEGER NOT NULL,
    "ingredientId" INTEGER,
    "quantiteMilli" INTEGER NOT NULL DEFAULT 0,
    "actif" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Supplement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProduitSupplement" (
    "produitId" INTEGER NOT NULL,
    "supplementId" INTEGER NOT NULL,

    CONSTRAINT "ProduitSupplement_pkey" PRIMARY KEY ("produitId","supplementId")
);

-- CreateTable
CREATE TABLE "GroupeOption" (
    "id" SERIAL NOT NULL,
    "nom" TEXT NOT NULL,

    CONSTRAINT "GroupeOption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OptionChoix" (
    "id" SERIAL NOT NULL,
    "groupeId" INTEGER NOT NULL,
    "nom" TEXT NOT NULL,
    "ingredientId" INTEGER,
    "quantiteMilli" INTEGER NOT NULL DEFAULT 0,
    "actif" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "OptionChoix_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProduitGroupeOption" (
    "produitId" INTEGER NOT NULL,
    "groupeId" INTEGER NOT NULL,
    "nbChoix" INTEGER NOT NULL,

    CONSTRAINT "ProduitGroupeOption_pkey" PRIMARY KEY ("produitId","groupeId")
);

-- CreateTable
CREATE TABLE "FormuleEtape" (
    "id" SERIAL NOT NULL,
    "formuleId" INTEGER NOT NULL,
    "libelle" TEXT NOT NULL,
    "ordre" INTEGER NOT NULL,

    CONSTRAINT "FormuleEtape_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FormuleEtapeProduit" (
    "etapeId" INTEGER NOT NULL,
    "produitId" INTEGER NOT NULL,

    CONSTRAINT "FormuleEtapeProduit_pkey" PRIMARY KEY ("etapeId","produitId")
);

-- CreateTable
CREATE TABLE "Fournisseur" (
    "id" SERIAL NOT NULL,
    "nom" TEXT NOT NULL,
    "contact" TEXT,
    "telephone" TEXT,
    "email" TEXT,
    "actif" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Fournisseur_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Ingredient" (
    "id" SERIAL NOT NULL,
    "nom" TEXT NOT NULL,
    "unite" TEXT NOT NULL,
    "stockMilli" INTEGER NOT NULL,
    "seuilMilli" INTEGER NOT NULL,
    "prixAchatHtCents" INTEGER NOT NULL,
    "fournisseurId" INTEGER,
    "dlc" TEXT,
    "actif" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Ingredient_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MouvementStock" (
    "id" SERIAL NOT NULL,
    "ingredientId" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "quantiteMilli" INTEGER NOT NULL,
    "stockAvantMilli" INTEGER NOT NULL,
    "stockApresMilli" INTEGER NOT NULL,
    "prixUnitaireHtCents" INTEGER,
    "motif" TEXT,
    "ticketId" INTEGER,
    "utilisateurId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MouvementStock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SessionCaisse" (
    "id" SERIAL NOT NULL,
    "dateJour" TEXT NOT NULL,
    "ouvertAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ouvertParId" INTEGER NOT NULL,
    "fondCaisseCents" INTEGER NOT NULL,
    "fermeAt" TIMESTAMP(3),
    "fermeParId" INTEGER,
    "especesCompteesCents" INTEGER,

    CONSTRAINT "SessionCaisse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Ticket" (
    "id" SERIAL NOT NULL,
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
    "creeLocalAt" TIMESTAMP(3) NOT NULL,
    "hashPrecedent" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Ticket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LigneTicket" (
    "id" SERIAL NOT NULL,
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

    CONSTRAINT "LigneTicket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TicketTva" (
    "ticketId" INTEGER NOT NULL,
    "tauxBp" INTEGER NOT NULL,
    "baseHtCents" INTEGER NOT NULL,
    "tvaCents" INTEGER NOT NULL,
    "ttcCents" INTEGER NOT NULL,

    CONSTRAINT "TicketTva_pkey" PRIMARY KEY ("ticketId","tauxBp")
);

-- CreateTable
CREATE TABLE "Paiement" (
    "id" SERIAL NOT NULL,
    "ticketId" INTEGER NOT NULL,
    "mode" TEXT NOT NULL,
    "montantCents" INTEGER NOT NULL,
    "recuCents" INTEGER,
    "renduCents" INTEGER,

    CONSTRAINT "Paiement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TicketAttente" (
    "id" SERIAL NOT NULL,
    "clientUuid" TEXT NOT NULL,
    "libelle" TEXT NOT NULL,
    "serveurId" INTEGER NOT NULL,
    "contenuJson" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TicketAttente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Cloture" (
    "id" SERIAL NOT NULL,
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
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Cloture_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JournalAudit" (
    "id" SERIAL NOT NULL,
    "sequence" INTEGER NOT NULL,
    "action" TEXT NOT NULL,
    "utilisateurId" INTEGER,
    "cible" TEXT,
    "detailsJson" TEXT NOT NULL DEFAULT '{}',
    "hashPrecedent" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JournalAudit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ArchiveExport" (
    "id" SERIAL NOT NULL,
    "periodeDebut" TEXT NOT NULL,
    "periodeFin" TEXT NOT NULL,
    "fichier" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "signature" TEXT NOT NULL,
    "utilisateurId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ArchiveExport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Charge" (
    "id" SERIAL NOT NULL,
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
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Charge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Fichier" (
    "nom" TEXT NOT NULL,
    "categorie" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "taille" INTEGER NOT NULL,
    "contenu" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Fichier_pkey" PRIMARY KEY ("nom")
);

-- CreateTable
CREATE TABLE "TentativeConnexion" (
    "cle" TEXT NOT NULL,
    "echecs" INTEGER NOT NULL DEFAULT 0,
    "bloqueJusqua" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TentativeConnexion_pkey" PRIMARY KEY ("cle")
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

-- CreateIndex
CREATE INDEX "Fichier_categorie_idx" ON "Fichier"("categorie");

-- AddForeignKey
ALTER TABLE "Produit" ADD CONSTRAINT "Produit_categorieId_fkey" FOREIGN KEY ("categorieId") REFERENCES "Categorie"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HistoriquePrix" ADD CONSTRAINT "HistoriquePrix_produitId_fkey" FOREIGN KEY ("produitId") REFERENCES "Produit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HistoriquePrix" ADD CONSTRAINT "HistoriquePrix_utilisateurId_fkey" FOREIGN KEY ("utilisateurId") REFERENCES "Utilisateur"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecetteLigne" ADD CONSTRAINT "RecetteLigne_produitId_fkey" FOREIGN KEY ("produitId") REFERENCES "Produit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecetteLigne" ADD CONSTRAINT "RecetteLigne_ingredientId_fkey" FOREIGN KEY ("ingredientId") REFERENCES "Ingredient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Supplement" ADD CONSTRAINT "Supplement_ingredientId_fkey" FOREIGN KEY ("ingredientId") REFERENCES "Ingredient"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProduitSupplement" ADD CONSTRAINT "ProduitSupplement_produitId_fkey" FOREIGN KEY ("produitId") REFERENCES "Produit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProduitSupplement" ADD CONSTRAINT "ProduitSupplement_supplementId_fkey" FOREIGN KEY ("supplementId") REFERENCES "Supplement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OptionChoix" ADD CONSTRAINT "OptionChoix_groupeId_fkey" FOREIGN KEY ("groupeId") REFERENCES "GroupeOption"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OptionChoix" ADD CONSTRAINT "OptionChoix_ingredientId_fkey" FOREIGN KEY ("ingredientId") REFERENCES "Ingredient"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProduitGroupeOption" ADD CONSTRAINT "ProduitGroupeOption_produitId_fkey" FOREIGN KEY ("produitId") REFERENCES "Produit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProduitGroupeOption" ADD CONSTRAINT "ProduitGroupeOption_groupeId_fkey" FOREIGN KEY ("groupeId") REFERENCES "GroupeOption"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FormuleEtape" ADD CONSTRAINT "FormuleEtape_formuleId_fkey" FOREIGN KEY ("formuleId") REFERENCES "Produit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FormuleEtapeProduit" ADD CONSTRAINT "FormuleEtapeProduit_etapeId_fkey" FOREIGN KEY ("etapeId") REFERENCES "FormuleEtape"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FormuleEtapeProduit" ADD CONSTRAINT "FormuleEtapeProduit_produitId_fkey" FOREIGN KEY ("produitId") REFERENCES "Produit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ingredient" ADD CONSTRAINT "Ingredient_fournisseurId_fkey" FOREIGN KEY ("fournisseurId") REFERENCES "Fournisseur"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MouvementStock" ADD CONSTRAINT "MouvementStock_ingredientId_fkey" FOREIGN KEY ("ingredientId") REFERENCES "Ingredient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MouvementStock" ADD CONSTRAINT "MouvementStock_utilisateurId_fkey" FOREIGN KEY ("utilisateurId") REFERENCES "Utilisateur"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SessionCaisse" ADD CONSTRAINT "SessionCaisse_ouvertParId_fkey" FOREIGN KEY ("ouvertParId") REFERENCES "Utilisateur"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SessionCaisse" ADD CONSTRAINT "SessionCaisse_fermeParId_fkey" FOREIGN KEY ("fermeParId") REFERENCES "Utilisateur"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_sessionCaisseId_fkey" FOREIGN KEY ("sessionCaisseId") REFERENCES "SessionCaisse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_serveurId_fkey" FOREIGN KEY ("serveurId") REFERENCES "Utilisateur"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_remiseValideeParId_fkey" FOREIGN KEY ("remiseValideeParId") REFERENCES "Utilisateur"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_ticketAnnuleId_fkey" FOREIGN KEY ("ticketAnnuleId") REFERENCES "Ticket"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_annuleParId_fkey" FOREIGN KEY ("annuleParId") REFERENCES "Utilisateur"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LigneTicket" ADD CONSTRAINT "LigneTicket_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LigneTicket" ADD CONSTRAINT "LigneTicket_produitId_fkey" FOREIGN KEY ("produitId") REFERENCES "Produit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TicketTva" ADD CONSTRAINT "TicketTva_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Paiement" ADD CONSTRAINT "Paiement_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cloture" ADD CONSTRAINT "Cloture_sessionCaisseId_fkey" FOREIGN KEY ("sessionCaisseId") REFERENCES "SessionCaisse"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JournalAudit" ADD CONSTRAINT "JournalAudit_utilisateurId_fkey" FOREIGN KEY ("utilisateurId") REFERENCES "Utilisateur"("id") ON DELETE SET NULL ON UPDATE CASCADE;
