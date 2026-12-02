import Link from "next/link";
import { Pencil, Plus } from "lucide-react";

import { PageHeader, Panel } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PromotionDialog } from "@/features/promotions/promotion-dialog";
import { DeletePromotionButton, PromotionToggle } from "@/features/promotions/promotion-row-actions";
import { PROMOTION_STATE_LABEL, promotionState, promotionValueLabel } from "@/features/promotions/status";
import { requireStaff } from "@/lib/auth/guards";
import { formatDate, toDateInput } from "@/lib/dates";
import { formatPrice } from "@/lib/money";
import { prisma } from "@/lib/prisma";
import { centsToInput } from "@/lib/validation/money";

export const metadata = { title: "Promotions" };
export const dynamic = "force-dynamic";

const STATE_BADGE = {
  active: "success",
  planned: "outline",
  expired: "muted",
  exhausted: "warning",
  disabled: "muted",
} as const;

export default async function PromotionsPage() {
  await requireStaff("promotions:manage");
  const [promotions, onSale] = await Promise.all([
    prisma.promotion.findMany({ orderBy: { createdAt: "desc" } }),
    prisma.product.count({ where: { salePrice: { not: null }, deletedAt: null } }),
  ]);
  const today = toDateInput(new Date());
  const in30 = toDateInput(new Date(Date.now() + 30 * 24 * 3600 * 1000));

  return (
    <>
      <PageHeader
        title="Promotions"
        description="Codes promo saisis par les clients dans le panier."
        actions={
          <PromotionDialog
            initial={{
              code: "",
              type: "POURCENTAGE",
              value: "",
              startsAt: today,
              endsAt: in30,
              minAmount: "",
              maxUses: "",
              active: true,
            }}
            trigger={
              <Button>
                <Plus /> Nouveau code
              </Button>
            }
          />
        }
      />

      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 bg-secondary/60 p-5">
        <p className="text-sm">
          <span className="eyebrow mr-3">Prix barrés</span>
          {onSale} produit(s) actuellement en promotion. Le prix barré se règle dans la fiche de chaque
          produit.
        </p>
        <Link href="/admin/produits?promo=oui" className="eyebrow link-underline">
          Voir les produits en promo
        </Link>
      </div>

      <Panel>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Code</TableHead>
              <TableHead>Remise</TableHead>
              <TableHead>Période</TableHead>
              <TableHead>Conditions</TableHead>
              <TableHead>Utilisations</TableHead>
              <TableHead>État</TableHead>
              <TableHead>Actif</TableHead>
              <TableHead className="text-right">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {promotions.map((p) => {
              const state = promotionState(p);
              return (
                <TableRow key={p.id}>
                  <TableCell className="font-mono">{p.code}</TableCell>
                  <TableCell className="whitespace-nowrap">{promotionValueLabel(p)}</TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {formatDate(p.startsAt)} → {formatDate(p.endsAt)}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {p.minAmount ? `Dès ${formatPrice(p.minAmount)}` : "—"}
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {p.usedCount}
                    {p.maxUses !== null && ` / ${p.maxUses}`}
                  </TableCell>
                  <TableCell>
                    <Badge variant={STATE_BADGE[state]}>{PROMOTION_STATE_LABEL[state]}</Badge>
                  </TableCell>
                  <TableCell>
                    <PromotionToggle id={p.id} active={p.active} />
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <PromotionDialog
                        initial={{
                          id: p.id,
                          code: p.code,
                          type: p.type,
                          value: p.type === "MONTANT_FIXE" ? centsToInput(p.value) : String(p.value),
                          startsAt: toDateInput(p.startsAt),
                          endsAt: toDateInput(p.endsAt),
                          minAmount: centsToInput(p.minAmount),
                          maxUses: p.maxUses === null ? "" : String(p.maxUses),
                          active: p.active,
                        }}
                        trigger={
                          <Button variant="ghost" size="icon" aria-label={`Modifier ${p.code}`}>
                            <Pencil />
                          </Button>
                        }
                      />
                      <DeletePromotionButton id={p.id} code={p.code} />
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
            {promotions.length === 0 && (
              <TableRow>
                <TableCell colSpan={8} className="py-12 text-center text-muted-foreground">
                  Aucun code promo.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </Panel>
    </>
  );
}
