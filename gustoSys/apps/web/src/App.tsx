import { lazy, Suspense, type ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import type { Permission } from '@gustosys/shared';
import { Layout } from './components/Layout';
import { Chargement } from './components/ui';
import { Connexion } from './modules/auth/Connexion';
import { useSession } from './lib/session';
import { Caisse } from './modules/caisse/Caisse';

const Cloture = lazy(() => import('./modules/cloture/Cloture'));
const Stock = lazy(() => import('./modules/stock/Stock'));
const Charges = lazy(() => import('./modules/charges/Charges'));
const Marges = lazy(() => import('./modules/marges/Marges'));
const TableauDeBord = lazy(() => import('./modules/dashboard/TableauDeBord'));
const Admin = lazy(() => import('./modules/admin/Admin'));
const Preparation = lazy(() => import('./modules/preparation/Preparation'));
const RedirectionPoste = lazy(() => import('./modules/preparation/Preparation').then((m) => ({ default: m.RedirectionPoste })));

function Protege({ permission, children }: { permission: Permission; children: ReactNode }) {
  const { peut } = useSession();
  if (!peut(permission)) return <Navigate to="/" replace />;
  return <Suspense fallback={<Chargement />}>{children}</Suspense>;
}

export function App() {
  const { utilisateur, peut } = useSession();
  if (!utilisateur) {
    return (
      <Routes>
        <Route path="*" element={<Connexion />} />
      </Routes>
    );
  }
  const accueil = peut('caisse') ? '/caisse' : peut('statistiques') ? '/tableau-de-bord' : '/preparation';
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/caisse" element={<Protege permission="caisse"><Caisse /></Protege>} />
        <Route path="/cloture" element={<Protege permission="cloture"><Cloture /></Protege>} />
        <Route path="/stock" element={<Protege permission="stockLecture"><Stock /></Protege>} />
        <Route path="/charges" element={<Protege permission="charges"><Charges /></Protege>} />
        <Route path="/marges" element={<Protege permission="statistiques"><Marges /></Protege>} />
        <Route path="/tableau-de-bord" element={<Protege permission="statistiques"><TableauDeBord /></Protege>} />
        <Route path="/preparation" element={<Protege permission="preparation"><RedirectionPoste /></Protege>} />
        <Route path="/preparation/:poste" element={<Protege permission="preparation"><Preparation /></Protege>} />
        <Route path="/admin/*" element={<Protege permission="catalogue"><Admin /></Protege>} />
        <Route path="*" element={<Navigate to={accueil} replace />} />
      </Route>
    </Routes>
  );
}
