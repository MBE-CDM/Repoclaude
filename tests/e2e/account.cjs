/* Tests de bout en bout — espace client et pages SEO / légales (étapes 6-7). Base seedée requise. */
const { chromium } = require("playwright");
const { execSync } = require("child_process");
const B = process.env.BASE_URL ?? "http://localhost:3100";
const DB = process.env.DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/boutique";
const sql = (q) => execSync(`psql "${DB}" -tAc ${JSON.stringify(q)}`).toString().trim();
let pass = 0, fail = 0;
const check = (n, c, x = "") => { c ? pass++ : fail++; console.log(`${c ? "✅" : "❌"} ${n}${c ? "" : "  → " + x}`); };
const toast = (p, t) => p.locator("[data-sonner-toast]").filter({ hasText: t }).first().waitFor({ timeout: 10000 }).then(() => true, () => false);

(async () => {
  sql(`delete from "LoginAttempt"`);
  const b = await chromium.launch({ args: ["--host-resolver-rules=MAP localhost 127.0.0.1"] });
  const p = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  await p.goto(B + "/connexion");
  await p.fill("input[name=email]", "yasmine@example.com");
  await p.fill("input[name=password]", "Client123!");
  await p.getByRole("button", { name: "Se connecter" }).click();
  await p.waitForURL(B + "/compte");
  const expected = Number(sql(`select count(*) from "Order" o join "User" u on u.id=o."userId" where u.email='yasmine@example.com' and o.status<>'EN_ATTENTE'`));
  check("Historique : commandes du client uniquement", (await p.locator("main ul li").count()) === expected, expected);
  const num = sql(`select number from "Order" o join "User" u on u.id=o."userId" where u.email='yasmine@example.com' and o.status in ('EXPEDIEE','LIVREE','PAYEE') limit 1`);
  await p.goto(`${B}/compte/commandes/${num}`);
  check("Suivi : frise Payée / Expédiée / Livrée", (await p.getByLabel("Suivi de la commande").count()) === 1);
  const other = sql(`select number from "Order" o join "User" u on u.id=o."userId" where u.email='julien@example.com' limit 1`);
  check("Commande d'un autre client → 404", (await p.goto(`${B}/compte/commandes/${other}`)).status() === 404);

  await p.goto(B + "/compte/adresses");
  const before = await p.locator("main address").count();
  await p.getByRole("button", { name: "Ajouter une adresse" }).click();
  const d = p.getByRole("dialog");
  await d.locator("input[name=line1]").fill("5 boulevard Anfa");
  await d.locator("input[name=postalCode]").fill("20000");
  await d.locator("input[name=city]").fill("Casablanca");
  await d.locator("input[name=isDefault]").check();
  await d.getByRole("button", { name: "Enregistrer" }).click();
  check("Adresse ajoutée", await toast(p, "Adresse ajoutée."));
  await p.waitForFunction((n) => document.querySelectorAll("main address").length === n + 1, before);
  check("Une seule adresse par défaut", sql(`select count(*) from "Address" a join "User" u on u.id=a."userId" where u.email='yasmine@example.com' and "isDefault"`) === "1");

  await p.goto(B + "/compte/profil");
  await p.fill("input[name=phone]", "0699887766");
  await p.getByRole("button", { name: "Enregistrer" }).click();
  check("Profil mis à jour", await toast(p, "Profil mis à jour."));
  await p.fill("input[name=current]", "mauvais");
  await p.fill("input[name=password]", "Nouveau2027");
  await p.fill("input[name=confirm]", "Nouveau2027");
  await p.getByRole("button", { name: "Changer le mot de passe" }).click();
  check("Mot de passe actuel vérifié", await toast(p, "Mot de passe actuel incorrect."));

  for (const path of ["/cgv", "/mentions-legales", "/politique-de-retour", "/confidentialite", "/aide/livraison", "/guide-des-tailles", "/contact"]) {
    const r = await p.goto(B + path);
    check(`Page ${path}`, r.status() === 200 && (await p.locator("h1").count()) === 1);
  }
  const sitemap = await (await p.request.get(B + "/sitemap.xml")).text();
  check("sitemap.xml : produits et catégories", sitemap.includes("/produit/") && sitemap.includes("/femme/robes"));
  check("robots.txt : back-office exclu", (await (await p.request.get(B + "/robots.txt")).text()).includes("Disallow: /admin"));
  await p.goto(B + "/");
  check("Nom « MBE StylishDress » dans l'en-tête et le titre", (await p.title()).includes("MBE StylishDress") && (await p.locator("header").textContent()).includes("MBE StylishDress"));
  await b.close();
  console.log(`\n${pass} OK, ${fail} échec(s)`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
