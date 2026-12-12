import { PrismaClient } from '@prisma/client';
import './config';

/** Modèles soumis à l'exigence d'inaltérabilité (art. 286 I 3° bis du CGI). */
const INALTERABLES = new Set(['Ticket', 'LigneTicket', 'Paiement', 'TicketTva', 'Cloture', 'JournalAudit', 'ArchiveExport', 'MouvementStock', 'HistoriquePrix']);
const OPERATIONS_INTERDITES = new Set(['update', 'updateMany', 'upsert', 'delete', 'deleteMany', 'updateManyAndReturn']);

const base = new PrismaClient();

/**
 * Client Prisma protégé : toute tentative de modification ou de suppression
 * d'une donnée fiscale lève une erreur, quel que soit le code appelant.
 */
export const prisma = base.$extends({
  name: 'inalterabilite',
  query: {
    $allModels: {
      async $allOperations({ model, operation, args, query }) {
        if (model && INALTERABLES.has(model) && OPERATIONS_INTERDITES.has(operation)) {
          throw new Error(`INALTERABLE : l'opération « ${operation} » est interdite sur ${model}`);
        }
        return query(args);
      },
    },
  },
});

export type Db = typeof prisma;
export type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

/** Accès brut réservé aux scripts de seed / tests de réinitialisation. */
export const prismaBrut = base;
