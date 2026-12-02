package ma.eqdom.middleware.fimp01.extraction;

import ma.eqdom.middleware.fimp01.config.Fimp01Properties;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.DefaultResourceLoader;

import java.nio.file.Path;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** RT01 : requête versionnée, paramétrée ; liste de codes société développée ; noms de tables validés (PO-06). */
class RequeteSqlTest {
    private static Fimp01Properties props(String table, List<String> codes) {
        return new Fimp01Properties(Fimp01Properties.Pattern.BATCH_CSV, null,
                new Fimp01Properties.Extraction(null, codes, null, null, null, null, null, null),
                new Fimp01Properties.Infocentre("jdbc:x", null, null, null, table, null, null), null, null, null, null, null, null, Path.of("target"), null, null);
    }

    @Test void parametresLiesEtListeDeveloppee() {
        var r = new RequeteSql(props("INFOC.STAPCNT", List.of("EQD", "EQ2")), new DefaultResourceLoader()).extraction(LocalDate.of(2025, 1, 24));
        assertThat(r.sql()).contains("FROM INFOC.STAPCNT i").contains("WHERE i.DATEXT = ?").contains("CODSOC IN (?, ?)")
                .contains("LEFT JOIN REF_CONTRAT").contains("ORDER BY i.NUMCNT, i.NUMECH, i.TYPECH").doesNotContain("EQD").doesNotContain("20250124");
        assertThat(r.parametres()).containsExactly(20250124L, "EQD", "EQ2");
        var d = new RequeteSql(props("STAPCNT", List.of("EQD")), new DefaultResourceLoader()).disponibilite(LocalDate.of(2025, 1, 24));
        assertThat(d.parametres()).containsExactly(20250124L, "EQD");
    }

    @Test void nomDeTableInjecteRefuse() {
        assertThatThrownBy(() -> new RequeteSql(props("STAPCNT; DROP TABLE X", List.of("EQD")), new DefaultResourceLoader()).extraction(LocalDate.of(2025, 1, 24)))
                .hasMessageContaining("Nom de table invalide");
    }
}
