const SITE_NAME = process.env.NEXT_PUBLIC_SITE_NAME ?? "Maison Quotidien";

/** Page affichée aux visiteurs quand le mode maintenance est actif. */
export function MaintenancePage({ message }: { message: string }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-10 px-6 text-center">
      <p className="font-display text-2xl uppercase tracking-[0.28em]">{SITE_NAME}</p>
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
