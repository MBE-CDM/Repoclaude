-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CARTE', 'LIVRAISON');

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "giftPackaging" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "paymentMethod" "PaymentMethod" NOT NULL DEFAULT 'CARTE';

-- AlterTable
ALTER TABLE "Setting" ADD COLUMN     "cashOnDelivery" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "freeShippingMinItems" INTEGER NOT NULL DEFAULT 3,
ALTER COLUMN "freeShippingThreshold" SET DEFAULT 0;

-- CreateTable
CREATE TABLE "NewsletterSubscriber" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NewsletterSubscriber_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "NewsletterSubscriber_email_key" ON "NewsletterSubscriber"("email");

