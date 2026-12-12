import { useMemo, useState } from 'react';
import { Banknote, CreditCard, Ticket, Trash2 } from 'lucide-react';
import { decomposerRendu, formatEuro, validerPaiements, LIBELLES_PAIEMENT, type ModePaiement, type PaiementSaisi } from '@gustosys/shared';
import { Alerte, Bouton, Modale } from '../../components/ui';
import { SaisieMontant } from '../../components/Pave';

const ICONES: Record<ModePaiement, typeof Banknote> = { ESPECES: Banknote, CB: CreditCard, TITRE_RESTAURANT: Ticket };

/** Encaissement : espèces (rendu de monnaie), CB, titre-restaurant, ou paiement mixte. */
export function ModalePaiement({ totalCents, plafondTrCents, onValider, onFermer, occupe }: { totalCents: number; plafondTrCents: number; onValider: (p: PaiementSaisi[]) => void; onFermer: () => void; occupe?: boolean }) {
  const [paiements, setPaiements] = useState<PaiementSaisi[]>([]);
  const [mode, setMode] = useState<ModePaiement | null>(null);
  const [montant, setMontant] = useState(0);

  const dejaPaye = paiements.reduce((s, p) => s + p.montantCents, 0);
  const trDeja = paiements.filter((p) => p.mode === 'TITRE_RESTAURANT').reduce((s, p) => s + p.montantCents, 0);
  const reste = Math.max(0, totalCents - dejaPaye);
  const verif = useMemo(() => validerPaiements(totalCents, paiements, { plafondTitreRestoCents: plafondTrCents }), [totalCents, paiements, plafondTrCents]);

  const choisir = (m: ModePaiement) => {
    setMode(m);
    setMontant(m === 'TITRE_RESTAURANT' ? Math.min(reste, plafondTrCents - trDeja) : reste);
  };
  const ajouter = () => {
    if (!mode || montant <= 0) return;
    const suivants = [...paiements, { mode, montantCents: montant }];
    setPaiements(suivants);
    setMode(null);
    const v = validerPaiements(totalCents, suivants, { plafondTitreRestoCents: plafondTrCents });
    if (v.ok && mode !== 'ESPECES') onValider(suivants);
  };
  const raccourcisEspeces = [reste, Math.ceil(reste / 500) * 500, Math.ceil(reste / 1000) * 1000, Math.ceil(reste / 2000) * 2000, 5000]
    .filter((v, i, a) => v >= reste && a.indexOf(v) === i)
    .slice(0, 4);
  const erreurSaisie =
    mode === 'TITRE_RESTAURANT' && trDeja + montant > plafondTrCents ? `Plafond titre-restaurant : ${formatEuro(plafondTrCents)}` :
    mode === 'TITRE_RESTAURANT' && montant > reste ? 'Le titre-restaurant ne rend pas la monnaie' :
    mode === 'CB' && montant > reste ? 'La CB ne peut pas dépasser le reste dû' : null;

  return (
    <Modale titre={`Encaissement — ${formatEuro(totalCents)}`} onFermer={onFermer} large>
      <div className="grid gap-5 md:grid-cols-2">
        <div className="space-y-3">
          <div className="carte p-4">
            <div className="flex justify-between text-lg"><span>Total</span><span className="chiffre font-bold">{formatEuro(totalCents)}</span></div>
            {paiements.map((p, i) => (
              <div key={i} className="mt-2 flex items-center justify-between">
                <span>{LIBELLES_PAIEMENT[p.mode]}</span>
                <span className="flex items-center gap-2">
                  <span className="chiffre font-semibold">{formatEuro(p.montantCents)}</span>
                  <Bouton variante="fantome" aria-label="Retirer ce paiement" onClick={() => setPaiements((l) => l.filter((_, k) => k !== i))}><Trash2 className="h-5 w-5" /></Bouton>
                </span>
              </div>
            ))}
            <div className="mt-3 flex justify-between border-t border-slate-200 pt-3 text-2xl font-extrabold dark:border-slate-700">
              <span>{verif.renduCents > 0 ? 'À rendre' : 'Reste dû'}</span>
              <span className={`chiffre ${verif.renduCents > 0 ? 'text-emerald-600' : reste > 0 ? 'text-marque-700' : 'text-emerald-600'}`}>{formatEuro(verif.renduCents > 0 ? verif.renduCents : reste)}</span>
            </div>
            {verif.renduCents > 0 && (
              <div className="mt-2 flex flex-wrap gap-1 text-xs">
                {decomposerRendu(verif.renduCents).map((c) => (
                  <span key={c.coupureCents} className="rounded-lg bg-emerald-100 px-2 py-1 font-semibold text-emerald-900 dark:bg-emerald-900 dark:text-emerald-100">{c.nombre} × {formatEuro(c.coupureCents)}</span>
                ))}
              </div>
            )}
          </div>
          {reste > 0 && (
            <div className="grid grid-cols-3 gap-2">
              {(['ESPECES', 'CB', 'TITRE_RESTAURANT'] as ModePaiement[]).map((m) => {
                const I = ICONES[m];
                const desactive = m === 'TITRE_RESTAURANT' && trDeja >= plafondTrCents;
                return (
                  <button key={m} type="button" disabled={desactive} onClick={() => choisir(m)} className={`flex min-h-20 flex-col items-center justify-center gap-1 rounded-2xl font-bold ring-2 disabled:opacity-40 ${mode === m ? 'bg-marque-700 text-white ring-marque-700' : 'ring-slate-200 dark:ring-slate-700'}`}>
                    <I className="h-7 w-7" />
                    <span className="text-sm">{m === 'TITRE_RESTAURANT' ? 'Titre-resto' : LIBELLES_PAIEMENT[m]}</span>
                  </button>
                );
              })}
            </div>
          )}
          {verif.erreurs.length > 0 && paiements.length > 0 && reste === 0 && <Alerte>{verif.erreurs.join(' · ')}</Alerte>}
          {(verif.ok || totalCents === 0) && (
            <Bouton variante="succes" grand className="w-full" disabled={occupe} onClick={() => onValider(paiements)}>
              {occupe ? 'Enregistrement…' : 'Valider le paiement'}
            </Bouton>
          )}
        </div>
        <div>
          {mode ? (
            <div className="space-y-2">
              <h3 className="font-bold">{LIBELLES_PAIEMENT[mode]} : montant {mode === 'ESPECES' ? 'reçu' : ''}</h3>
              <SaisieMontant cents={montant} onChange={setMontant} raccourcis={mode === 'ESPECES' ? raccourcisEspeces : [reste]} onValider={erreurSaisie ? undefined : ajouter} libelleValider={mode === 'ESPECES' && montant > reste ? `Ajouter (rendu ${formatEuro(montant - reste)})` : 'Ajouter'} />
              {erreurSaisie && <Alerte>{erreurSaisie}</Alerte>}
            </div>
          ) : (
            <div className="flex h-full min-h-40 items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 p-6 text-center text-slate-500 dark:border-slate-700">
              {reste > 0 ? 'Choisissez un mode de paiement. Pour un paiement mixte, ajoutez plusieurs paiements successivement (ex. 10 € en titre-restaurant puis le reste en CB).' : 'Montant couvert : validez le paiement.'}
            </div>
          )}
        </div>
      </div>
    </Modale>
  );
}
