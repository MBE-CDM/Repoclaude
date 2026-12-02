package ma.eqdom.middleware.fimp01.mapping;

import ma.eqdom.middleware.fimp01.Donnees;
import ma.eqdom.middleware.fimp01.controle.Anomalie;
import ma.eqdom.middleware.fimp01.controle.DetecteurDoublon;
import ma.eqdom.middleware.fimp01.supervision.CodeErreur;
import org.junit.jupiter.api.Test;

import java.nio.file.Path;
import java.util.HashMap;

import static ma.eqdom.middleware.fimp01.mapping.ColonneHub.*;
import static org.assertj.core.api.Assertions.assertThat;

/** Mapping § 6, transcodifications § 7, contrôles de présence § 8. */
class MapperImpayeTest {
    private final MapperImpaye mapper = new MapperImpaye(Donnees.props(Path.of("target/tmp")));

    @Test void tableDeclarativeCompleteEtDansLOrdreDuCi() {
        assertThat(mapper.table().keySet()).containsExactly(ColonneHub.values());
        assertThat(ColonneHub.NOMS).hasSize(27).startsWith("id_impaye", "numero_echeance").endsWith("date_signature_contrat", "rib").contains("Client_type");
    }

    @Test void exempleDeLaFicheSansAnomalie() {
        LigneHub l = mapper.mapper(Donnees.exemple(), 1);
        assertThat(l.anomalies()).isEmpty();
        assertThat(l.get(ID_IMPAYE)).isEqualTo("998877-1-ECH");
        assertThat(l.get(NUMERO_ECHEANCE)).isEqualTo("ECH-2025-0001");
        assertThat(l.get(NUMERO_CONTRAT)).isEqualTo("998877");
        assertThat(l.get(MONTANT_INITIAL_ECHEANCE)).isEqualTo("1000.00");
        assertThat(l.get(NB_JOURS_IMPAYE)).isEqualTo("10");
        assertThat(l.get(STATUT_IMPAYE)).isEqualTo("PARTIEL_PAYE");
        assertThat(l.get(TYPE_PRODUIT)).isEqualTo("AUTO");
        assertThat(l.get(TELEPHONE)).isEqualTo("+212600000000");
        assertThat(l.get(CLIENT_RS)).isEmpty();
    }

    @Test void numeroEcheanceSurQuatreChiffresMinimum() {
        assertThat(mapper.mapper(Donnees.exemple("NUMECH", "0012345"), 1).get(NUMERO_ECHEANCE)).isEqualTo("ECH-2025-12345"); // PO-02 : pas de troncature
        assertThat(mapper.mapper(Donnees.exemple("NUMECH", "0000042"), 1).get(NUMERO_ECHEANCE)).isEqualTo("ECH-2025-0042");
    }

    @Test void transcoTypeImpaye() {
        assertThat(mapper.mapper(Donnees.exemple("TYPECH", "FIR"), 1).get(TYPE_IMPAYE)).isEqualTo("INTERET");
        assertThat(mapper.mapper(Donnees.exemple("TYPECH", "FRS"), 1).get(TYPE_IMPAYE)).isEqualTo("FRAIS");
        assertThat(mapper.mapper(Donnees.exemple("TYPECH", "APU"), 1).get(TYPE_IMPAYE)).isEqualTo("AUTRE");
    }

    @Test void decheanceDuTermeSelonAtypec() {
        LigneHub l = mapper.mapper(Donnees.exemple("TYPECH", "DDT", "ATYPEC", "FIR"), 1);
        assertThat(l.get(TYPE_IMPAYE)).isEqualTo("INTERET");
        assertThat(l.get(ID_IMPAYE)).isEqualTo("998877-1-DDT");
        LigneHub sans = mapper.mapper(Donnees.exemple("TYPECH", "DDT", "ATYPEC", null), 2);
        assertThat(sans.get(TYPE_IMPAYE)).isEmpty();
        assertThat(sans.anomalies()).extracting(Anomalie::code, Anomalie::champ).containsExactly(org.assertj.core.groups.Tuple.tuple(CodeErreur.E003, "type_impaye"));
    }

    @Test void valeurHorsTableE004SansValeurParDefaut() {
        LigneHub l = mapper.mapper(Donnees.exemple("TYPECH", "XYZ", "CODE_PRODUIT", "CM"), 7);
        assertThat(l.get(TYPE_IMPAYE)).isEmpty();
        assertThat(l.get(TYPE_PRODUIT)).isEmpty();
        assertThat(l.anomalies()).allMatch(a -> a.code() == CodeErreur.E004 && a.idImpaye().equals("998877-1-XYZ") && a.numeroLigne() == 7)
                .extracting(Anomalie::champ).containsExactlyInAnyOrder("type_impaye", "type_produit");
    }

    @Test void personneMoraleChampsConditionnels() {
        LigneHub l = mapper.mapper(Donnees.exemple("NATURE_PERSONNE", "PM", "RAISON_SOCIALE", "ACME SARL", "RC", "12345", "CENTRE_RC", "CASA"), 1);
        assertThat(l.get(CLIENT_TYPE)).isEqualTo("MORAL");
        assertThat(l.get(CLIENT_NOM)).isEmpty();
        assertThat(l.get(CLIENT_PRENOM)).isEmpty();
        assertThat(l.get(CLIENT_RS)).isEqualTo("ACME SARL");
        assertThat(l.anomalies()).isEmpty();
        LigneHub incomplet = mapper.mapper(Donnees.exemple("NATURE_PERSONNE", "PM", "RAISON_SOCIALE", null, "RC", null, "CENTRE_RC", "CASA"), 2);
        assertThat(incomplet.anomalies()).extracting(Anomalie::champ).containsExactlyInAnyOrder("client_rs", "client_rc");
    }

    @Test void personnePhysiqueNomPrenomObligatoires() {
        LigneHub l = mapper.mapper(Donnees.exemple("NOM", null, "PRENOM", ""), 1);
        assertThat(l.anomalies()).extracting(Anomalie::code, Anomalie::champ)
                .containsExactlyInAnyOrder(org.assertj.core.groups.Tuple.tuple(CodeErreur.E003, "client_nom"), org.assertj.core.groups.Tuple.tuple(CodeErreur.E003, "client_prenom"));
    }

    @Test void ligneSansReferentielTransmiseAvecColonnesVides() {
        var m = new HashMap<>(Donnees.exempleFiche());
        for (String k : new String[]{"DOSSIER", "CODE_PRODUIT", "CODE_AGENT", "AGENCE_ORIGINE", "DATE_SIGNATURE", "RIB_PRELEVEMENT", "NATURE_PERSONNE", "NOM", "PRENOM", "CIN", "EMAIL", "TELEPHONE", "RIB_PRINCIPAL"}) m.put(k, null);
        LigneHub l = mapper.mapper(Donnees.ligne(m), 1);
        assertThat(l.get(ID_IMPAYE)).isEqualTo("998877-1-ECH");
        assertThat(l.get(MONTANT_RESTANT_DU)).isEqualTo("800.00");
        assertThat(l.anomalies()).allMatch(a -> a.code() == CodeErreur.E003).extracting(Anomalie::champ)
                .contains("dossier", "type_produit", "Client_type", "client_cin", "email", "telephone", "rib", "date_signature_contrat");
    }

    @Test void dateOuMontantInvalideColonneVideEtE003() {
        LigneHub l = mapper.mapper(Donnees.exemple("DATIMP", "20251399", "MNTREG", "ABC"), 1);
        assertThat(l.get(DATE_PREMIER_IMPAYE)).isEmpty();
        assertThat(l.get(MONTANT_DEJA_PAYE)).isEmpty();
        assertThat(l.get(STATUT_IMPAYE)).isEmpty(); // expression non calculable : pas de valeur inventée
        assertThat(l.anomalies()).extracting(Anomalie::champ).containsExactlyInAnyOrder("date_premier_impaye", "montant_deja_paye", "statut_impaye");
        LigneHub zero = mapper.mapper(Donnees.exemple("DATECH", "00000000"), 2);
        assertThat(zero.get(DATE_ECHEANCE)).isEmpty();
        assertThat(zero.get(NUMERO_ECHEANCE)).isEmpty();
        assertThat(zero.anomalies()).extracting(Anomalie::code).containsOnly(CodeErreur.E003);
    }

    @Test void expressionsFourniesParUneVueSontPrioritaires() {
        LigneHub l = mapper.mapper(Donnees.exemple("STATUT_IMPAYE", "IMPAYE", "NB_JOURS_IMPAYE", new java.math.BigDecimal("42")), 1);
        assertThat(l.get(STATUT_IMPAYE)).isEqualTo("IMPAYE");
        assertThat(l.get(NB_JOURS_IMPAYE)).isEqualTo("42");
    }

    @Test void aucuneRegleMetierDeFormat() {
        // CIN, email, RIB non conformes : transmis tels quels, sans anomalie (contrôles du Hub).
        LigneHub l = mapper.mapper(Donnees.exemple("CIN", "123", "EMAIL", "pas-un-email", "RIB_PRINCIPAL", "12"), 1);
        assertThat(l.anomalies()).isEmpty();
        assertThat(l.get(CLIENT_CIN)).isEqualTo("123");
        assertThat(l.get(EMAIL)).isEqualTo("pas-un-email");
    }

    @Test void doublonsAdjacents() {
        DetecteurDoublon d = new DetecteurDoublon();
        assertThat(d.estDoublon("1-1-ECH")).isFalse();
        assertThat(d.estDoublon("1-1-ECH")).isTrue();
        assertThat(d.estDoublon("1-2-ECH")).isFalse();
        assertThat(d.estDoublon("")).isFalse();
        assertThat(d.estDoublon("")).isFalse();
    }
}
