import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Receipt } from 'lucide-react';
import { aPermission } from '@gustosys/shared';
import { PinPad } from '../../components/PinPad';
import { messageErreur } from '../../lib/api';
import { useSession } from '../../lib/session';

export function Connexion() {
  const { connexion } = useSession();
  const navigate = useNavigate();
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);

  const valider = useCallback(async (pin: string) => {
    setOccupe(true);
    setErreur(null);
    try {
      const u = await connexion(pin);
      navigate(aPermission(u.role, 'caisse') ? '/caisse' : '/tableau-de-bord', { replace: true });
    } catch (e) {
      setErreur(messageErreur(e));
    } finally {
      setOccupe(false);
    }
  }, [connexion, navigate]);

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-gradient-to-br from-marque-800 to-slate-950 p-4">
      <div className="w-full max-w-sm rounded-3xl bg-white p-8 shadow-2xl dark:bg-slate-900">
        <div className="mb-6 flex flex-col items-center gap-2">
          <Receipt className="h-12 w-12 text-marque-700" aria-hidden />
          <h1 className="text-3xl font-extrabold tracking-tight">GustoSys</h1>
          <p className="text-slate-500 dark:text-slate-400">Saisissez votre code PIN</p>
        </div>
        <PinPad onComplet={valider} erreur={erreur} occupe={occupe} />
      </div>
    </div>
  );
}
