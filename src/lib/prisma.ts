import { PrismaClient } from "@prisma/client";

/**
 * Client Prisma unique (singleton).
 * En dev, le hot-reload de Next.js recrée les modules : on garde l'instance
 * sur `globalThis` pour ne pas épuiser les connexions PostgreSQL.
 */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
