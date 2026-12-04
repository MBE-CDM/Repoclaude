/**
 * Gabarit des pages d'information et légales.
 * ⚠ Les mentions entre crochets [ … ] sont à compléter avec les informations
 * de la société, et les textes à faire valider par un juriste avant la mise en ligne.
 */
export function LegalPage({
  title,
  updated,
  children,
}: {
  title: string;
  updated?: string;
  children: React.ReactNode;
}) {
  return (
    <article className="container max-w-3xl py-14 md:py-20">
      <header className="mb-12 space-y-3">
        <h1 className="text-3xl font-normal md:text-[2.5rem]">{title}</h1>
        {updated && <p className="eyebrow text-muted-foreground">Mise à jour : {updated}</p>}
      </header>
      <div className="space-y-8 text-sm leading-relaxed text-muted-foreground [&_a]:text-foreground [&_a]:underline [&_a]:underline-offset-4 [&_h2]:mb-3 [&_h2]:text-lg [&_h2]:font-medium [&_h2]:text-foreground [&_li]:ml-5 [&_li]:list-disc [&_strong]:font-normal [&_strong]:text-foreground [&_ul]:space-y-1">
        {children}
      </div>
    </article>
  );
}

export const COMPANY = {
  name: "[Raison sociale]",
  form: "[SARL / SARLAU]",
  capital: "[Capital] MAD",
  address: "[Adresse du siège], [Ville], Maroc",
  rc: "[N° RC]",
  ice: "[N° ICE]",
  if: "[N° IF]",
  email: "contact@mbestylishdress.com",
  phone: "[+212 5 XX XX XX XX]",
  director: "[Nom du directeur de la publication]",
  cndp: "[N° de déclaration / autorisation CNDP]",
};
