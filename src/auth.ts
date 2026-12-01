import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";

import { authConfig } from "@/auth.config";
import { prisma } from "@/lib/prisma";
import { DUMMY_HASH, verifyPassword } from "@/lib/auth/password";
import {
  clearFailures,
  isRateLimited,
  loginRules,
  pruneAttempts,
  recordAttempt,
} from "@/lib/auth/rate-limit";
import { isStaff } from "@/lib/auth/permissions";
import { getClientIp } from "@/lib/security/request";
import { loginSchema } from "@/features/auth/schemas";

/**
 * Codes d'erreur renvoyés à l'interface (traduits dans features/auth/messages.ts).
 * Volontairement génériques : on ne révèle pas si l'email existe.
 */
export class InvalidCredentialsError extends CredentialsSignin {
  code = "invalid_credentials";
}
export class RateLimitedError extends CredentialsSignin {
  code = "rate_limited";
}
export class AccountDisabledError extends CredentialsSignin {
  code = "account_disabled";
}
export class NotStaffError extends CredentialsSignin {
  code = "not_staff";
}

/** Intervalle de resynchronisation du JWT avec la base (rôle, compte actif). */
const RESYNC_MS = 5 * 60 * 1000;

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  logger: {
    // Les échecs de connexion sont attendus : pas de trace d'erreur dans les logs.
    error(error) {
      if (error instanceof CredentialsSignin) return;
      console.error("[auth]", error);
    },
  },
  providers: [
    Credentials({
      credentials: { email: {}, password: {}, scope: {} },
      async authorize(raw, request) {
        const parsed = loginSchema.safeParse(raw);
        if (!parsed.success) throw new InvalidCredentialsError();
        const { email, password } = parsed.data;
        // "admin" = formulaire /admin/login : seuls ADMIN et MANAGER sont acceptés
        const scope = raw.scope === "admin" ? "admin" : "client";

        const rules = loginRules(email, getClientIp(request.headers));
        if (await isRateLimited(rules)) throw new RateLimitedError();

        const user = await prisma.user.findUnique({ where: { email } });
        // On compare toujours un hash (même factice) : temps de réponse constant.
        const valid = await verifyPassword(password, user?.password ?? DUMMY_HASH);

        if (!user || !valid) {
          await recordAttempt(rules, false);
          throw new InvalidCredentialsError();
        }
        if (!user.active) throw new AccountDisabledError();
        if (scope === "admin" && !isStaff(user.role)) {
          await recordAttempt(rules, false);
          throw new NotStaffError();
        }

        await Promise.all([clearFailures(rules[0]!.key), recordAttempt(rules, true)]);
        if (Math.random() < 0.05) void pruneAttempts(); // nettoyage occasionnel

        return {
          id: user.id,
          email: user.email,
          role: user.role,
          firstName: user.firstName,
          lastName: user.lastName,
        };
      },
    }),
  ],
  callbacks: {
    ...authConfig.callbacks,
    /**
     * Côté Node uniquement : resynchronise régulièrement le JWT avec la base.
     * Un compte désactivé (ou dont le rôle change) est pris en compte en ≤ 5 min ;
     * retourner `null` invalide la session.
     */
    async jwt(params) {
      const token = await authConfig.callbacks.jwt(params);
      if (params.user || Date.now() - (token.syncedAt ?? 0) < RESYNC_MS) return token;

      const fresh = await prisma.user.findUnique({
        where: { id: token.id },
        select: { role: true, active: true, firstName: true, lastName: true, email: true },
      });
      if (!fresh || !fresh.active) return null;
      return { ...token, ...fresh, syncedAt: Date.now() };
    },
  },
});
