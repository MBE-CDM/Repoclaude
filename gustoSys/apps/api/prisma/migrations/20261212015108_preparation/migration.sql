-- AlterTable
ALTER TABLE "Categorie" ADD COLUMN     "poste" TEXT;

-- CreateTable
CREATE TABLE "BonPreparation" (
    "id" SERIAL NOT NULL,
    "ticketId" INTEGER NOT NULL,
    "poste" TEXT NOT NULL,
    "dateJour" TEXT NOT NULL,
    "numeroJour" INTEGER NOT NULL,
    "modeConso" TEXT NOT NULL,
    "serveurNom" TEXT NOT NULL,
    "articles" JSONB NOT NULL,
    "statut" TEXT NOT NULL DEFAULT 'A_PREPARER',
    "annule" BOOLEAN NOT NULL DEFAULT false,
    "creeAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "demarreAt" TIMESTAMP(3),
    "pretAt" TIMESTAMP(3),
    "remisAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BonPreparation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BonPreparation_poste_statut_idx" ON "BonPreparation"("poste", "statut");

-- CreateIndex
CREATE UNIQUE INDEX "BonPreparation_ticketId_poste_key" ON "BonPreparation"("ticketId", "poste");

-- AddForeignKey
ALTER TABLE "BonPreparation" ADD CONSTRAINT "BonPreparation_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
