import type { NextAuthConfig } from "next-auth";

/**
 * Configuration Auth.js « edge-safe » : partagée par le middleware (runtime Edge)
 * et par `auth.ts` (runtime Node). Ne doit importer ni Prisma ni bcrypt.
 * La protection des routes elle-même est dans `src/middleware.ts`.
 */
export const authConfig = {
  // Sessions JWT (obligatoire avec le provider Credentials), cookie httpOnly signé.
  session: { strategy: "jwt", maxAge: 30 * 24 * 3600 },
  pages: { signIn: "/connexion", error: "/connexion" },
  trustHost: true, // derrière le proxy Vercel
  providers: [], // déclarés dans auth.ts (dépendances Node)
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.id = user.id!;
        token.role = user.role;
        token.firstName = user.firstName;
        token.lastName = user.lastName;
        token.syncedAt = Date.now();
      }
      return token;
    },
    session({ session, token }) {
      session.user.id = token.id;
      session.user.role = token.role;
      session.user.firstName = token.firstName;
      session.user.lastName = token.lastName;
      return session;
    },
  },
} satisfies NextAuthConfig;
