import { useCallback, useState } from 'react';
import type { Permission } from '@gustosys/shared';
import { api, messageErreur } from '../lib/api';
import { Modale } from './ui';
import { PinPad } from './PinPad';

/** Demande le PIN d'un responsable et renvoie un jeton de validation de 5 minutes. */
export function ValidationResponsable({ permission, raison, onValide, onFermer }: { permission: Permission; raison: string; onValide: (jeton: string, nom: string) => void; onFermer: () => void }) {
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  const valider = useCallback(async (pin: string) => {
    setOccupe(true);
    try {
      const r = await api<{ jetonValidation: string; valideur: { nom: string } }>('/auth/valider', { corps: { pin, permission } });
      onValide(r.jetonValidation, r.valideur.nom);
    } catch (e) {
      setErreur(messageErreur(e));
    } finally {
      setOccupe(false);
    }
  }, [permission, onValide]);
  return (
    <Modale titre="Validation par un responsable" onFermer={onFermer}>
      <p className="mb-4 text-center text-slate-600 dark:text-slate-300">{raison}</p>
      <PinPad onComplet={valider} erreur={erreur} occupe={occupe} />
    </Modale>
  );
}
