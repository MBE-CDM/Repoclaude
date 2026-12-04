"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

const WOMEN = [
  ["XS", "34", "78–82", "60–64", "86–90"],
  ["S", "36", "82–86", "64–68", "90–94"],
  ["M", "38", "86–90", "68–72", "94–98"],
  ["L", "40", "90–96", "72–78", "98–104"],
  ["XL", "42", "96–102", "78–84", "104–110"],
  ["2XL", "44", "102–108", "84–90", "110–116"],
];
const MEN = [
  ["XS", "44", "84–88", "70–74", "84–88"],
  ["S", "46", "88–94", "74–80", "88–94"],
  ["M", "48", "94–100", "80–86", "94–100"],
  ["L", "50", "100–106", "86–92", "100–106"],
  ["XL", "52", "106–112", "92–98", "106–112"],
  ["2XL", "54", "112–118", "98–104", "112–118"],
];

/** Guide des tailles (mesures du corps en cm). */
export function SizeGuide({ gender }: { gender: "HOMME" | "FEMME" | "UNISEXE" }) {
  const rows = gender === "HOMME" ? MEN : WOMEN;
  return (
    <Dialog>
      <DialogTrigger className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">
        Guide des tailles
      </DialogTrigger>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Guide des tailles</DialogTitle>
          <DialogDescription>
            Mesures du corps en centimètres. Entre deux tailles, choisissez la plus grande pour un tombé plus
            ample.
          </DialogDescription>
        </DialogHeader>
        <table className="w-full text-sm">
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
                  <td
                    key={i}
                    className={`py-2.5 tabular-nums ${i === 0 ? "font-normal" : "text-muted-foreground"}`}
                  >
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-6 text-xs text-muted-foreground">
          Comment mesurer : poitrine au point le plus fort, taille au creux naturel, hanches au point le plus
          large.
        </p>
      </DialogContent>
    </Dialog>
  );
}
