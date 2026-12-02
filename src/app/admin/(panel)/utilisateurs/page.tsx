import { Plus } from "lucide-react";

import { PageHeader, Panel } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CreateStaffDialog, StaffActiveButton, StaffRoleSelect } from "@/features/team/team-components";
import { requireStaff } from "@/lib/auth/guards";
import { formatDate } from "@/lib/dates";
import { prisma } from "@/lib/prisma";

export const metadata = { title: "Équipe" };
export const dynamic = "force-dynamic";

export default async function TeamPage() {
  const me = await requireStaff("users:manage");
  const staff = await prisma.user.findMany({
    where: { role: { in: ["ADMIN", "MANAGER"] } },
    orderBy: [{ role: "asc" }, { createdAt: "asc" }],
  });
  return (
    <>
      <PageHeader
        title="Équipe"
        description="Comptes ayant accès au back-office. Manager : produits, commandes, promotions. Administrateur : tout."
        actions={
          <CreateStaffDialog
            trigger={
              <Button>
                <Plus /> Nouveau membre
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
              <TableHead>Rôle</TableHead>
              <TableHead>Depuis</TableHead>
              <TableHead>Statut</TableHead>
              <TableHead className="text-right">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {staff.map((u) => {
              const self = u.id === me.id;
              return (
                <TableRow key={u.id}>
                  <TableCell>
                    {u.firstName} {u.lastName}{" "}
                    {self && <span className="text-xs text-muted-foreground">(vous)</span>}
                    <span className="block text-xs text-muted-foreground">{u.email}</span>
                  </TableCell>
                  <TableCell>
                    <StaffRoleSelect id={u.id} role={u.role as "ADMIN" | "MANAGER"} disabled={self} />
                  </TableCell>
                  <TableCell className="text-muted-foreground">{formatDate(u.createdAt)}</TableCell>
                  <TableCell>
                    {u.active ? (
                      <Badge variant="success">Actif</Badge>
                    ) : (
                      <Badge variant="muted">Désactivé</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    {!self && <StaffActiveButton id={u.id} active={u.active} name={u.firstName} />}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Panel>
    </>
  );
}
