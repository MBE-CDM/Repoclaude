"use server";

import { headers } from "next/headers";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { isRateLimited, recordAttempt } from "@/lib/auth/rate-limit";
import { getClientIp } from "@/lib/security/request";
import { type ActionResult } from "@/lib/action-result";

const schema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email({ error: "Adresse email invalide." })),
});

/** Inscription à la newsletter (même réponse que l'email soit nouveau ou non). */
export async function subscribeNewsletterAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const parsed = schema.safeParse({ email: formData.get("email") });
  if (!parsed.success) return { ok: false, message: "Adresse email invalide." };
  const rule = [{ key: `newsletter:ip:${getClientIp(headers())}`, max: 5, windowMs: 3600_000 }];
  if (await isRateLimited(rule)) return { ok: false, message: "Trop de tentatives. Réessayez plus tard." };
  await recordAttempt(rule, false);
  await prisma.newsletterSubscriber.upsert({
    where: { email: parsed.data.email },
    create: { email: parsed.data.email },
    update: {},
  });
  return { ok: true, message: "Merci ! Vous êtes inscrit à notre newsletter." };
}
