/* Tests de bout en bout — vitrine homme (style Dawn). Base seedée requise.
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
const label = (s) => (s === "XXL" ? "2XL" : s);
const PRODUCT = "/produit/pull-torsade-demi-zip";

(async () => {
  sql(`delete from "LoginAttempt"; delete from "CartItem"; delete from "Cart"; delete from "NewsletterSubscriber"`);
  const browser = await chromium.launch(LAUNCH);
  let ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  let p = await ctx.newPage();

  // --- En-tête & accueil -------------------------------------------------------------
  await p.goto(B + "/");
  const header = await p.locator("header").textContent();
  check("Barre d'annonce « LIVRAISON OFFERTE DÈS 3 ARTICLES »", (await p.textContent("body")).includes("LIVRAISON OFFERTE DÈS 3 ARTICLES"));
  check("Lien WhatsApp wa.me cliquable", (await p.locator("header a[href^='https://wa.me/']").count()) >= 1 && header.includes("Contactez-nous sur WhatsApp"));
  check("Icône Instagram", (await p.locator("header a[aria-label='Instagram']").count()) === 1);
  check("Logo MBE StylishDress dans l'en-tête", (await p.locator("header img[alt='MBE StylishDress']").count()) >= 1);
  const menu = ["Tous les produits", "Pulls", "Chemises", "Pantalons", "Vestes / Bombers", "Survêtements & Ensembles", "Polos", "Shorts", "Tee-shirts"];
  const nav = await p.locator("header nav[aria-label='Catégories']").textContent();
  check("Menu : 9 entrées dans l'ordre", menu.every((m) => nav.includes(m)) && nav.indexOf("Pulls") < nav.indexOf("Tee-shirts"));
  check("Icônes recherche / compte / panier", (await p.locator("header [aria-label='Rechercher']").count()) === 1 && (await p.getByTestId("cart-button").count()) === 1);
  check("Prix en DH", (await p.textContent("main")).includes(" DH"));

  // --- Catalogue -----------------------------------------------------------------------
  await p.goto(B + "/homme");
  const visible = Number(sql(`select count(*) from "Product" where active and "deletedAt" is null`));
  check("Tous les produits = base", (await p.textContent("main")).includes(`${visible} article`), visible);
  check("Badge « Épuisé » sur l'article en rupture", (await p.locator("main a[href='/produit/short-cargo']").textContent()).includes("Épuisé"));
  await p.getByRole("link", { name: "Pulls" }).first().click();
  await p.waitForURL(B + "/homme/pulls");
  check("Catégorie Pulls : 3 articles", (await cards(p).count()) === 3);
  await p.goto(B + "/femme");
  check("/femme redirige vers la collection", p.url() === B + "/homme", p.url());

  // --- Fiche produit ----------------------------------------------------------------------
  await p.goto(B + PRODUCT);
  const info = await p.textContent("main");
  check("Titre « Pull torsadé demi-zip »", (await p.locator("h1").textContent()).trim() === "Pull torsadé demi-zip");
  check("Prix 289,00 DH et prix barré 579,00 DH", info.includes("289,00 DH") && (await p.locator("main s").first().textContent()).includes("579,00 DH"));
  check("Badge « Promotion »", info.includes("Promotion"));
  const colors = ["Bleu marine", "Camel", "Blanc cassé", "Vert royal", "Bordeaux", "Bleu jean", "Marron chocolat", "Tabac", "Beige clair"];
  check("9 couleurs en pastilles", (await Promise.all(colors.map((c) => p.locator(`button[aria-label^="${c}"]`).count()))).every((n) => n === 1));
  check("Tailles S M L XL 2XL", (await p.locator("button[aria-label^='Taille ']").allTextContents()).join(",") === "S,M,L,XL,2XL");
  check("7 photos (miniatures)", (await p.locator("ul[aria-label='Miniatures'] li").count()) === 7);
  check("Couleur par défaut = photo affichée (Bleu marine)", (await p.getByTestId("main-image").getAttribute("alt")).endsWith("Bleu marine"));
  await p.locator('button[aria-label^="Camel"]').click();
  check("Changer de couleur change la photo principale", (await p.getByTestId("main-image").getAttribute("alt")).endsWith("Camel"));
  const [outColor, outSize] = sql(`select v.color||'|'||v.size from "ProductVariant" v join "Product" p on p.id=v."productId" where p.slug='pull-torsade-demi-zip' and v.stock=0 and exists (select 1 from "ProductVariant" w where w."productId"=p.id and w.color=v.color and w.stock>0) limit 1`).split("|");
  await p.locator(`button[aria-label^="${outColor}"]`).click();
  check("Variante indisponible barrée et désactivée", await p.getByRole("button", { name: `Taille ${label(outSize)} (indisponible)` }).isDisabled());
  check("Quantité « (0 dans le panier) »", (await p.getByTestId("in-cart").textContent()).includes("(0 dans le panier)"));
  await p.getByTestId("add-to-cart").click();
  check("Taille obligatoire", await p.getByText("Veuillez choisir une taille.").isVisible());
  const [okColor, okSize] = sql(`select v.color||'|'||v.size from "ProductVariant" v join "Product" p on p.id=v."productId" where p.slug='pull-torsade-demi-zip' and v.stock>=5 limit 1`).split("|");
  await p.locator(`button[aria-label^="${okColor}"]`).click();
  await p.getByRole("button", { name: `Taille ${label(okSize)}`, exact: true }).click();
  await p.getByRole("button", { name: "Augmenter la quantité" }).click();
  await p.getByTestId("add-to-cart").click();
  const dlg = p.getByRole("dialog");
  await dlg.waitFor();
  const dtext = await dlg.textContent();
  check("Pop-up « Article ajouté au panier »", dtext.includes("Article ajouté au panier") && dtext.includes("Quantité : 2"));
  check("Pop-up : Voir le panier / Procéder au paiement / Continuer les achats",
    (await dlg.getByRole("link", { name: /Voir le panier/ }).getAttribute("href")) === "/panier" &&
    (await dlg.getByRole("link", { name: "Procéder au paiement" }).getAttribute("href")) === "/commande" &&
    (await dlg.getByRole("button", { name: "Continuer les achats" }).count()) === 1);
  await dlg.getByRole("button", { name: "Continuer les achats" }).click();
  await p.waitForFunction(() => document.querySelector("[data-testid=in-cart]")?.textContent?.includes("(2 dans le panier)"));
  check("« (2 dans le panier) » et compteur d'en-tête", (await p.getByTestId("cart-button").getAttribute("aria-label")).includes("2 articles"));
  check("Encadré packaging spécial", (await p.textContent("main")).includes("Nous proposons un packaging spécial sur demande. Choisissez-le et confirmez-le lors de votre commande."));
  await p.getByRole("button", { name: "Partager" }).click();
  check("Partager → « Copier le lien »", (await p.getByRole("button", { name: /Copier le lien/ }).count()) === 1 && (await p.getByLabel("Lien du produit").inputValue()).includes(PRODUCT));

  // --- Panier : livraison offerte dès 3 articles, code promo ----------------------------------
  await p.goto(B + "/panier");
  check("2 articles : il manque 1 article pour la livraison offerte", (await p.textContent("main")).includes("Plus que 1 article pour la livraison offerte"));
  const fee = Number(sql(`select "shippingFee" from "Setting"`)) / 100;
  check("2 articles : livraison payante", (await p.textContent("main")).includes(`${fee.toFixed(2).replace(".", ",")} DH`));
  await p.getByRole("button", { name: "Augmenter la quantité" }).click();
  await p.waitForFunction(() => document.body.textContent.includes("Livraison offerte"));
  check("3 articles : livraison offerte", (await p.textContent("main")).includes("Offerte"));
  check("Total = 3 × 289,00 DH", (await p.getByTestId("cart-total").textContent()).includes("867,00 DH"));
  await p.fill("input[autocomplete=off]", "bienvenue10");
  await p.getByRole("button", { name: "Appliquer" }).click();
  check("Code promo appliqué", await toast(p, "BIENVENUE10 appliqué"));
  await p.reload();
  check("Panier persistant", (await p.getByTestId("cart-button").getAttribute("aria-label")).includes("3 articles"));

  // --- Commander maintenant -------------------------------------------------------------------
  await p.goto(B + PRODUCT);
  await p.locator(`button[aria-label^="${okColor}"]`).click();
  await p.getByRole("button", { name: `Taille ${label(okSize)}`, exact: true }).click();
  await p.getByTestId("buy-now").click();
  await p.waitForURL(B + "/commande");
  check("« Commander maintenant » → page de commande", true);

  // --- Pied de page & newsletter ----------------------------------------------------------------
  const footer = await p.locator("footer").textContent();
  check("Lien « Politique de retour et de remboursement »", (await p.locator("footer a[href='/politique-de-retour']").textContent()).includes("Politique de retour et de remboursement"));
  check("Moyens de paiement + Paiement à la livraison", footer.includes("Moyens de paiement") && footer.includes("Paiement à la livraison"));
  check("© année, MBE StylishDress", footer.includes(`© ${new Date().getFullYear()}, MBE StylishDress`));
  await p.fill("#newsletter-email", "newsletter.test@example.com");
  await p.getByRole("button", { name: "S'inscrire" }).click();
  await p.getByText("Merci ! Vous êtes inscrit").waitFor({ timeout: 10000 }).catch(() => {});
  check("Inscription newsletter enregistrée", sql(`select count(*) from "NewsletterSubscriber" where email='newsletter.test@example.com'`) === "1");
  await ctx.close();

  // --- Fusion du panier invité à la connexion ----------------------------------------------------
  ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  p = await ctx.newPage();
  await p.goto(`${B}${PRODUCT}?couleur=${encodeURIComponent(okColor)}`);
  await p.getByRole("button", { name: `Taille ${label(okSize)}`, exact: true }).click();
  await p.getByTestId("add-to-cart").click();
  await p.getByRole("dialog").waitFor();
  await p.goto(B + "/connexion");
  await p.fill("input[name=email]", "julien@example.com");
  await p.fill("input[name=password]", "Client123!");
  await p.getByRole("button", { name: "Se connecter" }).click();
  await p.waitForURL(B + "/compte");
  check("Connexion : panier invité fusionné", (await p.getByTestId("cart-button").getAttribute("aria-label")).includes("1 article"));
  await ctx.close();

  // --- Mobile ---------------------------------------------------------------------------------------
  ctx = await browser.newContext({ ...devices["iPhone 13"] });
  p = await ctx.newPage();
  await p.goto(B + PRODUCT);
  check("Mobile : compteur de photos « 1 / 7 »", (await p.getByTestId("gallery-counter").textContent()).trim() === "1 / 7");
  await p.locator("[aria-label='Photos du produit']").evaluate((el) => el.scrollTo({ left: el.clientWidth * 2 }));
  await p.waitForFunction(() => document.querySelector("[data-testid=gallery-counter]")?.textContent?.trim() === "3 / 7");
  check("Mobile : carrousel à glisser (3 / 7)", true);
  await p.getByRole("button", { name: "Ouvrir le menu" }).click();
  const mm = p.getByRole("dialog");
  check("Mobile : menu burger avec catégories", (await mm.textContent()).includes("Survêtements & Ensembles"));
  await mm.getByRole("link", { name: "Polos" }).click();
  await p.waitForURL(B + "/homme/polos");
  check("Mobile : navigation → Polos", (await cards(p).count()) === 2);
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  check("Mobile : pas de débordement horizontal", !overflow);
  await ctx.close();

  await browser.close();
  sql(`delete from "CartItem"; delete from "Cart"`);
  console.log(`\n${pass} OK, ${fail} échec(s)`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
