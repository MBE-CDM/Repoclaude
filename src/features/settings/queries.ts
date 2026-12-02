import "server-only";
import { cache } from "react";

import { prisma } from "@/lib/prisma";

/**
 * Paramètres globaux (ligne unique « global », créée à la volée si absente).
 * Mis en cache pour la durée d'une requête.
 */
export const getSettings = cache(async () => {
  return prisma.setting.upsert({ where: { id: "global" }, create: { id: "global" }, update: {} });
});
