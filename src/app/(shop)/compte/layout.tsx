import { AccountNav } from "@/features/account/account-nav";
import { LogoutButton } from "@/features/auth/components/logout-button";
import { requireUser } from "@/lib/auth/guards";

export const metadata = { title: "Mon compte", robots: { index: false } };

/** Gabarit de l'espace client. */
export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser("/compte");
  return (
    <div className="container max-w-4xl space-y-8 pb-16 pt-10 md:pt-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <p className="eyebrow text-muted-foreground">Mon compte</p>
          <h1 className="text-3xl font-normal md:text-[2.5rem]">Bonjour {user.firstName}</h1>
        </div>
        <LogoutButton />
      </div>
      <AccountNav />
      {children}
    </div>
  );
}
