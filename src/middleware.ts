import NextAuth from "next-auth";
import { NextResponse } from "next/server";

import { authConfig } from "@/auth.config";
import { can, isStaff, requiredPermissionForPath } from "@/lib/auth/permissions";

/**
 * Protection des routes (runtime Edge) :
 *   /admin/login   → public (redirige vers /admin si déjà connecté en staff)
 *   /admin/*       → ADMIN ou MANAGER, + permission par section
 *   /compte/*      → utilisateur connecté
 *   /connexion, /inscription → redirige vers /compte si déjà connecté
 * Panier et checkout restent publics : la commande en invité est autorisée.
 *
 * Le middleware est une première barrière ; les pages et actions serveur
 * re-vérifient les droits (cf. lib/auth/guards.ts).
 */
const { auth } = NextAuth(authConfig);

export default auth((req) => {
  const { pathname, search } = req.nextUrl;
  const user = req.auth?.user;
  const redirect = (path: string) => NextResponse.redirect(new URL(path, req.nextUrl));
  const withCallback = (path: string) => `${path}?callbackUrl=${encodeURIComponent(pathname + search)}`;

  // --- Back-office ---------------------------------------------------------
  if (pathname === "/admin/login") {
    return user && isStaff(user.role) ? redirect("/admin") : NextResponse.next();
  }
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    if (!user) return redirect(withCallback("/admin/login"));
    if (!isStaff(user.role)) return redirect("/admin/login?error=not_staff");
    const permission = requiredPermissionForPath(pathname);
    if (permission && !can(user.role, permission)) return redirect("/admin?error=forbidden");
    return NextResponse.next();
  }

  // --- Espace client -------------------------------------------------------
  if (pathname === "/compte" || pathname.startsWith("/compte/")) {
    return user ? NextResponse.next() : redirect(withCallback("/connexion"));
  }
  if ((pathname === "/connexion" || pathname === "/inscription") && user) {
    return redirect("/compte");
  }

  return NextResponse.next();
});

export const config = {
  matcher: ["/admin/:path*", "/compte/:path*", "/connexion", "/inscription"],
};
