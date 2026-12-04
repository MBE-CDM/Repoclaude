// Vérification de la signature CMI : npx tsx tests/unit/cmi-hash.check.ts
import crypto from "node:crypto";
import { cmiHash, createCmiGateway } from "../../src/features/payment/cmi";

const ok = (n: string, c: boolean) => console.log(c ? "✅" : "❌", n);
// Calcul de référence indépendant (même algorithme que l'exemple PHP officiel)
const params = { oid: "A|B", amount: "10.00", BillToName: "x\\y", clientid: "600", encoding: "UTF-8", Zeta: "z", alpha: "a" };
const plain = ["a", "10.00", "x\\\\y", "600", "A\\|B", "z"].join("|") + "|KEY";
const expected = crypto.createHash("sha512").update(plain).digest("base64");
ok("Tri insensible à la casse, échappement | et \\, encoding exclu", cmiHash(params, "KEY") === expected);

const gw = createCmiGateway({ clientId: "600", storeKey: "KEY", gatewayUrl: "https://x", storeType: "3D_PAY_HOSTING" });
const form = gw.createRedirect({ reference: "CMD-1-1", amount: 32900, email: "a@b.c", fullName: "A B", address: { line1: "1", city: "C", postalCode: "1", country: "MA" }, okUrl: "o", failUrl: "f", callbackUrl: "c", shopUrl: "s" });
ok("Montant formaté 329.00 / devise 504", form.fields.amount === "329.00" && form.fields.currency === "504");
const cb = { ...form.fields, ProcReturnCode: "00", Response: "Approved", TransId: "T1", maskedCreditCard: "4000 00** **** 0002" } as Record<string, string>;
delete cb.HASH;
cb.HASH = cmiHash(cb, "KEY");
const r = gw.parseCallback(cb);
ok("Callback signé valide et approuvé", r.valid && r.approved && r.amount === 32900 && r.reference === "CMD-1-1");
ok("Aucune donnée de carte conservée", !JSON.stringify(r.raw).includes("4000"));
ok("Signature falsifiée rejetée", !gw.parseCallback({ ...cb, amount: "1.00" }).valid);
ok("Réponses CMI", gw.callbackResponse("accepted") === "ACTION=POSTAUTH" && gw.callbackResponse("invalid") === "FAILURE");
