import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Bell, BarChart3, Boxes, Calculator, LogOut, Moon, Settings, ShoppingCart, Sun, Wallet, Wifi, WifiOff, RefreshCw, Lock, Pizza, Sandwich } from 'lucide-react';
import { LIBELLES_ROLE, type Permission } from '@gustosys/shared';
import { useSession } from '../lib/session';
import { useTheme } from '../lib/theme';
import { api } from '../lib/api';
import { synchroniser, useReseau, useSynchronisationAuto } from '../lib/horsLigne';

const NAV: { chemin: string; libelle: string; icone: typeof ShoppingCart; permission: Permission }[] = [
  { chemin: '/caisse', libelle: 'Caisse', icone: ShoppingCart, permission: 'caisse' },
  { chemin: '/preparation/pizza', libelle: 'Pizzaiolo', icone: Pizza, permission: 'preparation' },
  { chemin: '/preparation/sandwich', libelle: 'Sandwichs', icone: Sandwich, permission: 'preparation' },
  { chemin: '/cloture', libelle: 'Clôture', icone: Lock, permission: 'cloture' },
  { chemin: '/stock', libelle: 'Stock', icone: Boxes, permission: 'stockLecture' },
  { chemin: '/charges', libelle: 'Charges', icone: Wallet, permission: 'charges' },
  { chemin: '/marges', libelle: 'Marges', icone: Calculator, permission: 'statistiques' },
  { chemin: '/tableau-de-bord', libelle: 'Tableau de bord', icone: BarChart3, permission: 'statistiques' },
  { chemin: '/admin', libelle: 'Administration', icone: Settings, permission: 'catalogue' },
];

export function Layout() {
  const { utilisateur, deconnexion, peut } = useSession();
  const { sombre, basculer } = useTheme();
  const reseau = useReseau();
  const navigate = useNavigate();
  const [nbAlertes, setNbAlertes] = useState(0);
  useSynchronisationAuto(!!utilisateur);

  const voitStock = peut('stockLecture');
  useEffect(() => {
    if (!voitStock) return;
    let actif = true;
    const charger = () =>
      api<{ total: number }>('/stock/alertes')
        .then((a) => actif && setNbAlertes(a.total))
        .catch(() => undefined);
    charger();
    const t = setInterval(charger, 60_000);
    const surStock = () => charger();
    window.addEventListener('gusto:stock-modifie', surStock);
    return () => {
      actif = false;
      clearInterval(t);
      window.removeEventListener('gusto:stock-modifie', surStock);
    };
  }, [voitStock]);

  // Avertissement non bloquant quand l'imprimante réseau est injoignable (repli sur le navigateur).
  const [alerteImprimante, setAlerteImprimante] = useState<string | null>(null);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const surErreur = (e: Event) => {
      setAlerteImprimante((e as CustomEvent<string>).detail);
      clearTimeout(t);
      t = setTimeout(() => setAlerteImprimante(null), 8000);
    };
    window.addEventListener('gusto:imprimante-erreur', surErreur);
    return () => window.removeEventListener('gusto:imprimante-erreur', surErreur);
  }, []);

  return (
    <div className="flex min-h-[100dvh] flex-col">
      {alerteImprimante && (
        <div role="alert" className="fixed inset-x-2 bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-[60] rounded-2xl bg-amber-400 p-3 text-sm font-semibold text-slate-950 shadow-xl sm:left-auto sm:w-96" onClick={() => setAlerteImprimante(null)}>
          {alerteImprimante}
        </div>
      )}
      <header className="sticky top-0 z-40 flex items-center gap-2 pt-[env(safe-area-inset-top)] border-b border-slate-200 bg-white/95 px-2 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 print:hidden">
        <div className="flex items-center gap-2 px-1 py-0.5 font-extrabold text-marque-700 dark:text-marque-500">
          <img src="/logo-gusto-128.webp" alt="Gusto Nantua" width={40} height={40} className="h-10 w-10 shrink-0 rounded-full" />
          <span className="hidden text-lg lg:inline">GustoSys</span>
        </div>
        <nav className="flex flex-1 gap-1 overflow-x-auto py-1" aria-label="Navigation principale">
          {NAV.filter((n) => peut(n.permission)).map((n) => (
            <NavLink
              key={n.chemin}
              to={n.chemin}
              title={n.libelle}
              className={({ isActive }) =>
                `flex min-h-tactile min-w-[3.5rem] shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl px-2 text-xs font-semibold ${isActive ? 'bg-marque-700 text-white' : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'}`
              }
            >
              <n.icone className="h-5 w-5" aria-hidden />
              <span className="hidden sm:inline">{n.libelle}</span>
            </NavLink>
          ))}
        </nav>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => synchroniser()}
            title={reseau.enLigne ? 'En ligne' : 'Hors ligne : les ventes sont enregistrées sur la tablette'}
            className={`flex min-h-tactile items-center gap-1 rounded-xl px-2 text-sm font-bold ${reseau.enLigne ? 'text-emerald-700 dark:text-emerald-400' : 'bg-amber-400 text-slate-950'}`}
          >
            {reseau.synchro ? <RefreshCw className="h-5 w-5 animate-spin" /> : reseau.enLigne ? <Wifi className="h-5 w-5" /> : <WifiOff className="h-5 w-5" />}
            {reseau.file.length > 0 && <span>{reseau.file.length} à envoyer</span>}
            {!reseau.enLigne && reseau.file.length === 0 && <span className="hidden sm:inline">Hors ligne</span>}
          </button>
          {voitStock && (
          <button type="button" onClick={() => navigate('/stock?onglet=alertes')} className="relative flex min-h-tactile min-w-tactile items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800" aria-label={`${nbAlertes} alertes de stock`}>
            <Bell className="h-6 w-6" />
            {nbAlertes > 0 && <span className="absolute right-1 top-1 min-w-5 rounded-full bg-red-600 px-1 text-center text-xs font-bold text-white">{nbAlertes}</span>}
          </button>
          )}
          <button type="button" onClick={basculer} className="flex min-h-tactile min-w-tactile items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800" aria-label={sombre ? 'Passer en mode clair' : 'Passer en mode sombre'}>
            {sombre ? <Sun className="h-6 w-6" /> : <Moon className="h-6 w-6" />}
          </button>
          <div className="hidden px-2 text-right text-sm leading-tight sm:block">
            <div className="font-bold">{utilisateur?.nom}</div>
            <div className="text-xs text-slate-500">{utilisateur ? LIBELLES_ROLE[utilisateur.role] : ''}</div>
          </div>
          <button type="button" onClick={deconnexion} className="flex min-h-tactile min-w-tactile items-center justify-center rounded-xl text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950" aria-label="Se déconnecter">
            <LogOut className="h-6 w-6" />
          </button>
        </div>
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
    </div>
  );
}
