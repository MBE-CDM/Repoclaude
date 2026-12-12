import { moisParis } from '@gustosys/shared';
import type { Tx } from '../../db';
import { HttpError } from '../../lib/erreurs';
import { cloturerPeriode } from './service';

export async function cloturePeriodeManuelle(tx: Tx, type: 'MOIS' | 'ANNEE', periode: string, uid: number) {
  const courant = type === 'MOIS' ? moisParis() : moisParis().slice(0, 4);
  if ((type === 'MOIS' && periode.length !== 7) || (type === 'ANNEE' && periode.length !== 4)) throw new HttpError(400, 'Période invalide');
  if (periode >= courant) throw new HttpError(400, 'Seule une période révolue peut être clôturée');
  const ouverte = await tx.sessionCaisse.findFirst({ where: { fermeAt: null, dateJour: { startsWith: periode } } });
  if (ouverte) throw new HttpError(409, 'Une caisse de cette période est encore ouverte : faites d’abord le Z');
  return cloturerPeriode(tx, type, periode, uid);
}
