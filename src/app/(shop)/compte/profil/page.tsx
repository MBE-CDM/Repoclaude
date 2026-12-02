import { ProfileForm, PasswordForm } from "@/features/account/profile-forms";
import { requireUser } from "@/lib/auth/guards";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const user = await requireUser("/compte/profil");
  const account = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  return (
    <div className="grid gap-12 md:grid-cols-2">
      <section className="space-y-6">
        <h2 className="eyebrow">Informations personnelles</h2>
        <ProfileForm
          initial={{
            firstName: account.firstName,
            lastName: account.lastName,
            phone: account.phone ?? "",
            email: account.email,
          }}
        />
      </section>
      <section className="space-y-6">
        <h2 className="eyebrow">Mot de passe</h2>
        <PasswordForm />
      </section>
    </div>
  );
}
