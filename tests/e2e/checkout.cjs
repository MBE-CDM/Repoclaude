/* Tests de bout en bout — commande et paiement (étape 5), avec le simulateur CMI.
 * Serveur : SITE_URL=http://localhost:3100 CMI_SIMULATOR=true npx next start -p 3100
 */
const { chromium } = require("playwright");
const { execSync } = require("child_process");
const crypto = require("crypto");

const B = process.env.BASE_URL ?? "http://localhost:3100";
const DB = process.env.DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/boutique";
const KEY = process.env.CMI_STORE_KEY ?? "TEST1234";
const sql = (q) => execSync(`psql "${DB}" -tAc ${JSON.stringify(q)}`).toString().trim();
let pass = 0, fail = 0;
const check = (n, c, x = "") => { c ? pass++ : fail++; console.log(`${c ? "✅" : "❌"} ${n}${c ? "" : "  → " + x}`); };
const hash = (p) => {
  const keys = Object.keys(p).filter((k) => !["hash", "encoding"].includes(k.toLowerCase())).sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base", numeric: true }));
  const esc = (v) => String(v).trim().replace(/\\/g, "\\\\").replace(/\|/g, "\\|");
  return crypto.createHash("sha512").update(keys.map((k) => esc(p[k])).join("|") + "|" + esc(KEY)).digest("base64");
};
const post = (body) => fetch(B.replace("localhost", "127.0.0.1") + "/api/paiement/cmi/callback", { method: "POST", body: new URLSearchParams(body) }).then((r) => r.text());

const sizeLabel = (x) => (x === "XXL" ? "2XL" : x);
async function addAndCheckout(p, slug, color, size, qty = 1) {
  await p.goto(`${B}/produit/${slug}?couleur=${encodeURIComponent(color)}`);
  await p.getByRole("button", { name: `Taille ${sizeLabel(size)}`, exact: true }).click();
  for (let i = 1; i < qty; i++) await p.getByRole("button", { name: "Augmenter la quantité" }).click();
  await p.getByTestId("add-to-cart").click();
  await p.getByRole("dialog").waitFor();
  await p.getByRole("dialog").getByRole("link", { name: "Procéder au paiement" }).click();
  await p.waitForURL(B + "/commande");
}
const TEST_CARD = "4111111111111111";
async function fillCard(p, number = TEST_CARD) {
  await p.fill("#card-number", number);
  await p.fill("#card-expiry", "1230");
  await p.fill("#card-cvc", "123");
  await p.fill("#card-holder", "Invite Test");
}
async function payByCard(p, number) {
  await p.getByText("Carte bancaire", { exact: true }).click();
  await fillCard(p, number);
}
/** Étape 3D Secure du simulateur : code à 6 chiffres (000000 = échec). */
async function approve3ds(p, otp = "123456") {
  await p.fill("#otp", otp);
  await p.getByRole("button", { name: "Valider" }).click();
}
async function fillCheckout(p) {
  await p.fill("input[name=email]", "invite.test@example.com");
  await p.fill("input[name=phone]", "0612345678");
  await p.fill("input[name=fullName]", "Invité Test");
  await p.fill("input[name=line1]", "10 rue de Fès");
  await p.fill("input[name=postalCode]", "20000");
  await p.fill("input[name=city]", "Casablanca");
}

(async () => {
  sql(`delete from "CartItem"; delete from "Cart"; delete from "LoginAttempt"`);
  const browser = await chromium.launch({ args: ["--host-resolver-rules=MAP localhost 127.0.0.1"] });
  const [slug, color, size, vid, stock] = sql(`select p.slug||'|'||v.color||'|'||v.size||'|'||v.id||'|'||v.stock from "ProductVariant" v join "Product" p on p.id=v."productId" where p.active and p."deletedAt" is null and v.stock>=10 and p."salePrice" is null and p.price < 20000 limit 1`).split("|");
  const price = Number(sql(`select price from "Product" where slug='${slug}'`));

  // --- Parcours invité : validation puis paiement accepté ---------------------------
  let ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  let p = await ctx.newPage();
  await addAndCheckout(p, slug, color, size, 2);
  await p.getByTestId("pay-button").click();
  check("Validation : champs obligatoires + CGV", await p.getByText("Veuillez accepter les conditions générales de vente.").waitFor({ timeout: 10000 }).then(() => true, () => false));
  await fillCheckout(p);
  await p.getByLabel(/J'accepte les conditions/).check();
  await p.getByText("Carte bancaire", { exact: true }).click();
  check("Formulaire carte affiché", await p.getByTestId("card-form").isVisible());
  const ordersBefore = sql(`select count(*) from "Order"`);
  await p.fill("#card-number", "4111111111111112");
  await p.getByTestId("pay-button").click();
  check("Carte : numéro invalide refusé sans créer de commande", (await p.getByText("Numéro de carte invalide.").isVisible()) && sql(`select count(*) from "Order"`) === ordersBefore);
  check("Carte : numéro formaté + marque détectée", (await p.inputValue("#card-number")) === "4111 1111 1111 1112" && (await p.getByTestId("card-form").textContent()).includes("VISA"));
  check("Champs carte sans attribut name", await p.evaluate(() => ["card-number", "card-expiry", "card-cvc", "card-holder"].every((id) => !document.getElementById(id).hasAttribute("name"))));
  await fillCard(p);
  const leaked = [];
  p.on("request", (r) => { if (!r.url().includes("/api/paiement/simulateur") && (r.postData() ?? "").includes(TEST_CARD)) leaked.push(r.url()); });
  check("Bouton « Payer X DH » = total serveur", (await p.getByTestId("pay-button").textContent()).includes(((2 * price + 3000) / 100).toFixed(2).replace(".", ",") + " DH"));
  await p.getByTestId("pay-button").click();
  await p.waitForURL(/\/api\/paiement\/simulateur/);
  check("Numéro de carte jamais envoyé à notre serveur (uniquement à la banque)", leaked.length === 0, leaked.join(", "));
  check("Étape 3D Secure affichée, carte masquée", (await p.textContent("body")).includes("•••• 1111") && !(await p.content()).includes(TEST_CARD));
  const orderNumber = sql(`select number from "Order" where email='invite.test@example.com' order by "createdAt" desc limit 1`);
  check("Commande créée EN_ATTENTE avant paiement", sql(`select status from "Order" where number='${orderNumber}'`) === "EN_ATTENTE");
  check("Prix figés et total recalculé serveur", sql(`select total||'/'||(select "unitPrice" from "OrderItem" where "orderId"=o.id limit 1) from "Order" o where number='${orderNumber}'`) === `${2 * price + 3000}/${price}`);
  await approve3ds(p);
  await p.waitForURL(/\/commande\/confirmation/);
  check("Page succès avec numéro de commande", (await p.getByTestId("order-number").textContent()) === orderNumber);
  check("Commande PAYEE", sql(`select status from "Order" where number='${orderNumber}'`) === "PAYEE");
  check("Stock décrémenté de 2", Number(sql(`select stock from "ProductVariant" where id='${vid}'`)) === Number(stock) - 2);
  check("Paiement REUSSI avec transaction", sql(`select p.status||'/'||(p."transactionId" is not null) from "Payment" p join "Order" o on o.id=p."orderId" where o.number='${orderNumber}'`) === "REUSSI/true");
  check("Aucune donnée carte stockée", !sql(`select "rawResponse"::text from "Payment" p join "Order" o on o.id=p."orderId" where o.number='${orderNumber}'`).match(/card|pan|cvv|expiry/i));
  check("Panier vidé", (await p.getByTestId("cart-button").getAttribute("aria-label")).includes("0 article"));
  const log = require("fs").readFileSync(process.argv[2], "utf8");
  check("Email de confirmation émis (client + équipe)", log.includes(`Confirmation de votre commande ${orderNumber}`) && log.includes(`Nouvelle commande payée : ${orderNumber}`));

  // --- Idempotence : même callback rejoué -----------------------------------------------
  const ref = sql(`select reference from "Payment" p join "Order" o on o.id=p."orderId" where o.number='${orderNumber}'`);
  const base = { oid: ref, amount: ((2 * price + 3000) / 100).toFixed(2), ProcReturnCode: "00", Response: "Approved", TransId: "REPLAY1", clientid: "600000000" };
  const replay = await post({ ...base, HASH: hash(base) });
  check("Callback rejoué : même réponse ACTION=POSTAUTH", replay === "ACTION=POSTAUTH", replay);
  check("Callback rejoué : stock inchangé", Number(sql(`select stock from "ProductVariant" where id='${vid}'`)) === Number(stock) - 2);
  const forged = await post({ ...base, amount: "1.00", HASH: hash(base) });
  check("Signature falsifiée → FAILURE", forged === "FAILURE", forged);
  await ctx.close();

  // --- Paiement refusé puis « Réessayer » -------------------------------------------------
  ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  p = await ctx.newPage();
  await addAndCheckout(p, slug, color, size, 1);
  await fillCheckout(p);
  await p.getByLabel(/J'accepte les conditions/).check();
  await payByCard(p);
  await p.getByTestId("pay-button").click();
  await p.waitForURL(/simulateur/);
  await p.getByRole("button", { name: "Annuler le paiement" }).click();
  await p.waitForURL(/\/commande\/echec/);
  const n2 = new URL(p.url()).searchParams.get("n");
  check("Refus : page échec, commande toujours EN_ATTENTE, stock intact", sql(`select status from "Order" where number='${n2}'`) === "EN_ATTENTE" && Number(sql(`select stock from "ProductVariant" where id='${vid}'`)) === Number(stock) - 2);
  check("Refus : panier conservé", (await p.getByTestId("cart-button").getAttribute("aria-label")).includes("1 article"));
  await fillCard(p);
  await p.getByRole("button", { name: /Réessayer/ }).click();
  await p.waitForURL(/simulateur/);
  await approve3ds(p);
  await p.waitForURL(/\/commande\/confirmation/);
  check("Réessai accepté → PAYEE (2 tentatives)", sql(`select o.status||'/'||count(p.id) from "Order" o join "Payment" p on p."orderId"=o.id where o.number='${n2}' group by o.status`) === "PAYEE/2");
  const tok = new URL(p.url()).searchParams.get("t");
  check("Lien de confirmation sans jeton → 404", (await p.goto(`${B}/commande/confirmation?n=${n2}&t=faux`)).status() === 404);
  await ctx.close();

  // --- Carte de test refusée par la banque + échec 3D Secure ---------------------------
  ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  p = await ctx.newPage();
  await addAndCheckout(p, slug, color, size, 1);
  await fillCheckout(p);
  await p.getByLabel(/J'accepte les conditions/).check();
  await payByCard(p, "4000000000000002");
  await p.getByTestId("pay-button").click();
  await p.waitForURL(/simulateur/);
  check("Carte refusée par la banque : message", (await p.textContent("body")).includes("Transaction refusée"));
  await p.getByRole("button", { name: "Retour à la boutique" }).click();
  await p.waitForURL(/\/commande\/echec/);
  await fillCard(p);
  await p.getByRole("button", { name: /Réessayer/ }).click();
  await p.waitForURL(/simulateur/);
  await approve3ds(p, "000000");
  await p.waitForURL(/\/commande\/echec/);
  check("Code 3D Secure faux → échec, commande EN_ATTENTE", sql(`select status from "Order" where number='${new URL(p.url()).searchParams.get("n")}'`) === "EN_ATTENTE");
  await ctx.close();

  // --- Rupture entre commande et paiement → annulation, pas de capture -----------------
  ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  p = await ctx.newPage();
  await addAndCheckout(p, slug, color, size, 1);
  await fillCheckout(p);
  await p.getByLabel(/J'accepte les conditions/).check();
  await payByCard(p);
  await p.getByTestId("pay-button").click();
  await p.waitForURL(/simulateur/);
  const saved = sql(`select stock from "ProductVariant" where id='${vid}'`);
  sql(`update "ProductVariant" set stock=0 where id='${vid}'`);
  await approve3ds(p);
  await p.waitForURL(/\/commande\/echec/);
  const n3 = new URL(p.url()).searchParams.get("n");
  check("Rupture au paiement → ANNULEE, stock jamais négatif", sql(`select status from "Order" where number='${n3}'`) === "ANNULEE" && sql(`select stock from "ProductVariant" where id='${vid}'`) === "0");
  sql(`update "ProductVariant" set stock=${saved} where id='${vid}'`);
  await ctx.close();

  // --- Code promo : utilisation comptée au paiement ------------------------------------
  ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  p = await ctx.newPage();
  const used = Number(sql(`select "usedCount" from "Promotion" where code='BIENVENUE10'`));
  await p.goto(`${B}/produit/${slug}?couleur=${encodeURIComponent(color)}`);
  await p.getByRole("button", { name: `Taille ${size}`, exact: true }).click();
  await p.getByTestId("add-to-cart").click();
  await p.getByRole("dialog").waitFor();
  await p.keyboard.press("Escape");
  await p.goto(B + "/panier");
  await p.fill("input[autocomplete=off]", "BIENVENUE10");
  await p.getByRole("button", { name: "Appliquer" }).click();
  await p.waitForFunction(() => document.body.textContent.includes("Remise (BIENVENUE10)"));
  await p.goto(B + "/commande");
  await fillCheckout(p);
  await p.getByLabel(/J'accepte les conditions/).check();
  await payByCard(p);
  await p.getByTestId("pay-button").click();
  await p.waitForURL(/simulateur/);
  await approve3ds(p);
  await p.waitForURL(/\/commande\/confirmation/);
  const n4 = new URL(p.url()).searchParams.get("n");
  check("Promo : remise enregistrée et usage +1", sql(`select discount from "Order" where number='${n4}'`) === String(Math.round(price / 10)) && Number(sql(`select "usedCount" from "Promotion" where code='BIENVENUE10'`)) === used + 1);
  await ctx.close();

  // --- Paiement à la livraison ----------------------------------------------------------
  ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  p = await ctx.newPage();
  const codStock = Number(sql(`select stock from "ProductVariant" where id='${vid}'`));
  await addAndCheckout(p, slug, color, size, 3);
  await fillCheckout(p);
  await p.locator("input[name=giftPackaging]").check();
  await p.getByLabel(/J'accepte les conditions/).check();
  check("Livraison : bouton « Confirmer la commande »", (await p.getByTestId("pay-button").textContent()).includes("Confirmer la commande"));
  check("Livraison offerte dès 3 articles au checkout", (await p.textContent("aside")).includes("Offerte"));
  await p.getByTestId("pay-button").click();
  await p.waitForURL(/\/commande\/confirmation/);
  const n5 = new URL(p.url()).searchParams.get("n");
  check("Confirmation : « vous paierez … au livreur »", (await p.textContent("main")).includes("au livreur"));
  check("Commande LIVRAISON confirmée (En attente), packaging noté", sql(`select status||'/'||"paymentMethod"||'/'||"giftPackaging"||'/'||"shippingFee" from "Order" where number='${n5}'`) === "EN_ATTENTE/LIVRAISON/true/0");
  check("Livraison : stock réservé immédiatement (-3)", Number(sql(`select stock from "ProductVariant" where id='${vid}'`)) === codStock - 3);
  check("Livraison : panier vidé", (await p.getByTestId("cart-button").getAttribute("aria-label")).includes("0 article"));
  const log2 = require("fs").readFileSync(process.argv[2], "utf8");
  check("Livraison : email de confirmation", log2.includes(`Confirmation de votre commande ${n5}`) && log2.includes("paiement à la livraison"));
  await ctx.close();

  await browser.close();
  console.log(`\n${pass} OK, ${fail} échec(s)`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
