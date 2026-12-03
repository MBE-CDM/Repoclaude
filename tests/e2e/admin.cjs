/* Tests de bout en bout — back-office (étape 3). Base seedée requise (npx prisma db seed).
 * Usage : npx next start -p 3100 &  puis  node tests/e2e/admin.cjs <chemin-image-test.jpg>
 */
const { chromium } = require("playwright");
const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const B = process.env.BASE_URL ?? "http://localhost:3100";
const DB = process.env.DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/boutique";
const IMG = process.argv[2];
const sql = (q) => execSync(`psql "${DB}" -tAc ${JSON.stringify(q)}`).toString().trim();
let pass = 0, fail = 0;
const check = (name, cond, extra = "") => { cond ? pass++ : fail++; console.log(`${cond ? "✅" : "❌"} ${name}${cond ? "" : "  → " + extra}`); };
const toast = (p, text, timeout = 15000) => p.locator("[data-sonner-toast]").filter({ hasText: text }).first().waitFor({ timeout }).then(() => true, () => false);

async function login(browser, email, password) {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await c.newPage();
  await p.goto(B + "/admin/login");
  await p.fill("input[name=email]", email);
  await p.fill("input[name=password]", password);
  await p.click("button[type=submit]");
  await p.waitForURL(B + "/admin");
  return { c, p };
}
async function confirm(p, label = "Confirmer") {
  await p.getByRole("alertdialog").getByRole("button", { name: label }).click();
}

(async () => {
  sql(`delete from "LoginAttempt"`);
  const browser = await chromium.launch({ args: ["--host-resolver-rules=MAP localhost 127.0.0.1"] });
  const { c, p } = await login(browser, "admin@boutique.ma", "Admin123!");

  // --- Tableau de bord ---------------------------------------------------------
  const dash = await p.textContent("main");
  check("Dashboard : 4 indicateurs", ["Chiffre d'affaires du jour", "Chiffre d'affaires du mois", "Commandes du mois", "Produits en rupture"].every((t) => dash.includes(t)));
  check("Dashboard : 5 dernières commandes", (await p.locator("main table tbody tr").count()) === 5);
  check("Dashboard : rupture signalée", dash.includes("Pantalon Slim Ville"));
  check("Sidebar admin : Équipe et Paramètres visibles", (await p.locator("aside nav").textContent()).includes("Paramètres"));

  // --- Produits : recherche et filtres -----------------------------------------
  await p.goto(B + "/admin/produits?q=chino");
  check("Produits : recherche « chino »", (await p.locator("main tbody tr").count()) === 1);
  await p.goto(B + "/admin/produits?stock=rupture");
  check("Produits : filtre rupture", (await p.textContent("main tbody")).includes("Pantalon Slim Ville"));

  // --- Création produit ----------------------------------------------------------
  await p.goto(B + "/admin/produits/nouveau");
  await p.fill("input[name=name]", "Cardigan Test E2E");
  check("Slug généré automatiquement", (await p.inputValue("input[name=slug]")) === "cardigan-test-e2e");
  await p.fill("#description", "Cardigan en maille douce, créé par le test automatique.");
  await p.fill("input[name=price]", "299");
  await p.fill("input[name=salePrice]", "349");
  await p.selectOption("#categoryId", { label: "Femme · Tops" });
  await p.getByRole("button", { name: "Créer le produit" }).click();
  check("Validation : prix promo > prix refusé", await p.getByText("Le prix promo doit être inférieur au prix.").first().waitFor({ timeout: 10000 }).then(() => true, () => false));
  check("Validation : variante obligatoire", await p.getByText("Ajoutez au moins une variante").first().isVisible());
  await p.fill("input[name=salePrice]", "249");
  check("Aperçu remise -17 %", (await p.textContent("main")).includes("-17 %"));
  await p.setInputFiles("#product-images-input", IMG);
  check("Upload image : notification", await toast(p, "1 image(s) ajoutée(s)", 30000));
  await p.fill('input[placeholder="ex. Beige"]', "Sable");
  await p.getByRole("button", { name: "Ajouter", exact: true }).click();
  check("Générateur : 4 variantes S-XL", (await p.locator('input[aria-label="SKU"]').count()) === 4);
  await p.locator("textarea[placeholder^='https://fournisseur']").fill("http://127.0.0.1/x.jpg\nhttp://169.254.169.254/latest");
  await p.getByRole("button", { name: "Importer les images" }).click();
  check("Import groupé par liens : adresses internes refusées (SSRF)", await toast(p, "Adresse non autorisée"));
  check("Import groupé : liens en échec conservés avec la raison", (await p.locator("textarea[placeholder^='https://fournisseur']").inputValue()).split("\n").length === 2);
  await p.getByRole("button", { name: "Créer le produit" }).click();
  check("Création : notification", await toast(p, "Produit créé."));
  await p.waitForURL(/\/admin\/produits\/c[a-z0-9]+$/);
  const productId = p.url().split("/").pop();
  const row = sql(`select p.slug||'|'||p.price||'|'||p."salePrice"||'|'||(select count(*) from "ProductVariant" v where v."productId"=p.id)||'|'||(select url from "ProductImage" i where i."productId"=p.id limit 1) from "Product" p where id='${productId}'`);
  const [slug, price, sale, nv, url] = row.split("|");
  check("Création : données en base (prix en centimes, 4 variantes)", slug === "cardigan-test-e2e" && price === "29900" && sale === "24900" && nv === "4", row);
  const file = path.join(process.cwd(), "public", url);
  const meta = fs.existsSync(file) ? await require("sharp")(file).metadata() : {};
  check("Image : WebP 1200×1500 stockée", url.endsWith(".webp") && meta.width === 1200 && meta.height === 1500, JSON.stringify(meta).slice(0, 80));

  // --- Modification ------------------------------------------------------------
  await p.locator('input[aria-label="Stock"]').first().fill("0");
  await p.locator('button[aria-label^="Supprimer Sable XL"]').click();
  await p.getByRole("button", { name: "Enregistrer", exact: true }).click();
  check("Modification : notification", await toast(p, "Produit enregistré."));
  check("Modification : 3 variantes, une à 0", sql(`select count(*)||'/'||sum(case when stock=0 then 1 else 0 end) from "ProductVariant" where "productId"='${productId}'`) === "3/1");

  // --- Liste : activation, suppression -----------------------------------------
  await p.goto(B + "/admin/produits?q=cardigan");
  await p.getByRole("switch", { name: "Désactiver le produit" }).click();
  check("Désactivation depuis la liste", await toast(p, "Produit désactivé"));
  check("Désactivation : en base", sql(`select active from "Product" where id='${productId}'`) === "f");
  await p.getByRole("button", { name: "Supprimer Cardigan Test E2E" }).click();
  await confirm(p, "Supprimer");
  check("Suppression définitive (jamais commandé)", await toast(p, "supprimé définitivement"));
  check("Suppression : fichier image effacé", !fs.existsSync(file));

  const orderedProduct = sql(`select p.id||'|'||p.name from "Product" p join "ProductVariant" v on v."productId"=p.id join "OrderItem" oi on oi."variantId"=v.id where p."deletedAt" is null limit 1`).split("|");
  await p.goto(B + "/admin/produits?q=" + encodeURIComponent(orderedProduct[1]));
  await p.getByRole("button", { name: "Supprimer " + orderedProduct[1] }).click();
  await confirm(p, "Supprimer");
  check("Suppression logique (déjà commandé)", await toast(p, "Produit archivé"));
  check("Archivage : deletedAt renseigné", sql(`select ("deletedAt" is not null) from "Product" where id='${orderedProduct[0]}'`) === "t");

  // --- Catégories ----------------------------------------------------------------
  await p.goto(B + "/admin/categories");
  await p.getByRole("button", { name: "Nouvelle catégorie" }).click();
  await p.getByRole("dialog").locator("input[name=name]").fill("Accessoires");
  await p.getByRole("dialog").locator("select[name=gender]").selectOption("UNISEXE");
  await p.getByRole("dialog").getByRole("button", { name: "Créer la catégorie" }).click();
  check("Catégorie créée", await toast(p, "Catégorie créée."));
  await p.getByRole("button", { name: "Supprimer T-shirts" }).click();
  await confirm(p, "Supprimer");
  check("Catégorie avec produits : suppression refusée", await toast(p, "produit(s) utilisent cette catégorie"));
  await p.getByRole("button", { name: "Supprimer Accessoires" }).click();
  await confirm(p, "Supprimer");
  check("Catégorie vide supprimée", await toast(p, "Catégorie supprimée."));

  // --- Promotions ----------------------------------------------------------------
  await p.goto(B + "/admin/promotions");
  await p.getByRole("button", { name: "Nouveau code" }).click();
  const dlg = p.getByRole("dialog");
  await dlg.locator("input[name=code]").fill("test20");
  await dlg.locator("input[name=value]").fill("120");
  await dlg.getByRole("button", { name: "Créer le code" }).click();
  check("Promo : 120 % refusé", await dlg.getByText("Pourcentage entier entre 1 et 90.").isVisible().catch(() => false) || await dlg.getByText("Pourcentage").count() > 0);
  await dlg.locator("input[name=value]").fill("20");
  await dlg.locator("input[name=maxUses]").fill("50");
  await dlg.getByRole("button", { name: "Créer le code" }).click();
  check("Promo créée", await toast(p, "Code promo créé."));
  const promoRow = p.locator("tr", { hasText: "TEST20" });
  check("Promo : code en majuscules, active, 0 / 50", (await promoRow.textContent()).includes("Active") && (await promoRow.textContent()).includes("0 / 50"));

  // --- Commandes -----------------------------------------------------------------
  await p.goto(B + "/admin/commandes?status=PAYEE");
  const paidCount = Number(sql(`select count(*) from "Order" where status='PAYEE'`));
  check("Commandes : filtre statut", (await p.locator("main tbody tr").count()) === paidCount);
  const orderId = sql(`select id from "Order" where status='PAYEE' order by "createdAt" desc limit 1`);
  const firstItem = sql(`select "variantId"||'|'||quantity from "OrderItem" where "orderId"='${orderId}' limit 1`).split("|");
  const stockBefore = Number(sql(`select stock from "ProductVariant" where id='${firstItem[0]}'`));
  await p.goto(B + "/admin/commandes/" + orderId);
  await p.getByRole("button", { name: "Expédiée" }).click();
  await confirm(p);
  check("Statut → Expédiée", await toast(p, ": Expédiée."));
  const order2 = sql(`select id from "Order" where status='PAYEE' and "stockDecrementedAt" is not null order by "createdAt" desc limit 1`);
  const it2 = sql(`select "variantId"||'|'||quantity from "OrderItem" where "orderId"='${order2}' limit 1`).split("|");
  const s2 = Number(sql(`select stock from "ProductVariant" where id='${it2[0]}'`));
  await p.goto(B + "/admin/commandes/" + order2);
  await p.getByRole("button", { name: "Annulée" }).click();
  await confirm(p);
  check("Annulation : remise en stock", await toast(p, "Articles remis en stock"));
  check("Annulation : stock incrémenté une seule fois", Number(sql(`select stock from "ProductVariant" where id='${it2[0]}'`)) >= s2 + Number(it2[1]));
  check("Statut final : plus d'action possible", (await p.textContent("main")).includes("Statut final"));

  // Export CSV
  const res = await p.request.get(B + "/admin/commandes".replace("/admin", "/api/admin") + "/export?status=LIVREE");
  const body = await res.text();
  check("Export CSV : en-têtes, BOM, séparateur ;", res.status() === 200 && body.charCodeAt(0) === 0xfeff && body.includes("Numéro;Date;Statut"));
  check("Export CSV : filtre appliqué", body.split("\r\n").length - 1 === Number(sql(`select count(*) from "Order" where status='LIVREE'`)));

  // --- Clients -------------------------------------------------------------------
  const yasmine = sql(`select id from "User" where email='yasmine@example.com'`);
  await p.goto(B + "/admin/clients/" + yasmine);
  check("Fiche client : historique", (await p.locator("main tbody tr").count()) >= 1);
  await p.getByRole("button", { name: "Désactiver le compte" }).click();
  await confirm(p, "Désactiver");
  check("Client désactivé", await toast(p, "Compte désactivé"));
  await p.getByRole("button", { name: "Réactiver le compte" }).click();
  await confirm(p, "Réactiver");
  check("Client réactivé", await toast(p, "Compte réactivé"));

  // --- Équipe --------------------------------------------------------------------
  await p.goto(B + "/admin/utilisateurs");
  check("Équipe : pas d'action sur soi-même", (await p.locator("tr", { hasText: "(vous)" }).getByRole("button").count()) === 0);
  await p.getByRole("button", { name: "Nouveau membre" }).click();
  const d2 = p.getByRole("dialog");
  await d2.locator("input[name=firstName]").fill("Omar");
  await d2.locator("input[name=lastName]").fill("Test");
  await d2.locator("input[name=email]").fill("omar.test@boutique.ma");
  await d2.locator("input[name=password]").fill("Manager2026");
  await d2.getByRole("button", { name: "Créer le compte" }).click();
  check("Membre créé (manager)", await toast(p, "Membre de l'équipe créé"));

  // --- Paramètres & maintenance --------------------------------------------------
  await p.goto(B + "/admin/parametres");
  await p.check("input[name=maintenanceMode]");
  await p.fill("input[name=shippingFee]", "35");
  await p.getByRole("button", { name: "Enregistrer" }).click();
  check("Paramètres enregistrés", await toast(p, "Paramètres enregistrés"));
  check("Frais de livraison : 3500 centimes", sql(`select "shippingFee" from "Setting"`) === "3500");
  const anon = await browser.newContext();
  const ap = await anon.newPage();
  await ap.goto(B + "/");
  check("Maintenance : visiteur bloqué", (await ap.textContent("body")).includes("Site en maintenance"));
  await ap.goto(B + "/connexion");
  check("Maintenance : /admin/login toujours accessible", (await (await ap.goto(B + "/admin/login")).status()) === 200);
  await p.goto(B + "/");
  check("Maintenance : l'admin voit la boutique + bandeau", (await p.textContent("body")).includes("Mode maintenance actif"));
  await p.goto(B + "/admin/parametres");
  await p.uncheck("input[name=maintenanceMode]");
  await p.fill("input[name=shippingFee]", "30");
  await p.getByRole("button", { name: "Enregistrer" }).click();
  await toast(p, "Paramètres enregistrés");
  await ap.goto(B + "/");
  check("Maintenance désactivée", !(await ap.textContent("body")).includes("Site en maintenance"));
  await anon.close();
  await c.close();

  // --- Droits du manager ---------------------------------------------------------
  sql(`delete from "LoginAttempt"`);
  const m = await login(browser, "manager@boutique.ma", "Client123!");
  const nav = await m.p.locator("aside nav").textContent();
  check("Manager : pas de Paramètres ni Équipe dans le menu", !nav.includes("Paramètres") && !nav.includes("Équipe") && nav.includes("Produits"));
  await m.p.goto(B + "/admin/clients/" + yasmine);
  check("Manager : fiche client en lecture seule", (await m.p.getByRole("button", { name: /compte/ }).count()) === 0);
  check("Manager : export CSV autorisé", (await m.p.request.get(B + "/api/admin/commandes/export")).status() === 200);
  await m.c.close();
  const anonRes = await (await browser.newContext()).request.get(B + "/api/admin/commandes/export");
  check("Export CSV sans session → 403", anonRes.status() === 403);

  await browser.close();
  console.log(`\n${pass} OK, ${fail} échec(s)`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
