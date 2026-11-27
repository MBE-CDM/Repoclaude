package ma.eqdom.middleware.fimp01.fichier;

import ma.eqdom.middleware.fimp01.Donnees;
import ma.eqdom.middleware.fimp01.config.Fimp01Properties;
import ma.eqdom.middleware.fimp01.livraison.ContextePhoto;
import ma.eqdom.middleware.fimp01.livraison.MessagesJson;
import ma.eqdom.middleware.fimp01.mapping.EnteteHub;
import ma.eqdom.middleware.fimp01.mapping.LigneHub;
import ma.eqdom.middleware.fimp01.mapping.MapperImpaye;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Golden files : à partir de l'exemple de la fiche (contrat 998877, échéance 14/01/2025, extraction 24/01/2025),
 * le fichier produit est EXACTEMENT celui de l'exemple du § 6 (sans la 28e colonne, retirée – PO-01),
 * octet pour octet : entête, ordre, casse, séparateur, encodage UTF-8, fins de ligne CRLF, pas de trailer.
 */
class GoldenFileTest {

    @Test
    void csvOctetPourOctet(@TempDir Path tmp) throws Exception {
        Fimp01Properties props = Donnees.props(tmp);
        Path f = tmp.resolve("impayes_20250124.csv");
        try (PhotoCsvWriter w = new PhotoCsvWriter(f, props.fichier())) {
            w.ecrire(new MapperImpaye(props).mapper(Donnees.exemple(), 1));
        }
        byte[] attendu = getClass().getResourceAsStream("/golden/impayes_20250124.csv").readAllBytes();
        assertThat(Files.readAllBytes(f)).isEqualTo(attendu);
        String texte = new String(attendu, StandardCharsets.UTF_8);
        assertThat(texte).doesNotStartWith("﻿").endsWith("\r\n").doesNotContain("\"");
        assertThat(texte.split("\r\n")[0]).isEqualTo(EnteteHub.ligne(props.fichier()));
        assertThat(texte.split("\r\n")[0].split(";")).hasSize(27);
        assertThat(NommageFichier.nom(LocalDate.of(2025, 1, 24))).isEqualTo("impayes_20250124.csv").matches(NommageFichier.MASQUE_HUB);
        assertThat(NommageFichier.temporaire(LocalDate.of(2025, 1, 24))).doesNotMatch(NommageFichier.MASQUE_HUB);
    }

    @Test
    void guillemetsOpenCsvUniquementSiNecessaire(@TempDir Path tmp) throws Exception {
        Fimp01Properties props = Donnees.props(tmp);
        Path f = tmp.resolve("impayes_20250124.csv");
        try (PhotoCsvWriter w = new PhotoCsvWriter(f, props.fichier())) {
            w.ecrire(new MapperImpaye(props).mapper(Donnees.exemple("DOSSIER", "DOS;01", "AGENCE_ORIGINE", "AGENCE \"CENTRE\""), 1));
        }
        String l = Files.readString(f).split("\r\n")[1];
        assertThat(l).contains(";\"DOS;01\";").contains(";\"AGENCE \"\"CENTRE\"\"\";");
        try (LecteurPhoto r = new LecteurPhoto(f, props.fichier())) {
            Map<String, String> m = r.next();
            assertThat(m.get("dossier")).isEqualTo("DOS;01");
            assertThat(m.get("agence_origine_contrat")).isEqualTo("AGENCE \"CENTRE\"");
        }
    }

    @Test
    void colonneSupplementaireRetablissableParConfiguration(@TempDir Path tmp) throws Exception {
        var base = Donnees.props(tmp);
        var fichier = new Fimp01Properties.Fichier(null, null, null, new Fimp01Properties.ColonneSupplementaire("colonne_28", "0.00"));
        Path f = tmp.resolve("impayes_20250124.csv");
        try (PhotoCsvWriter w = new PhotoCsvWriter(f, fichier)) { w.ecrire(new MapperImpaye(base).mapper(Donnees.exemple(), 1)); }
        String[] lignes = Files.readString(f).split("\r\n");
        assertThat(lignes[0]).endsWith(";rib;colonne_28");
        assertThat(lignes[1]).endsWith(";123456789012345678901234;0.00");
    }

    @Test
    void messagesJsonDeReference() throws Exception {
        var props = Donnees.props(Path.of("target"));
        LigneHub l = new MapperImpaye(props).mapper(Donnees.exemple(), 1);
        Map<String, String> ligne = new java.util.LinkedHashMap<>();
        l.valeurs().forEach((c, v) -> ligne.put(c.nom, v));
        var messages = new MessagesJson(Clock.fixed(Instant.parse("2025-01-25T06:00:00Z"), ZoneOffset.UTC));
        var ctx = new ContextePhoto(LocalDate.of(2025, 1, 24), "trace-1", "impayes_20250124.csv", 1, new BigDecimal("800.00"));
        String json = MessagesJson.JSON.writeValueAsString(messages.lot(ctx, 1, List.of(ligne)));
        String attendu = new String(getClass().getResourceAsStream("/golden/lot_20250124_000001.json").readAllBytes(), StandardCharsets.UTF_8).trim();
        assertThat(json).isEqualTo(attendu);
        assertThat(MessagesJson.JSON.writeValueAsString(messages.fin(ctx, 1)))
                .isEqualTo("{\"entete\":{\"flux\":\"FIMP01\",\"version\":\"1.0\",\"type\":\"FIN_PHOTO\",\"photoId\":\"FIMP01-20250124\",\"messageId\":\"FIMP01-20250124-FIN\",\"traceId\":\"trace-1\",\"dateArrete\":\"2025-01-24\",\"horodatage\":\"2025-01-25T06:00:00Z\"},\"nbLots\":1,\"nbLignes\":1,\"sommeRestantDu\":800.00}");
    }
}
