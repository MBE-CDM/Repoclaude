package ma.eqdom.middleware.moteur;

import ma.eqdom.middleware.moteur.modele.DefinitionFlux;
import org.junit.jupiter.api.Test;

import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** Pour chaque flux : la table exécutable (transcos) reproduit exactement la table de correspondance de la fiche (referentiels, § 7). */
class ReferentielsTest {

    public static Map<String, String> attendu(DefinitionFlux.Referentiel r) {
        // Clé simple (« Type contrat ») ou composée (« Code banque + Motif banque (Sort) » → 007|20)
        var cles = java.util.Arrays.stream(r.colonneCle().split(" \\+ ")).map(c -> r.colonnes().indexOf(c)).toList();
        int val = r.colonnes().indexOf(r.colonneValeur());
        assertThat(cles).as("colonne(s) clé « %s »", r.colonneCle()).doesNotContain(-1);
        assertThat(val).as("colonne valeur « %s »", r.colonneValeur()).isNotNegative();
        Map<String, String> m = new LinkedHashMap<>();
        for (var l : r.lignes()) {
            String k = String.join("|", cles.stream().map(i -> l.get(i).replace("(vide)", "").trim()).toList()), v = l.get(val);
            if (v.equals("—") || v.equals("-")) v = "";   // « — » : rien à transmettre
            String choisi = r.choix() == null ? null : r.choix().get(k);
            if (choisi == null) assertThat(v).as("« %s » porte plusieurs codes : indiquer le code retenu dans « choix »", v).doesNotContainPattern("\\s(et|ou)\\s|/|,");
            else assertThat(v.split("\\s+|/|,")).as("le code retenu pour %s doit figurer dans la fiche (« %s »)", k, v).contains(choisi);
            m.putIfAbsent(k, choisi == null ? v : choisi);   // doublon de la fiche : la première ligne fait foi (signalé en note)
        }
        return m;
    }

    @Test void lesTablesExecutablesSontConformesAuxTablesDesFiches() {
        var registre = new RegistreFlux(Path.of("target/aucun-flux-importe"));
        int verifiees = 0;
        for (DefinitionFlux d : registre.tous()) {
            if (d.referentiels() == null) continue;
            for (var e : d.referentiels().entrySet()) {
                assertThat(d.transcos()).as("%s : table exécutable « %s »", d.code(), e.getKey()).containsKey(e.getKey());
                assertThat(d.transcos().get(e.getKey())).as("%s : « %s » conforme au § 7 de la fiche", d.code(), e.getKey())
                        .containsExactlyInAnyOrderEntriesOf(attendu(e.getValue()));
                verifiees++;
            }
        }
        assertThat(verifiees).as("FPAY01 et FPAY05 portent la table du § 7").isGreaterThanOrEqualTo(2);
    }

    @Test void fpay01TranscodeChaqueTypeDeContratDuParagraphe7() {
        var def = new RegistreFlux(Path.of("target/aucun-flux-importe")).get("FPAY01").orElseThrow();
        String modele = "{\"eventId\":\"550e8400-e29b-41d4-a716-4466554400%s\",\"country\":\"MA\",\"ProjectID\":1,\"companyID\":\"EQDOM\",\"contractId\":1,\"customerId\":1,"
                + "\"lastName\":\"X\",\"postalAddress\":\"Y\",\"Iban\":\"007780000123456789012345\",\"eventcode\":\"NAT01\",\"Maturity\":{\"duedate\":\"2026-11-20\"},"
                + "\"dueDate\":\"2026-11-20\",\"maturityAmount\":10,\"directDebitId\":%s,\"presentationType\":\"INITIAL\",\"contractType\":%s}";
        Map<String, String> attendu = new LinkedHashMap<>(Map.of("\"301\"", "CA", "\"302\"", "CM", "\"303\"", "CP", "\"304\"", "CP", "\"305\"", "CP", "\"306\"", "CP", "\"401\"", "LA", "\"402\"", "LA", "303", "CP"));
        int i = 10;
        for (var e : attendu.entrySet()) {
            var t = new MoteurTest(def, Map.of("dateTraitement", "2026-11-16T21:00:00")).traiterMessage(String.format(modele, i, i++, e.getKey()), 1, k -> true);
            assertThat(t.unite().statut).as("contractType %s", e.getKey()).isEqualTo("ACCEPTE");
            assertThat(t.ligne().get("typ_prd")).as("contractType %s", e.getKey()).isEqualTo(e.getValue());
        }
        for (String inconnu : new String[]{"\"999\"", "\"307\"", "\"CP\"", "\"\""}) {
            var t = new MoteurTest(def, Map.of("dateTraitement", "2026-11-16T21:00:00")).traiterMessage(String.format(modele, 99, 99, inconnu), 1, k -> true);
            assertThat(t.unite().statut).as("contractType %s", inconnu).isEqualTo("REJETE");
            assertThat(t.unite().code).as("contractType %s", inconnu).isIn("FPAY01-E004", "FPAY01-E002");
        }
    }
}
