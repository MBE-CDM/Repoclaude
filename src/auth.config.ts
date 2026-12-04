import type { NextAuthConfig } from "next-auth";

/**
 * Configuration Auth.js de base (sans Prisma ni bcrypt), complétée dans `auth.ts`.
 * La protection des routes est faite par chaque page (cf. lib/auth/guards.ts).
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
