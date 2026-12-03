import { Logo } from "@/components/brand/logo";

/** Page affichée aux visiteurs quand le mode maintenance est actif. */
export function MaintenancePage({ message }: { message: string }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-10 px-6 text-center">
      <Logo size="size-36" />
      <div className="max-w-xl space-y-6">
        <h1 className="display text-5xl md:text-7xl">
          Site en <em>maintenance</em>
        </h1>
        <p className="text-muted-foreground">{message}</p>
      </div>
      <p className="eyebrow text-muted-foreground">À très bientôt</p>
    </main>
  );
}
