import { LegalPage } from "@/features/legal/legal-page";
import { getSettings } from "@/features/settings/queries";
import { formatPrice } from "@/lib/money";

export const metadata = { title: "Livraison" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const s = await getSettings();
  return (
    <LegalPage title="Livraison">
      <section>
        <h2>Tarifs</h2>
        <p>
          Livraison : <strong>{formatPrice(s.shippingFee)}</strong>
          {s.freeShippingThreshold > 0 && (
            <>
              , <strong>offerte dès {formatPrice(s.freeShippingThreshold)}</strong> d&apos;achat
            </>
          )}
          .
        </p>
      </section>
      <section>
        <h2>Délais</h2>
        <ul>
          <li>Maroc (Casablanca, Rabat, Marrakech, Tanger…) : 24 à 72 h ouvrées.</li>
          <li>Europe : 5 à 8 jours ouvrés.</li>
          <li>Reste du monde : 7 à 12 jours ouvrés.</li>
        </ul>
        <p>Les commandes payées avant 14 h sont préparées le jour même (hors week-end et jours fériés).</p>
      </section>
      <section>
        <h2>Suivi</h2>
        <p>
          Un email vous informe de l&apos;expédition. Avec un compte, suivez vos commandes dans{" "}
          <a href="/compte">Mon compte</a>. Pour l&apos;international, des droits de douane peuvent être
          demandés par le pays de destination.
        </p>
      </section>
    </LegalPage>
  );
}
