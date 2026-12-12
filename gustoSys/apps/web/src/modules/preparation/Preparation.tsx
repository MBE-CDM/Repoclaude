import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { Bike, Check, ChefHat, Clock, MessageSquareWarning, Pizza, Sandwich, ShoppingBag, Undo2, UtensilsCrossed, Volume2, VolumeX } from 'lucide-react';
import {
  LIBELLES_POSTE, LIBELLES_STATUT_BON, POSTES, SLUG_POSTE, niveauAttente, posteDepuisSlug, statutPrecedent, statutSuivant,
  type ArticlePreparation, type Poste, type StatutBon,
} from '@gustosys/shared';
import { api, messageErreur } from '../../lib/api';

interface Bon {
  id: number;
  ticketId: number;
  poste: Poste;
  numeroJour: number;
  modeConso: 'SUR_PLACE' | 'EMPORTER' | 'LIVRAISON';
  serveurNom: string;
  articles: ArticlePreparation[];
  statut: StatutBon;
  annule: boolean;
  creeAt: string;
  pretAt: string | null;
  remisAt: string | null;
}
interface Reponse { actifs: Bon[]; remis: Bon[]; maintenant: string }

const CLE_POSTE = 'gusto:poste-preparation';
const CLE_SON = 'gusto:son-preparation';
const INTERVALLE_MS = 4000;

const ICONE_POSTE: Record<Poste, typeof Pizza> = { PIZZA: Pizza, SANDWICH: Sandwich };
const MODE: Record<Bon['modeConso'], { libelle: string; icone: typeof Bike; classe: string }> = {
  SUR_PLACE: { libelle: 'Sur place', icone: UtensilsCrossed, classe: 'bg-sky-100 text-sky-900 dark:bg-sky-900/60 dark:text-sky-100' },
  EMPORTER: { libelle: 'À emporter', icone: ShoppingBag, classe: 'bg-violet-100 text-violet-900 dark:bg-violet-900/60 dark:text-violet-100' },
  LIVRAISON: { libelle: 'Livraison', icone: Bike, classe: 'bg-fuchsia-100 text-fuchsia-900 dark:bg-fuchsia-900/60 dark:text-fuchsia-100' },
};
const ACTION: Record<StatutBon, string> = { A_PREPARER: 'Commencer', EN_COURS: 'Prête', PRET: 'Remise au client', REMIS: '' };

/** /preparation : renvoie vers le dernier poste utilisé sur cet appareil. */
export function RedirectionPoste() {
  const memo = posteDepuisSlug(localStorage.getItem(CLE_POSTE) ?? undefined);
  return <Navigate to={`/preparation/${SLUG_POSTE[memo ?? 'PIZZA']}`} replace />;
}

/** Bip court généré (aucun fichier son) ; iOS exige un premier toucher pour l'autoriser. */
function useSon() {
  const ctx = useRef<AudioContext | null>(null);
  const [actif, setActif] = useState(() => localStorage.getItem(CLE_SON) !== 'non');
  const [debloque, setDebloque] = useState(false);
  const debloquer = useCallback(() => {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx.current ??= new AC();
    void ctx.current.resume().then(() => setDebloque(true));
  }, []);
  const bip = useCallback(() => {
    const c = ctx.current;
    if (!actif || !c || c.state !== 'running') return;
    [0, 0.22].forEach((decalage, i) => {
      const o = c.createOscillator();
      const g = c.createGain();
      o.frequency.value = i ? 1175 : 880;
      g.gain.setValueAtTime(0.0001, c.currentTime + decalage);
      g.gain.exponentialRampToValueAtTime(0.35, c.currentTime + decalage + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + decalage + 0.18);
      o.connect(g).connect(c.destination);
      o.start(c.currentTime + decalage);
      o.stop(c.currentTime + decalage + 0.2);
    });
  }, [actif]);
  const basculer = () => {
    debloquer();
    setActif((a) => {
      localStorage.setItem(CLE_SON, a ? 'non' : 'oui');
      return !a;
    });
  };
  return { actif, debloque, debloquer, bip, basculer };
}

/** Garde l'écran allumé tant que la page est visible (tablette en cuisine). */
function useEcranAllume() {
  useEffect(() => {
    const wl = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock;
    if (!wl) return;
    let verrou: { release: () => Promise<void> } | null = null;
    const demander = () => {
      if (document.visibilityState === 'visible') wl.request('screen').then((v) => (verrou = v)).catch(() => undefined);
    };
    demander();
    document.addEventListener('visibilitychange', demander);
    return () => {
      document.removeEventListener('visibilitychange', demander);
      void verrou?.release().catch(() => undefined);
    };
  }, []);
}

export default function Preparation() {
  const { poste: slug } = useParams();
  const poste = posteDepuisSlug(slug);
  if (!poste) return <RedirectionPoste />;
  return <EcranPoste key={poste} poste={poste} />;
}

function EcranPoste({ poste }: { poste: Poste }) {
  const [donnees, setDonnees] = useState<Reponse | null>(null);
  const [horsLigne, setHorsLigne] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [nouveaux, setNouveaux] = useState<Set<number>>(new Set());
  const [ecart, setEcart] = useState(0); // horloge serveur − horloge locale
  const [, setTic] = useState(0);
  const connus = useRef<Set<number> | null>(null);
  const enCours = useRef(new Set<number>());
  const son = useSon();
  // Référence stable : le chargement périodique ne doit pas être recréé à chaque rendu.
  const bipRef = useRef(son.bip);
  bipRef.current = son.bip;
  const donneesRef = useRef<Reponse | null>(null);
  useEcranAllume();

  useEffect(() => localStorage.setItem(CLE_POSTE, SLUG_POSTE[poste]), [poste]);

  const charger = useCallback(async (signal?: AbortSignal) => {
    try {
      const r = await api<Reponse>(`/preparation/${SLUG_POSTE[poste]}`, { signal });
      setEcart(new Date(r.maintenant).getTime() - Date.now());
      const ids = new Set(r.actifs.map((b) => b.id));
      if (connus.current) {
        const arrivees = r.actifs.filter((b) => !connus.current!.has(b.id) && b.statut === 'A_PREPARER').map((b) => b.id);
        const annulees = r.actifs.some((b) => b.annule && !donneesRef.current?.actifs.find((x) => x.id === b.id)?.annule);
        if (arrivees.length || annulees) bipRef.current();
        if (arrivees.length) {
          setNouveaux((n) => new Set([...n, ...arrivees]));
          setTimeout(() => setNouveaux((n) => new Set([...n].filter((x) => !arrivees.includes(x)))), 12_000);
        }
      }
      connus.current = ids;
      setDonnees(r);
      setHorsLigne(false);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setHorsLigne(true);
    }
  }, [poste]);
  donneesRef.current = donnees;

  useEffect(() => {
    const ctrl = new AbortController();
    void charger(ctrl.signal);
    const t = setInterval(() => document.visibilityState === 'visible' && void charger(ctrl.signal), INTERVALLE_MS);
    const tic = setInterval(() => setTic((x) => x + 1), 15_000);
    const auRetour = () => document.visibilityState === 'visible' && void charger(ctrl.signal);
    document.addEventListener('visibilitychange', auRetour);
    return () => {
      ctrl.abort();
      clearInterval(t);
      clearInterval(tic);
      document.removeEventListener('visibilitychange', auRetour);
    };
  }, [charger]);

  const changer = async (bon: Bon, vers: StatutBon) => {
    if (enCours.current.has(bon.id)) return;
    enCours.current.add(bon.id);
    son.debloquer();
    // Mise à jour immédiate de l'écran ; la réponse du serveur fait foi.
    setDonnees((d) => d && appliquer(d, bon.id, vers));
    try {
      await api(`/preparation/bons/${bon.id}/statut`, { corps: { de: bon.statut, vers } });
      setErreur(null);
    } catch (e) {
      setErreur(messageErreur(e));
    } finally {
      enCours.current.delete(bon.id);
      void charger();
    }
  };

  const maintenant = Date.now() + ecart;
  const actifs = donnees?.actifs ?? [];
  const compte = useMemo(() => ({
    aPreparer: actifs.filter((b) => !b.annule && b.statut === 'A_PREPARER').length,
    enCours: actifs.filter((b) => !b.annule && b.statut === 'EN_COURS').length,
    prets: actifs.filter((b) => !b.annule && b.statut === 'PRET').length,
  }), [actifs]);
  const Icone = ICONE_POSTE[poste];
  const autre = POSTES.find((p) => p !== poste)!;

  return (
    <div className="flex min-h-[calc(100dvh-57px-env(safe-area-inset-top))] flex-col bg-slate-100 dark:bg-slate-950" onPointerDown={son.debloquer}>
      <div className="sticky top-[calc(57px+env(safe-area-inset-top))] z-30 flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white/95 px-3 py-2 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <h1 className="flex items-center gap-2 text-xl font-extrabold sm:text-2xl">
          <Icone className="h-7 w-7 text-marque-600" aria-hidden /> {LIBELLES_POSTE[poste]}
        </h1>
        <div className="flex gap-1 text-sm font-bold">
          <span className="rounded-lg bg-slate-200 px-2 py-1 dark:bg-slate-800">{compte.aPreparer} à faire</span>
          <span className="rounded-lg bg-amber-200 px-2 py-1 text-amber-950">{compte.enCours} en cours</span>
          <span className="rounded-lg bg-emerald-200 px-2 py-1 text-emerald-950">{compte.prets} prête{compte.prets > 1 ? 's' : ''}</span>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <button type="button" onClick={son.basculer} aria-pressed={son.actif}
            className={`inline-flex min-h-tactile items-center gap-1 whitespace-nowrap rounded-xl px-3 text-sm font-semibold ring-1 ${son.actif && son.debloque ? 'bg-white ring-slate-300 dark:bg-slate-800 dark:ring-slate-700' : 'bg-amber-100 text-amber-950 ring-amber-300'}`}>
            {son.actif ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
            {!son.actif ? 'Son coupé' : son.debloque ? 'Son' : 'Activer le son'}
          </button>
          <Link to={`/preparation/${SLUG_POSTE[autre]}`} aria-label={`Écran ${LIBELLES_POSTE[autre]}`} className="inline-flex min-h-tactile min-w-tactile items-center justify-center gap-1 whitespace-nowrap rounded-xl bg-white px-3 text-sm font-semibold ring-1 ring-slate-300 dark:bg-slate-800 dark:ring-slate-700">
            {(() => { const A = ICONE_POSTE[autre]; return <A className="h-5 w-5" aria-hidden />; })()} <span className="hidden sm:inline">{LIBELLES_POSTE[autre]}</span>
          </Link>
        </div>
      </div>

      {horsLigne && <div role="status" className="bg-amber-400 px-3 py-2 text-sm font-bold text-slate-950">Connexion perdue : l’écran n’est plus mis à jour. Nouvelle tentative toutes les 4 secondes…</div>}
      {erreur && <div role="alert" className="bg-red-600 px-3 py-2 text-sm font-bold text-white" onClick={() => setErreur(null)}>{erreur}</div>}

      <main className="flex-1 p-3">
        {!donnees ? (
          <p className="p-8 text-center text-slate-500">Chargement des commandes…</p>
        ) : actifs.length === 0 ? (
          <div className="flex flex-col items-center gap-3 p-12 text-center text-slate-500">
            <ChefHat className="h-16 w-16" aria-hidden />
            <p className="text-xl font-semibold">Aucune commande en attente</p>
            <p className="text-sm">Les nouvelles commandes apparaissent ici dès leur encaissement, avec un signal sonore.</p>
          </div>
        ) : (
          <ul className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,18rem),1fr))]">
            {actifs.map((b) => (
              <CarteBon key={b.id} bon={b} maintenant={maintenant} nouveau={nouveaux.has(b.id)} onChanger={(v) => changer(b, v)} />
            ))}
          </ul>
        )}
      </main>

      {donnees && donnees.remis.length > 0 && (
        <footer className="border-t border-slate-200 bg-white px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] dark:border-slate-800 dark:bg-slate-900">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Remises récemment — toucher pour rappeler</p>
          <div className="flex gap-2 overflow-x-auto">
            {donnees.remis.map((b) => (
              <button key={b.id} type="button" disabled={b.annule} onClick={() => changer(b, 'PRET')}
                className="inline-flex min-h-tactile shrink-0 items-center gap-1 rounded-xl bg-slate-100 px-3 font-bold disabled:opacity-50 dark:bg-slate-800">
                <Undo2 className="h-4 w-4" aria-hidden /> N° {b.numeroJour}{b.annule ? ' (annulée)' : ''}
              </button>
            ))}
          </div>
        </footer>
      )}
    </div>
  );
}

function appliquer(d: Reponse, id: number, vers: StatutBon): Reponse {
  const bon = [...d.actifs, ...d.remis].find((b) => b.id === id);
  if (!bon) return d;
  const maj = { ...bon, statut: vers, remisAt: vers === 'REMIS' ? new Date().toISOString() : null };
  const actifs = d.actifs.filter((b) => b.id !== id);
  const remis = d.remis.filter((b) => b.id !== id);
  if (vers === 'REMIS') remis.unshift(maj);
  else actifs.push(maj);
  actifs.sort((a, b) => a.creeAt.localeCompare(b.creeAt));
  return { ...d, actifs, remis };
}

function CarteBon({ bon, maintenant, nouveau, onChanger }: { bon: Bon; maintenant: number; nouveau: boolean; onChanger: (vers: StatutBon) => void }) {
  const minutes = Math.max(0, Math.floor((maintenant - new Date(bon.creeAt).getTime()) / 60_000));
  const niveau = niveauAttente(minutes);
  const mode = MODE[bon.modeConso];
  const ModeIcone = mode.icone;
  const suivant = statutSuivant(bon.statut);
  const precedent = statutPrecedent(bon.statut);
  const fond = bon.annule
    ? 'ring-4 ring-red-600 bg-red-50 dark:bg-red-950/40'
    : bon.statut === 'PRET'
      ? 'ring-4 ring-emerald-500 bg-emerald-50 dark:bg-emerald-950/40'
      : bon.statut === 'EN_COURS'
        ? 'ring-4 ring-amber-400 bg-white dark:bg-slate-900'
        : 'ring-1 ring-slate-300 bg-white dark:bg-slate-900 dark:ring-slate-700';
  const chrono = niveau === 'retard' ? 'bg-red-600 text-white' : niveau === 'attention' ? 'bg-amber-400 text-slate-950' : 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-100';

  return (
    <li className={`flex flex-col overflow-hidden rounded-2xl shadow-sm ${fond} ${nouveau ? 'animate-pulse' : ''}`} aria-label={`Commande numéro ${bon.numeroJour}, ${LIBELLES_STATUT_BON[bon.statut]}`}>
      <div className="flex items-start gap-2 p-3 pb-2">
        <div className="min-w-0 flex-1">
          <p className="chiffre text-3xl font-black leading-none">N° {bon.numeroJour}</p>
          <p className="mt-1 truncate text-xs text-slate-500">{bon.serveurNom} · {LIBELLES_STATUT_BON[bon.statut]}</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-sm font-bold ${mode.classe}`}><ModeIcone className="h-4 w-4" aria-hidden />{mode.libelle}</span>
          {bon.statut !== 'PRET' && <span className={`chiffre inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-sm font-bold ${chrono}`}><Clock className="h-4 w-4" aria-hidden />{minutes} min</span>}
        </div>
      </div>

      {bon.annule && <p className="mx-3 mb-2 rounded-lg bg-red-600 px-2 py-1 text-center font-black uppercase tracking-wide text-white">Annulée en caisse — ne pas préparer</p>}

      <ul className={`flex-1 space-y-2 px-3 pb-3 ${bon.annule ? 'line-through opacity-60' : ''}`}>
        {bon.articles.map((a, i) => (
          <li key={i} className="border-t border-slate-200 pt-2 first:border-0 first:pt-0 dark:border-slate-700">
            <p className="text-xl font-extrabold leading-tight"><span className="chiffre text-marque-700 dark:text-marque-500">{a.quantite}×</span> {a.libelle}</p>
            {a.formule && <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{a.formule}</p>}
            {a.details.length > 0 && <p className="text-base font-semibold text-slate-700 dark:text-slate-300">{a.details.join(' · ')}</p>}
            {a.commentaire && (
              <p className="mt-1 flex items-start gap-1 rounded-lg bg-yellow-200 px-2 py-1 font-bold text-yellow-950">
                <MessageSquareWarning className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> {a.commentaire}
              </p>
            )}
          </li>
        ))}
      </ul>

      <div className="flex gap-2 border-t border-slate-200 p-2 dark:border-slate-700">
        {!bon.annule && precedent && (
          <button type="button" onClick={() => onChanger(precedent)} aria-label={`Revenir à « ${LIBELLES_STATUT_BON[precedent]} »`}
            className="inline-flex min-h-tactile min-w-tactile items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800">
            <Undo2 className="h-5 w-5" aria-hidden />
          </button>
        )}
        {bon.annule ? (
          <button type="button" onClick={() => onChanger('REMIS')} className="min-h-16 flex-1 rounded-xl bg-red-600 text-lg font-bold text-white">Vu</button>
        ) : suivant && (
          <button type="button" onClick={() => onChanger(suivant)}
            className={`inline-flex min-h-16 flex-1 items-center justify-center gap-2 rounded-xl text-lg font-bold text-white ${bon.statut === 'A_PREPARER' ? 'bg-slate-900 dark:bg-slate-700' : bon.statut === 'EN_COURS' ? 'bg-emerald-600' : 'bg-sky-700'}`}>
            {bon.statut === 'EN_COURS' && <Check className="h-6 w-6" aria-hidden />}{ACTION[bon.statut]}
          </button>
        )}
      </div>
    </li>
  );
}
