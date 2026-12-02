import Link from "next/link";
import { Pencil, Plus } from "lucide-react";

import { PageHeader, Panel } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CategoryDialog } from "@/features/categories/category-dialog";
import { DeleteCategoryButton } from "@/features/categories/delete-category-button";
import { requireStaff } from "@/lib/auth/guards";
import { prisma } from "@/lib/prisma";

export const metadata = { title: "Catégories" };
export const dynamic = "force-dynamic";

const GENDER = { HOMME: "Homme", FEMME: "Femme", UNISEXE: "Unisexe" } as const;

export default async function CategoriesPage() {
  await requireStaff("categories:manage");
  const categories = await prisma.category.findMany({
    orderBy: [{ gender: "asc" }, { position: "asc" }, { name: "asc" }],
    include: { parent: true, _count: { select: { products: { where: { deletedAt: null } } } } },
  });
  const parents = categories.map((c) => ({ id: c.id, label: `${GENDER[c.gender]} · ${c.name}` }));

  return (
    <>
      <PageHeader
        title="Catégories"
        description="Organisation du catalogue par genre et par type de vêtement."
        actions={
          <CategoryDialog
            parents={parents}
            trigger={
              <Button>
                <Plus /> Nouvelle catégorie
              </Button>
            }
          />
        }
      />
      <Panel>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nom</TableHead>
              <TableHead>Genre</TableHead>
              <TableHead>Slug</TableHead>
              <TableHead>Produits</TableHead>
              <TableHead className="text-right">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {categories.map((c) => (
              <TableRow key={c.id}>
                <TableCell>
                  {c.parent && <span className="text-muted-foreground">{c.parent.name} / </span>}
                  {c.name}
                </TableCell>
                <TableCell>
                  <Badge variant="outline">{GENDER[c.gender]}</Badge>
                </TableCell>
                <TableCell className="font-mono text-xs text-muted-foreground">{c.slug}</TableCell>
                <TableCell>
                  <Link href={`/admin/produits?category=${c.id}`} className="link-underline tabular-nums">
                    {c._count.products}
                  </Link>
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <CategoryDialog
                      parents={parents}
                      initial={{
                        id: c.id,
                        name: c.name,
                        slug: c.slug,
                        gender: c.gender,
                        parentId: c.parentId,
                        position: c.position,
                      }}
                      trigger={
                        <Button variant="ghost" size="icon" aria-label={`Modifier ${c.name}`}>
                          <Pencil />
                        </Button>
                      }
                    />
                    <DeleteCategoryButton id={c.id} name={c.name} />
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Panel>
    </>
  );
}
