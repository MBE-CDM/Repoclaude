package ma.eqdom.middleware.moteur.fiche;

import ma.eqdom.middleware.moteur.MoteurTest;
import ma.eqdom.middleware.moteur.RegistreFlux;
import ma.eqdom.middleware.moteur.modele.DefinitionFlux.Connecteur;
import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** Détection du pattern et génération d'un brouillon de flux à partir des fiches .docx réelles. */
class ImportFicheTest {

    static ImportFiche.Resultat importer(String fiche) throws Exception {
        try (var in = ImportFicheTest.class.getResourceAsStream("/fiches/" + fiche + ".docx")) { return ImportFiche.importer(in, fiche + ".docx"); }
    }

    @Test void detectionDesPatternsDesCinqFiches() throws Exception {
        Map<String, String[]> attendu = Map.of(
                "FIMP-01", new String[]{"FIMP01", "SQL", "BATCH_CSV", "N lignes → 1 fichier"},
                "FPAY-01", new String[]{"FPAY01", "RABBITMQ_JSON", "BATCH_CSV", "N messages → 1 lot"},
                "FPAY-05", new String[]{"FPAY05", "RABBITMQ_JSON", "BATCH_CSV", "N messages → 1 lot"},
                "FPAY-02", new String[]{"FPAY02", "BATCH_CSV", "REST_JSON", "1 lot → N appels API"},
                "FPAY-06", new String[]{"FPAY06", "REST_JSON", "REST_JSON", "1 appel → 3 API chaînées"});
        for (var e : attendu.entrySet()) {
            var r = importer(e.getKey());
            var d = r.definition();
            System.out.println("== " + e.getKey() + " " + d.pattern() + " stats=" + r.statistiques() + "\n   avertissements=" + r.avertissements());
            assertThat(d.code()).isEqualTo(e.getValue()[0]);
            assertThat(d.pattern().entree()).isEqualTo(Connecteur.valueOf(e.getValue()[1]));
            assertThat(d.pattern().sortie()).isEqualTo(Connecteur.valueOf(e.getValue()[2]));
            assertThat(d.pattern().cardinalite()).isEqualTo(e.getValue()[3]);
            assertThat(d.statut()).isEqualTo("BROUILLON");
            assertThat(d.erreurs()).isNotEmpty();
            RegistreFlux.lire(RegistreFlux.ecrire(d)); // le brouillon est un YAML relisible
        }
    }

    @Test void brouillonsFpay01Et05ReproduisentLExempleDeLaFicheSansRetouche() throws Exception {
      for (String fiche : new String[]{"FPAY-01", "FPAY-05"}) {
        var d = importer(fiche).definition();
        assertThat(d.mapping()).hasSize(25);
        assertThat(d.exemples()).hasSize(1);
        var ex = d.exemples().get(0);
        var r = new MoteurTest(d, Map.of("dateTraitement", "2026-11-16T21:00:00", "exemple", ex.nom())).executer(ex.entree());
        System.out.println(r.sorties.isEmpty() ? r.resume : r.sorties.get(0).contenu);
        assertThat(r.comparaisons).singleElement().satisfies(c -> assertThat(c.identique()).as(c.difference()).isTrue());
      }
    }

    @Test void paragraphe7DeFpay01ImporteAvecLibellesEtChoixTrace() throws Exception {
        var r = importer("FPAY-01");
        var d = r.definition();
        var ref = d.referentiels().get("typprd");
        assertThat(ref.colonnes()).containsExactly("Code produit", "Libellé court Produit", "Type contrat", "Libellé court type contrat", "Libellé long type contrat");
        assertThat(ref.lignes()).hasSize(8);
        assertThat(ref.colonneCle()).isEqualTo("Type contrat");
        assertThat(ref.colonneValeur()).isEqualTo("Code produit");
        assertThat(ref.choix()).containsOnlyKeys("303", "304", "305", "306").containsValue("CP");
        assertThat(ref.pointOuvert()).contains("CP_SG");
        assertThat(r.avertissements()).anyMatch(a -> a.contains("CP et CP_SG") && a.contains("303"));
        var livree = new ma.eqdom.middleware.moteur.RegistreFlux(java.nio.file.Path.of("target/aucun-flux-importe")).get("FPAY01").orElseThrow();
        assertThat(d.transcos().get("typprd")).containsExactlyInAnyOrderEntriesOf(livree.transcos().get("typeContrat"));
        assertThat(ReferentielsTestAcces.attendu(ref)).containsExactlyInAnyOrderEntriesOf(d.transcos().get("typprd"));
    }

    /** FPAY-02 : table des motifs à clé composée (code banque + motif banque) et table des sorts à deux cibles (action / statusCode). */
    @Test void paragraphe7DeFpay02TableDesMotifsACleComposee() throws Exception {
        var r = importer("FPAY-02");
        var d = r.definition();
        var motifs = d.transcos().get("rejectedReason");
        assertThat(motifs).hasSize(155).containsEntry("007|20", "001").containsEntry("007|12", "003").containsEntry("350|", "004");
        assertThat(d.transcos().get("statusCode")).containsEntry("REJET", "IMP").containsEntry("REMISE", "ENC").containsEntry("REUSSI", "");
        assertThat(d.transcos().get("action")).containsEntry("REUSSI", "PAYMENT").containsEntry("REJET", "STATUS");
        var regles = d.sortie().etapes().get(0).corps();
        assertThat(regles).anyMatch(x -> "rejectedReason".equals(x.cible()) && "{code_banque_recouv}|{code_retour_bq}".equals(x.modele()) && x.source() == null);
        assertThat(regles).anyMatch(x -> "statusCode".equals(x.cible()) && "libelle_sort".equals(x.source()));
        assertThat(d.referentiels().get("rejectedReason").lignes()).hasSize(158);
        assertThat(r.avertissements()).anyMatch(a -> a.contains("« 350| »") && a.contains("004, 003"));
        var livree = new ma.eqdom.middleware.moteur.RegistreFlux(java.nio.file.Path.of("target/aucun-flux-importe")).get("FPAY02").orElseThrow();
        assertThat(motifs).containsExactlyInAnyOrderEntriesOf(livree.transcos().get("motifs"));
        assertThat(d.transcos().get("statusCode")).containsExactlyInAnyOrderEntriesOf(livree.transcos().get("sortStatut"));
        for (var e : d.referentiels().entrySet())
            assertThat(ReferentielsTestAcces.attendu(e.getValue())).as(e.getKey()).containsExactlyInAnyOrderEntriesOf(d.transcos().get(e.getKey()));
    }

    /** Fiche où le code produit est « CP » et dont l'exemple ne permet pas de repérer la table : repérage par la section § 7. */
    @Test void paragraphe7TrouveSansExempleParLaSectionCorrespondance() throws Exception {
        var r = importer("FPAY-01-p7-CP-sans-exemple");
        var t = r.definition().transcos().get("typprd");
        assertThat(t).containsExactlyInAnyOrderEntriesOf(Map.of("301", "CA", "302", "CM", "303", "CP", "304", "CP", "305", "CP", "306", "CP", "401", "LA", "402", "LA"));
        var ref = r.definition().referentiels().get("typprd");
        assertThat(ref.colonneCle()).isEqualTo("Type contrat");
        assertThat(ref.colonneValeur()).isEqualTo("Code produit");
        assertThat(ref.lignes()).hasSize(8);
        assertThat(ref.choix()).isNull();
        assertThat(r.avertissements()).noneMatch(a -> a.contains("à renseigner"));
    }
}
