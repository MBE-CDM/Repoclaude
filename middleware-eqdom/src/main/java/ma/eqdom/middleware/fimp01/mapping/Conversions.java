package ma.eqdom.middleware.fimp01.mapping;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.format.ResolverStyle;

/** Conversions techniques RT04 – fonctions pures, sans règle métier. */
public final class Conversions {
    private static final DateTimeFormatter AAAAMMJJ = DateTimeFormatter.ofPattern("uuuuMMdd").withResolverStyle(ResolverStyle.STRICT);

    private Conversions() {}

    public static final class ConversionException extends RuntimeException {
        public ConversionException(String m) { super(m); }
    }

    public static boolean vide(Object v) {
        return v == null || (v instanceof String s && s.isBlank());
    }

    /** Montant 9(15)V9(3) ÷ diviseur, 2 décimales HALF_UP, point décimal, sans séparateur de milliers. */
    public static BigDecimal montant(Object brut, BigDecimal diviseur) {
        if (vide(brut)) return null;
        try {
            BigDecimal v = brut instanceof BigDecimal b ? b : new BigDecimal(brut.toString().trim());
            return v.divide(diviseur).setScale(2, RoundingMode.HALF_UP);
        } catch (NumberFormatException | ArithmeticException e) {
            throw new ConversionException("montant non numérique « " + brut + " »");
        }
    }

    public static String format(BigDecimal montant) { return montant == null ? "" : montant.toPlainString(); }

    /** Date AAAAMMJJ (numérique, texte ou date SQL) ; null si vide ou à zéro ; exception si invalide. */
    public static LocalDate date(Object brut) {
        if (vide(brut)) return null;
        if (brut instanceof java.sql.Date d) return d.toLocalDate();
        if (brut instanceof Timestamp t) return t.toLocalDateTime().toLocalDate();
        if (brut instanceof LocalDate l) return l;
        String s = brut instanceof BigDecimal b ? b.toPlainString() : brut.toString().trim();
        if (s.matches("0+")) return null;
        try {
            return LocalDate.parse(s, AAAAMMJJ);
        } catch (DateTimeParseException e) {
            throw new ConversionException("date « " + brut + " » non conforme à AAAAMMJJ");
        }
    }

    public static String iso(LocalDate d) { return d == null ? "" : d.toString(); }

    /** Identifiant numérique 9(n) sans zéros de tête (ex. 000000000998877 → 998877). */
    public static String sansZerosTete(Object brut) {
        if (vide(brut)) return "";
        String s = brut instanceof BigDecimal b ? b.toPlainString() : brut.toString().trim();
        return s.replaceFirst("^0+(?=\\d)", "");
    }

    /**
     * Valeur directe : seul le remplissage à droite des colonnes CHAR(n) est retiré.
     * Aucun autre reformatage (ni casse, ni trim des espaces de tête).
     */
    public static String texte(Object brut) {
        if (brut == null) return "";
        return brut.toString().replaceFirst("\\s+$", "");
    }

    /** Téléphone national 0XXXXXXXXX → indicatif international (+212XXXXXXXXX) ; toute autre valeur est transmise telle quelle. */
    public static String telephone(String v, String indicatif) {
        if (v == null || indicatif == null || indicatif.isBlank()) return v == null ? "" : v;
        return v.matches("0\\d{9}") ? indicatif + v.substring(1) : v;
    }
}
