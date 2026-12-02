import { LegalPage } from "@/features/legal/legal-page";

export const metadata = { title: "Guide des tailles" };

const TABLES = {
  Femme: [
    ["XS", "34", "78–82", "60–64", "86–90"],
    ["S", "36", "82–86", "64–68", "90–94"],
    ["M", "38", "86–90", "68–72", "94–98"],
    ["L", "40", "90–96", "72–78", "98–104"],
    ["XL", "42", "96–102", "78–84", "104–110"],
    ["XXL", "44", "102–108", "84–90", "110–116"],
  ],
  Homme: [
    ["XS", "44", "84–88", "70–74", "84–88"],
    ["S", "46", "88–94", "74–80", "88–94"],
    ["M", "48", "94–100", "80–86", "94–100"],
    ["L", "50", "100–106", "86–92", "100–106"],
    ["XL", "52", "106–112", "92–98", "106–112"],
    ["XXL", "54", "112–118", "98–104", "112–118"],
  ],
};

export default function Page() {
  return (
    <LegalPage title="Guide des tailles">
      <p>
        Mesures du corps en centimètres. Entre deux tailles, choisissez la plus grande pour un tombé plus
        ample.
      </p>
      {Object.entries(TABLES).map(([label, rows]) => (
        <section key={label}>
          <h2>{label}</h2>
          <table className="w-full text-foreground">
            <thead>
              <tr className="border-b border-foreground/15">
                {["Taille", "FR", "Poitrine", "Taille", "Hanches"].map((h, i) => (
                  <th key={i} className="eyebrow py-2 text-left text-muted-foreground">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r[0]} className="border-b border-foreground/10">
                  {r.map((c, i) => (
                    <td key={i} className="py-2 tabular-nums">
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </LegalPage>
  );
}
