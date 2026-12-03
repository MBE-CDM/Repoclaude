/* Tests de bout en bout — vitrine client (étape 4). Base seedée requise.
 * Usage : npx next start -p 3100 &  puis  node tests/e2e/shop.cjs
 */
const { chromium, devices } = require("playwright");
const { execSync } = require("child_process");

const B = process.env.BASE_URL ?? "http://localhost:3100";
const DB = process.env.DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/boutique";
const sql = (q) => execSync(`psql "${DB}" -tAc ${JSON.stringify(q)}`).toString().trim();
let pass = 0, fail = 0;
const check = (name, cond, extra = "") => { cond ? pass++ : fail++; console.log(`${cond ? "✅" : "❌"} ${name}${cond ? "" : "  → " + extra}`); };
const LAUNCH = { args: ["--host-resolver-rules=MAP localhost 127.0.0.1"] };
const toast = (p, text) => p.locator("[data-sonner-toast]").filter({ hasText: text }).first().waitFor({ timeout: 10000 }).then(() => true, () => false);
const cards = (p) => p.locator("main a[href^='/produit/']:has(h3)");
const mad = (s) => Number(s.replace(/[^\d,]/g, "").replace(",", "."));
const VISIBLE = `p.active and p."deletedAt" is null and exists (select 1 from "ProductVariant" v where v."productId"=p.id and v.stock>0)`;

(async () => {
  sql(`delete from "LoginAttempt"; delete from "CartItem"; delete from "Cart"`);
  const browser = await chromium.launch(LAUNCH);
  let ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  let p = await ctx.newPage();

  // --- Accueil -------------------------------------------------------------------
  await p.goto(B + "/");
  const home = await p.textContent("main");
  check("Accueil : hero + nouveautés + promotions + engagement", ["L'essentiel", "Nouveautés", "Promotions", "Notre engagement"].every((t) => home.includes(t)));
  check("En-tête : panier (0)", (await p.getByTestId("cart-button").textContent()).includes("(0)"));

  // --- Catalogue -----------------------------------------------------------------
  await p.goto(B + "/femme");
  const femmeDb = Number(sql(`select count(*) from "Product" p join "Category" c on c.id=p."categoryId" where ${VISIBLE} and c.gender in ('FEMME','UNISEXE')`));
  check("Femme : nombre d'articles = base", (await p.textContent("main")).includes(`${femmeDb} article`), femmeDb);
  await p.getByRole("link", { name: "Robes" }).first().click();
  await p.waitForURL(B + "/femme/robes");
  check("Catégorie /femme/robes : 4 robes", (await cards(p).count()) === 4);

  await p.goto(B + "/femme");
  await p.getByRole("button", { name: /Filtrer/ }).click();
  await p.getByRole("dialog").getByRole("button", { name: "XS", exact: true }).click();
  await p.getByRole("dialog").getByRole("button", { name: "Appliquer" }).click();
  await p.waitForURL(/taille=XS/);
  await p.waitForLoadState("load");
  const xsDb = Number(sql(`select count(*) from "Product" p join "Category" c on c.id=p."categoryId" where ${VISIBLE} and c.gender in ('FEMME','UNISEXE') and exists (select 1 from "ProductVariant" v where v."productId"=p.id and v.size='XS' and v.stock>0)`));
  await p.waitForFunction((n) => document.querySelector("main")?.textContent?.includes(`${n} article`), xsDb).catch(() => {});
  check("Filtre taille XS = base", (await p.textContent("main")).includes(`${xsDb} article`), xsDb);
  check("Bouton Filtrer : 1 filtre actif", (await p.getByRole("button", { name: /Filtrer/ }).textContent()).includes("(1)"));

  await p.goto(B + "/homme?tri=prix-asc");
  const prices = await p.locator("main a[href^='/produit/'] h3 + span").evaluateAll((els) => els.map((e) => e.querySelector(".text-accent")?.textContent || e.textContent));
  const nums = prices.map(mad);
  check("Tri prix croissant (prix promo inclus)", nums.length > 3 && nums.every((n, i) => i === 0 || n >= nums[i - 1]), nums.join(","));

  await p.goto(B + "/promotions");
  const promoCount = await cards(p).count();
  check("Promotions : uniquement des articles remisés", promoCount > 0 && (await p.locator("main a[href^='/produit/'] s").count()) === promoCount);

  await p.goto(B + "/recherche?q=lin");
  check("Recherche « lin »", (await p.textContent("main")).includes("Robe Chemise Ceinturée"));
  await p.goto(B + "/femme?prixMin=300&prixMax=400");
  const ranged = (await p.locator("main a[href^='/produit/'] h3 + span").evaluateAll((els) => els.map((e) => e.querySelector(".text-accent")?.textContent || e.textContent))).map(mad);
  check("Filtre prix 300–400 MAD", ranged.length > 0 && ranged.every((n) => n >= 300 && n <= 400), ranged.join(","));

  // --- Fiche produit -------------------------------------------------------------
  const [slug, color, outSize] = sql(`select p.slug||'|'||v.color||'|'||v.size from "ProductVariant" v join "Product" p on p.id=v."productId" where v.stock=0 and ${VISIBLE} and exists (select 1 from "ProductVariant" w where w."productId"=p.id and w.color=v.color and w.stock>1) limit 1`).split("|");
  await p.goto(`${B}/produit/${slug}?couleur=${encodeURIComponent(color)}`);
  check("Fiche : taille épuisée désactivée", await p.getByRole("button", { name: `Taille ${outSize} (épuisée)` }).isDisabled());
  await p.getByTestId("add-to-cart").click();
  check("Fiche : taille obligatoire", await p.getByText("Choisissez une taille.").isVisible());
  const okSize = sql(`select v.size from "ProductVariant" v join "Product" p on p.id=v."productId" where p.slug='${slug}' and v.color='${color}' and v.stock>1 limit 1`);
  await p.getByRole("button", { name: `Taille ${okSize}`, exact: true }).click();
  await p.getByTestId("add-to-cart").click();
  const drawer = p.getByRole("dialog");
  await drawer.waitFor();
  check("Ajout : le mini-panier s'ouvre", (await drawer.textContent()).includes("Panier (1)"));
  check("Mini-panier : bouton « Commander »", (await drawer.getByRole("link", { name: "Commander" }).getAttribute("href")) === "/commande");
  await p.keyboard.press("Escape");
  await p.getByTestId("add-to-cart").click();
  await drawer.waitFor();
  await p.waitForFunction(() => document.querySelector("[role=dialog]")?.textContent?.includes("Panier (2)"));
  check("Même article ajouté 2 fois → quantité 2", (await drawer.textContent()).includes("Panier (2)"));
  await p.keyboard.press("Escape");
  check("En-tête : compteur à jour", (await p.getByTestId("cart-button").textContent()).includes("(2)"));
  const json = await p.locator("script[type='application/ld+json']").textContent();
  check("Fiche : données structurées Product (MAD)", JSON.parse(json).offers.priceCurrency === "MAD");

  // --- Panier --------------------------------------------------------------------
  await p.goto(B + "/panier");
  const unit = Number(sql(`select coalesce("salePrice", price) from "Product" where slug='${slug}'`));
  const fee = Number(sql(`select "shippingFee" from "Setting"`));
  const threshold = Number(sql(`select "freeShippingThreshold" from "Setting"`));
  const expect = (sub, disc = 0) => sub - disc + (sub - disc >= threshold ? 0 : fee);
  let total = mad(await p.getByTestId("cart-total").textContent()) * 100;
  check("Panier : total = 2 × prix + livraison", Math.round(total) === expect(2 * unit), `${total} vs ${expect(2 * unit)}`);
  await p.getByRole("button", { name: "Augmenter la quantité" }).click();
  await p.waitForFunction(() => document.querySelector("h1")?.textContent?.includes("(3)"));
  check("Panier : + quantité", (await p.textContent("h1")).includes("(3)"));
  await p.fill("input[autocomplete=off]", "faux");
  await p.getByRole("button", { name: "Appliquer" }).click();
  check("Code inexistant refusé", await toast(p, "n'existe pas"));
  await p.fill("input[autocomplete=off]", "bienvenue10");
  await p.getByRole("button", { name: "Appliquer" }).click();
  check("Code BIENVENUE10 appliqué", await toast(p, "BIENVENUE10 appliqué"));
  await p.waitForFunction(() => document.body.textContent.includes("Remise (BIENVENUE10)"));
  total = Math.round(mad(await p.getByTestId("cart-total").textContent()) * 100);
  const disc = Math.round((3 * unit * 10) / 100);
  check("Remise -10 % et total recalculés", total === expect(3 * unit, disc), `${total} vs ${expect(3 * unit, disc)}`);
  await p.reload();
  check("Panier persistant après rechargement", (await p.textContent("h1")).includes("(3)") && (await p.textContent("main")).includes("BIENVENUE10"));
  await p.getByRole("button", { name: "Retirer", exact: true }).first().click();
  await p.waitForFunction(() => document.body.textContent.includes("Votre panier est vide"));
  check("Retirer : panier vide", true);
  await ctx.close();

  // --- Stock limité --------------------------------------------------------------
  ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  p = await ctx.newPage();
  const [lSlug, lColor, lSize, lId] = sql(`select p.slug||'|'||v.color||'|'||v.size||'|'||v.id from "ProductVariant" v join "Product" p on p.id=v."productId" where ${VISIBLE} limit 1`).split("|");
  const oldStock = sql(`select stock from "ProductVariant" where id='${lId}'`);
  sql(`update "ProductVariant" set stock=1 where id='${lId}'`);
  await p.goto(`${B}/produit/${lSlug}?couleur=${encodeURIComponent(lColor)}`);
  await p.getByRole("button", { name: `Taille ${lSize}`, exact: true }).click();
  check("Stock 1 : « Dernières pièces »", await p.getByText("plus que 1 en stock").isVisible());
  await p.getByTestId("add-to-cart").click();
  await p.getByRole("dialog").waitFor();
  await p.keyboard.press("Escape");
  await p.getByTestId("add-to-cart").click();
  check("Stock 1 : second ajout refusé", await toast(p, "déjà dans votre panier"));
  sql(`update "ProductVariant" set stock=${oldStock} where id='${lId}'`);

  // --- Fusion du panier invité à la connexion -------------------------------------
  await p.goto(B + "/connexion");
  await p.fill("input[name=email]", "julien@example.com");
  await p.fill("input[name=password]", "Client123!");
  await p.getByRole("button", { name: "Se connecter" }).click();
  await p.waitForURL(B + "/compte");
  check("Connexion : panier invité fusionné dans le compte", (await p.getByTestId("cart-button").textContent()).includes("(1)"));
  check("Fusion : panier rattaché au compte en base", sql(`select count(*) from "Cart" c join "User" u on u.id=c."userId" where u.email='julien@example.com'`) === "1");
  await ctx.close();

  // --- Produit masqué → 404 ---------------------------------------------------------
  ctx = await browser.newContext();
  p = await ctx.newPage();
  const hidden = sql(`select slug from "Product" where active order by "createdAt" limit 1`);
  sql(`update "Product" set active=false where slug='${hidden}'`);
  check("Produit désactivé → 404", (await p.goto(`${B}/produit/${hidden}`)).status() === 404);
  sql(`update "Product" set active=true where slug='${hidden}'`);
  await ctx.close();

  // --- Mobile ------------------------------------------------------------------------
  ctx = await browser.newContext({ ...devices["iPhone 13"] });
  p = await ctx.newPage();
  await p.goto(B + "/");
  await p.getByRole("button", { name: "Ouvrir le menu" }).click();
  const menu = p.getByRole("dialog");
  check("Mobile : menu avec catégories", (await menu.textContent()).includes("Robes") && (await menu.textContent()).includes("Promotions"));
  await menu.getByRole("tab", { name: "Homme" }).click();
  await menu.getByRole("link", { name: "Vestes" }).click();
  await p.waitForURL(B + "/homme/vestes");
  check("Mobile : navigation menu → /homme/vestes", true);
  await cards(p).first().click();
  await p.waitForURL(/\/produit\//);
  const btn = p.getByTestId("add-to-cart");
  const box = await btn.boundingBox();
  const vh = p.viewportSize().height;
  check("Mobile : bouton d'ajout visible sans défiler (fixé en bas)", box && box.y + box.height <= vh && box.y + box.height >= vh - 24, JSON.stringify({ box, vh }));
  await p.locator("button[aria-label^='Taille ']:not([disabled])").first().click();
  await btn.click();
  await p.getByRole("dialog").waitFor();
  // Parcours : fiche → (ajout) → Commander = 1 écran entre la fiche et le paiement
  await p.getByRole("dialog").getByRole("link", { name: "Commander" }).click();
  await p.waitForURL(B + "/commande");
  check("Parcours court : fiche → mini-panier → /commande", true);
  await ctx.close();

  await browser.close();
  sql(`delete from "CartItem"; delete from "Cart"`);
  console.log(`\n${pass} OK, ${fail} échec(s)`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
