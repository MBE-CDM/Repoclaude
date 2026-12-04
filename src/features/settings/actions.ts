"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { requireStaff } from "@/lib/auth/guards";
import { fromZodError, ok, type ActionResult } from "@/lib/action-result";
import { moneyCents } from "@/lib/validation/money";

const settingsSchema = z.object({
  maintenanceMode: z.boolean(),
  maintenanceMessage: z
    .string()
    .trim()
    .min(1, { error: "Le message est obligatoire." })
    .max(500, { error: "500 caractères maximum." }),
  shippingFee: moneyCents("Les frais de livraison"),
  freeShippingThreshold: moneyCents("Le seuil de livraison gratuite"),
  freeShippingMinItems: z.coerce.number({ error: "Nombre invalide." }).int().min(0).max(50),
  cashOnDelivery: z.boolean(),
});

export async function updateSettingsAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireStaff("settings:manage");
  const parsed = settingsSchema.safeParse({
    maintenanceMode: formData.get("maintenanceMode") === "on",
    maintenanceMessage: formData.get("maintenanceMessage"),
    shippingFee: formData.get("shippingFee"),
    freeShippingThreshold: formData.get("freeShippingThreshold"),
    freeShippingMinItems: formData.get("freeShippingMinItems"),
    cashOnDelivery: formData.get("cashOnDelivery") === "on",
  });
  if (!parsed.success) return fromZodError(parsed.error);

  await prisma.setting.upsert({
    where: { id: "global" },
    create: { id: "global", ...parsed.data },
    update: parsed.data,
  });
  revalidatePath("/", "layout");
  return ok(
    parsed.data.maintenanceMode
      ? "Paramètres enregistrés. Le site est en maintenance pour les visiteurs."
      : "Paramètres enregistrés.",
  );
}
