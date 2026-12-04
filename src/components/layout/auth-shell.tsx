/** Mise en page commune des écrans d'authentification : colonne centrée, titre éditorial. */
export function AuthShell({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="container flex justify-center py-16 md:py-24">
      <div className="w-full max-w-md space-y-10">
        <header className="space-y-3 text-center">
          <h1 className="text-3xl font-normal md:text-[2.5rem]">{title}</h1>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </header>
        <div className="space-y-8">{children}</div>
        {footer && (
          <div className="border-t border-foreground/15 pt-8 text-center text-sm text-muted-foreground">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
