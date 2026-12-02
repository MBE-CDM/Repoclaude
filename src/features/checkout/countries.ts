/** Pays de livraison proposés (Maroc en premier). Codes ISO 3166-1 alpha-2. */
export const SHIPPING_COUNTRIES = [
  "MA",
  "FR",
  "BE",
  "ES",
  "IT",
  "DE",
  "NL",
  "PT",
  "CH",
  "LU",
  "GB",
  "IE",
  "AT",
  "SE",
  "DK",
  "CA",
  "US",
  "AE",
  "SA",
  "QA",
  "KW",
  "BH",
  "OM",
  "TN",
  "SN",
  "CI",
  "MR",
] as const;

const names = new Intl.DisplayNames(["fr"], { type: "region" });
export const countryName = (code: string) => names.of(code) ?? code;
export const COUNTRY_OPTIONS = SHIPPING_COUNTRIES.map((code) => ({ code, name: countryName(code) }));
