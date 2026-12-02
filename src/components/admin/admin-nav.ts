import {
  LayoutDashboard,
  Package,
  FolderTree,
  TicketPercent,
  ShoppingBag,
  Users,
  ShieldCheck,
  Settings,
  type LucideIcon,
} from "lucide-react";

import { type Permission } from "@/lib/auth/permissions";

/** Entrées de la barre latérale, filtrées selon les permissions du rôle. */
export const ADMIN_NAV: { href: string; label: string; icon: LucideIcon; permission: Permission }[] = [
  { href: "/admin", label: "Tableau de bord", icon: LayoutDashboard, permission: "dashboard:view" },
  { href: "/admin/commandes", label: "Commandes", icon: ShoppingBag, permission: "orders:manage" },
  { href: "/admin/produits", label: "Produits", icon: Package, permission: "products:manage" },
  { href: "/admin/categories", label: "Catégories", icon: FolderTree, permission: "categories:manage" },
  { href: "/admin/promotions", label: "Promotions", icon: TicketPercent, permission: "promotions:manage" },
  { href: "/admin/clients", label: "Clients", icon: Users, permission: "customers:view" },
  { href: "/admin/utilisateurs", label: "Équipe", icon: ShieldCheck, permission: "users:manage" },
  { href: "/admin/parametres", label: "Paramètres", icon: Settings, permission: "settings:manage" },
];
