import { prisma } from "@/lib/prisma";

/**
 * Limitation des tentatives (anti brute-force), persistée en base pour
 * fonctionner en serverless (plusieurs instances, pas de mémoire partagée).
 * En cas de forte charge, remplaçable par Redis (Upstash) sans changer l'API.
 */

export type RateLimitRule = { key: string; max: number; windowMs: number };

export const LOGIN_WINDOW_MS = 15 * 60 * 1000;

/** Règles de connexion : 5 échecs / email et 20 échecs / IP sur 15 minutes. */
export function loginRules(email: string, ip: string): RateLimitRule[] {
  return [
    { key: `login:email:${email}`, max: 5, windowMs: LOGIN_WINDOW_MS },
    { key: `login:ip:${ip}`, max: 20, windowMs: LOGIN_WINDOW_MS },
  ];
}

/** Vrai si l'une des règles est dépassée (on ne compte que les échecs). */
export async function isRateLimited(rules: RateLimitRule[]): Promise<boolean> {
  const counts = await Promise.all(
    rules.map((r) =>
      prisma.loginAttempt.count({
        where: { key: r.key, success: false, createdAt: { gte: new Date(Date.now() - r.windowMs) } },
      }),
    ),
  );
  return counts.some((count, i) => count >= rules[i]!.max);
}

export async function recordAttempt(rules: RateLimitRule[], success: boolean): Promise<void> {
  await prisma.loginAttempt.createMany({ data: rules.map((r) => ({ key: r.key, success })) });
}

/** Après une connexion réussie, on efface les échecs liés à l'email. */
export async function clearFailures(key: string): Promise<void> {
  await prisma.loginAttempt.deleteMany({ where: { key, success: false } });
}

/** Purge des anciennes lignes (appelée de temps en temps, ex. à la connexion). */
export async function pruneAttempts(olderThanMs = 24 * 3600 * 1000): Promise<void> {
  await prisma.loginAttempt.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - olderThanMs) } } });
}
