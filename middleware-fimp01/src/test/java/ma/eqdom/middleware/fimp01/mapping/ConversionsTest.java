package ma.eqdom.middleware.fimp01.mapping;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** RT04 – conversions techniques. */
class ConversionsTest {
    private static final BigDecimal MILLE = new BigDecimal("1000");

    @Test void montantsDivisesParMilleAvecArrondiHalfUp() {
        assertThat(Conversions.format(Conversions.montant("000000000001000000", MILLE))).isEqualTo("1000.00");
        assertThat(Conversions.format(Conversions.montant("1005", MILLE))).isEqualTo("1.01");   // 1.005 → 1.01 (HALF_UP)
        assertThat(Conversions.format(Conversions.montant("1004", MILLE))).isEqualTo("1.00");
        assertThat(Conversions.format(Conversions.montant(new BigDecimal("1235"), MILLE))).isEqualTo("1.24");
        assertThat(Conversions.format(Conversions.montant("0", MILLE))).isEqualTo("0.00");
        assertThat(Conversions.format(Conversions.montant("000000000000000000", MILLE))).isEqualTo("0.00");
        assertThat(Conversions.format(Conversions.montant(5L, MILLE))).isEqualTo("0.01");
    }

    @Test void grandesValeursSansPerteNiNotationScientifique() {
        // 9(15)V9(3) maximal : 999 999 999 999 999,999
        assertThat(Conversions.format(Conversions.montant("999999999999999999", MILLE))).isEqualTo("1000000000000000.00");
        assertThat(Conversions.format(Conversions.montant("123456789012345678", MILLE))).isEqualTo("123456789012345.68");
        assertThat(Conversions.format(Conversions.montant(new BigDecimal("1E+6"), MILLE))).isEqualTo("1000.00");
    }

    @Test void montantVideOuInvalide() {
        assertThat(Conversions.montant(null, MILLE)).isNull();
        assertThat(Conversions.montant("  ", MILLE)).isNull();
        assertThatThrownBy(() -> Conversions.montant("12A", MILLE)).isInstanceOf(Conversions.ConversionException.class);
    }

    @Test void dates() {
        assertThat(Conversions.iso(Conversions.date("20250114"))).isEqualTo("2025-01-14");
        assertThat(Conversions.iso(Conversions.date(20250114))).isEqualTo("2025-01-14");
        assertThat(Conversions.iso(Conversions.date(new BigDecimal("20240501")))).isEqualTo("2024-05-01");
        assertThat(Conversions.iso(Conversions.date(java.sql.Date.valueOf(LocalDate.of(2024, 2, 29))))).isEqualTo("2024-02-29");
        assertThat(Conversions.date("00000000")).isNull();
        assertThat(Conversions.date(0)).isNull();
        assertThat(Conversions.date(null)).isNull();
        assertThatThrownBy(() -> Conversions.date("20250230")).isInstanceOf(Conversions.ConversionException.class);
        assertThatThrownBy(() -> Conversions.date("2025-01-14")).isInstanceOf(Conversions.ConversionException.class);
        assertThatThrownBy(() -> Conversions.date("202501")).isInstanceOf(Conversions.ConversionException.class);
    }

    @Test void identifiantsEtTexte() {
        assertThat(Conversions.sansZerosTete("000000000998877")).isEqualTo("998877");
        assertThat(Conversions.sansZerosTete(new BigDecimal("1"))).isEqualTo("1");
        assertThat(Conversions.sansZerosTete("0000000")).isEqualTo("0");
        // Seul le remplissage CHAR à droite est retiré : pas de trim de tête, pas de changement de casse.
        assertThat(Conversions.texte("DOS-01      ")).isEqualTo("DOS-01");
        assertThat(Conversions.texte("  agence casa")).isEqualTo("  agence casa");
    }

    @Test void telephoneAuFormatInternational() {
        assertThat(Conversions.telephone("0600000000", "+212")).isEqualTo("+212600000000");
        assertThat(Conversions.telephone("+212600000000", "+212")).isEqualTo("+212600000000");
        assertThat(Conversions.telephone("06 00 00 00 00", "+212")).isEqualTo("06 00 00 00 00"); // pas de reformatage : le Hub juge
        assertThat(Conversions.telephone("", "+212")).isEmpty();
    }

    @Test void expressionsExtraction() {
        assertThat(ExpressionsExtraction.statut(new BigDecimal("200.00"), new BigDecimal("800.00"))).isEqualTo("PARTIEL_PAYE");
        assertThat(ExpressionsExtraction.statut(BigDecimal.ZERO, new BigDecimal("800.00"))).isEqualTo("IMPAYE");
        assertThat(ExpressionsExtraction.statut(new BigDecimal("1000.00"), new BigDecimal("0.00"))).isEqualTo("PAYE");
        assertThat(ExpressionsExtraction.statut(null, BigDecimal.ONE)).isEmpty();
        assertThat(ExpressionsExtraction.nbJours(LocalDate.of(2025, 1, 24), LocalDate.of(2025, 1, 14))).isEqualTo("10");
        assertThat(ExpressionsExtraction.nbJours(LocalDate.of(2025, 1, 24), LocalDate.of(2025, 2, 14))).isEqualTo("0");
        assertThat(ExpressionsExtraction.nbJours(LocalDate.of(2025, 3, 1), LocalDate.of(2024, 3, 1))).isEqualTo("365");
        assertThat(ExpressionsExtraction.nbJours(null, LocalDate.of(2025, 1, 1))).isEmpty();
    }
}
