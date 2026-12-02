/* Tests de bout en bout — authentification et rôles (étape 2). Base de données seedée requise. */
const { chromium } = require("playwright");
const fs = require("fs");
// Usage : SMTP_HOST= npx next start -p 3100 > server.log 2>&1 &  puis  node tests/e2e/auth.cjs server.log
// (le lien de réinitialisation est lu dans les logs serveur, SMTP désactivé)
const B = process.env.BASE_URL ?? "http://localhost:3100";
const LOG = process.argv[2];
let pass = 0, fail = 0;
const check = (name, cond, extra = "") => { cond ? pass++ : fail++; console.log(`${cond ? "✅" : "❌"} ${name}${cond ? "" : "  → " + extra}`); };

/** Attend la fin d'un envoi de formulaire : changement d'URL ou message affiché. */
async function settle(page, before) {
  await Promise.race([
    page.waitForURL((u) => u.toString() !== before, { timeout: 15000 }),
    page.locator('[data-slot=alert]').first().waitFor({ timeout: 15000 }),
  ]).catch(() => {});
  await page.waitForLoadState("load");
}

async function login(page, url, email, password) {
  await page.goto(url);
  await page.fill('input[name=email]', email);
  await page.fill('input[name=password]', password);
  const before = page.url();
  await page.click('button[type=submit]');
  await settle(page, before);
}
(async () => {
  const browser = await chromium.launch({ args: ["--host-resolver-rules=MAP localhost 127.0.0.1"] });
  const ctx = () => browser.newContext();

  // 1-2 redirections middleware
  let c = await ctx(); let p = await c.newPage();
  await p.goto(B + "/compte"); check("/compte non connecté → /connexion", p.url().includes("/connexion?callbackUrl=%2Fcompte"), p.url());
  await p.goto(B + "/admin/commandes"); check("/admin non connecté → /admin/login", p.url().includes("/admin/login?callbackUrl=%2Fadmin%2Fcommandes"), p.url());

  // 3 mauvais mot de passe
  await login(p, B + "/connexion", "yasmine@example.com", "mauvais123");
  check("Mauvais mot de passe → message FR", (await p.textContent("body")).includes("Email ou mot de passe incorrect."), p.url());
  check("Email conservé après erreur", (await p.inputValue("input[name=email]")) === "yasmine@example.com");

  // 4 bon mot de passe
  await login(p, B + "/connexion", "yasmine@example.com", "Client123!");
  check("Connexion client → /compte", p.url() === B + "/compte" && (await p.textContent("h1")).includes("Yasmine"), p.url());
  await p.goto(B + "/connexion"); check("Client connecté sur /connexion → /compte", p.url() === B + "/compte", p.url());
  // 5 client vers /admin
  await p.goto(B + "/admin"); check("Client sur /admin → refusé", p.url().includes("/admin/login?error=not_staff") && (await p.textContent("body")).includes("réservé à l'équipe"), p.url());
  // déconnexion
  await p.goto(B + "/compte"); await p.click("text=Se déconnecter"); await p.waitForURL(B + "/");
  await p.goto(B + "/compte"); check("Déconnexion effective", p.url().includes("/connexion"), p.url());
  await c.close();

  // 6 client sur le login admin
  c = await ctx(); p = await c.newPage();
  await login(p, B + "/admin/login", "julien@example.com", "Client123!");
  check("Client sur /admin/login → refusé", (await p.textContent("body")).includes("réservé à l'équipe") && p.url().includes("/admin/login"), p.url());
  await c.close();

  // 7 manager
  c = await ctx(); p = await c.newPage();
  await login(p, B + "/admin/login", "manager@boutique.ma", "Client123!");
  check("Manager → /admin", p.url() === B + "/admin", p.url());
  const nav = await p.locator("aside nav").textContent();
  check("Manager : menu Produits oui / Paramètres non", nav.includes("Produits") && !nav.includes("Paramètres"));
  await p.goto(B + "/admin/parametres"); check("Manager sur /admin/parametres → interdit", p.url().includes("/admin?error=forbidden") && (await p.textContent("body")).includes("droits nécessaires"), p.url());
  await p.goto(B + "/admin/utilisateurs"); check("Manager sur /admin/utilisateurs → interdit", p.url().includes("error=forbidden"), p.url());
  await c.close();

  // 8 admin + callbackUrl
  c = await ctx(); p = await c.newPage();
  await p.goto(B + "/admin/parametres");
  await p.fill('input[name=email]', "admin@boutique.ma"); await p.fill('input[name=password]', "Admin123!");
  { const b0 = p.url(); await p.click('button[type=submit]'); await settle(p, b0); }
  check("Admin → retour sur callbackUrl /admin/parametres (404 en attendant l'étape 3)", p.url() === B + "/admin/parametres", p.url());
  await c.close();

  // 9 open redirect
  c = await ctx(); p = await c.newPage();
  await login(p, B + "/connexion?callbackUrl=//evil.com", "julien@example.com", "Client123!");
  check("callbackUrl //evil.com ignoré", p.url() === B + "/compte", p.url());
  await c.close();

  // 10 inscription
  c = await ctx(); p = await c.newPage();
  await p.goto(B + "/inscription");
  await p.fill("input[name=firstName]", "Nadia"); await p.fill("input[name=lastName]", "Test");
  await p.fill("input[name=email]", "yasmine@example.com"); await p.fill("input[name=password]", "court");
  await p.fill("input[name=confirmPassword]", "autre"); { const b0 = p.url(); await p.click("button[type=submit]"); await settle(p, b0); }
  const t = await p.textContent("body");
  check("Inscription : erreurs de validation FR", t.includes("au moins 8 caractères") && t.includes("ne correspondent pas"), t.slice(0, 300));
  await p.fill("input[name=password]", "Motdepasse1"); await p.fill("input[name=confirmPassword]", "Motdepasse1");
  await p.click("button[type=submit]"); await p.getByText("Un compte existe déjà avec cet email.").first().waitFor({ timeout: 10000 }).catch(() => {});
  check("Inscription : email déjà utilisé", (await p.textContent("body")).includes("Un compte existe déjà"));
  await p.fill("input[name=email]", "nouveau@example.com"); await p.fill("input[name=phone]", "06 12 34 56 78");
  await p.fill("input[name=password]", "Motdepasse1"); await p.fill("input[name=confirmPassword]", "Motdepasse1");
  await p.click("button[type=submit]"); await p.waitForURL(B + "/compte");
  check("Inscription OK + connexion auto", (await p.textContent("h1")).includes("Nadia"));
  await c.close();

  // 11 mot de passe oublié
  c = await ctx(); p = await c.newPage();
  await p.goto(B + "/mot-de-passe-oublie"); await p.fill("input[name=email]", "inconnu@example.com");
  { const b0 = p.url(); await p.click("button[type=submit]"); await settle(p, b0); }
  check("Mot de passe oublié : email inconnu → même message", (await p.textContent("body")).includes("Si un compte existe"));
  await p.goto(B + "/mot-de-passe-oublie"); await p.fill("input[name=email]", "nouveau@example.com");
  { const b0 = p.url(); await p.click("button[type=submit]"); await settle(p, b0); }
  await new Promise((r) => setTimeout(r, 500));
  const m = fs.readFileSync(LOG, "utf8").match(/reinitialiser-mot-de-passe\?token=([\w-]+)/g);
  const link = m && m[m.length - 1];
  check("Lien de réinitialisation émis (console dev)", !!link);
  await p.goto(B + "/" + link); await p.fill("input[name=password]", "Nouveau2026"); await p.fill("input[name=confirmPassword]", "Nouveau2026");
  { const b0 = p.url(); await p.click("button[type=submit]"); await settle(p, b0); }
  check("Réinitialisation OK", (await p.textContent("body")).includes("a été modifié"));
  await p.goto(B + "/" + link); check("Lien à usage unique", (await p.textContent("body")).includes("invalide ou a expiré"));
  await login(p, B + "/connexion", "nouveau@example.com", "Nouveau2026");
  check("Connexion avec le nouveau mot de passe", p.url() === B + "/compte", p.url());
  await c.close();

  // 12 limitation des tentatives
  c = await ctx(); p = await c.newPage();
  for (let i = 0; i < 5; i++) await login(p, B + "/connexion", "julien@example.com", "faux" + i + "xx");
  await login(p, B + "/connexion", "julien@example.com", "Client123!");
  check("6e tentative bloquée même avec le bon mot de passe", (await p.textContent("body")).includes("Trop de tentatives"), p.url());
  await c.close();

  // 13 compte désactivé
  const { execSync } = require("child_process");
  const DB = "postgresql://postgres:postgres@localhost/boutique";
  const sql = (q) => execSync("psql " + DB + " -qc " + JSON.stringify(q));
  sql('delete from "LoginAttempt"; update "User" set active=false where email=\'julien@example.com\';');
  c = await ctx(); p = await c.newPage();
  await login(p, B + "/connexion", "julien@example.com", "Client123!");
  check("Compte désactivé → refusé", (await p.textContent("body")).includes("Ce compte est désactivé"), p.url());
  sql('update "User" set active=true where email=\'julien@example.com\'; delete from "LoginAttempt";');
  await c.close();

  // 14 CSRF : POST direct sur l'endpoint Auth.js sans jeton CSRF
  const res = await fetch(B.replace("localhost", "127.0.0.1") + "/api/auth/callback/credentials", {
    method: "POST", redirect: "manual",
    headers: { "content-type": "application/x-www-form-urlencoded", origin: "https://evil.example" },
    body: "email=yasmine%40example.com&password=Client123%21",
  });
  const loc = res.headers.get("location") || "";
  const setCookie = res.headers.get("set-cookie") || "";
  check("POST Auth.js sans jeton CSRF → rejeté, pas de session", loc.includes("MissingCSRF") && !setCookie.includes("session-token"), loc);

  await browser.close();
  console.log(`\n${pass} OK, ${fail} échec(s)`);
  process.exit(fail ? 1 : 0);
})();
