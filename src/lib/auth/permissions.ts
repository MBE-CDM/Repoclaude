/**
 * Rôles et permissions — module « edge-safe » (aucune dépendance Node/Prisma),
 * utilisable à la fois dans le middleware et côté serveur.
 *
 *   ADMIN   : tout
 *   MANAGER : produits, catégories, commandes, promotions (+ lecture clients)
 *   CLIENT  : espace /compte uniquement
 */
export type AppRole = "ADMIN" | "MANAGER" | "CLIENT";

export type Permission =
  | "dashboard:view"
  | "products:manage"
  | "categories:manage"
  | "promotions:manage"
  | "orders:manage"
  | "customers:view"
  | "customers:manage" // activer/désactiver un compte
  | "users:manage" // comptes du personnel (ADMIN / MANAGER)
  | "settings:manage";

const PERMISSIONS: Record<AppRole, readonly Permission[]> = {
  ADMIN: [
    "dashboard:view",
    "products:manage",
    "categories:manage",
    "promotions:manage",
    "orders:manage",
    "customers:view",
    "customers:manage",
    "users:manage",
    "settings:manage",
  ],
  MANAGER: [
    "dashboard:view",
    "products:manage",
    "categories:manage",
    "promotions:manage",
    "orders:manage",
    "customers:view",
  ],
  CLIENT: [],
};

export function can(role: AppRole | undefined | null, permission: Permission): boolean {
  return !!role && PERMISSIONS[role].includes(permission);
}

export function isStaff(role: AppRole | undefined | null): role is "ADMIN" | "MANAGER" {
  return role === "ADMIN" || role === "MANAGER";
}

/**
 * Sections du back-office réservées à une permission précise.
 * Le middleware s'en sert pour bloquer l'accès direct par URL ;
 * chaque action serveur re-vérifie de son côté (défense en profondeur).
 */
export const ADMIN_ROUTE_PERMISSIONS: { prefix: string; permission: Permission }[] = [
  { prefix: "/admin/utilisateurs", permission: "users:manage" },
  { prefix: "/admin/parametres", permission: "settings:manage" },
  { prefix: "/admin/clients", permission: "customers:view" },
  { prefix: "/admin/produits", permission: "products:manage" },
  { prefix: "/admin/categories", permission: "categories:manage" },
  { prefix: "/admin/promotions", permission: "promotions:manage" },
  { prefix: "/admin/commandes", permission: "orders:manage" },
];

export function requiredPermissionForPath(pathname: string): Permission | null {
  const match = ADMIN_ROUTE_PERMISSIONS.find(
    (r) => pathname === r.prefix || pathname.startsWith(`${r.prefix}/`),
  );
  return match?.permission ?? null;
}
