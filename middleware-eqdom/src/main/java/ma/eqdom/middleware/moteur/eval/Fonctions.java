package ma.eqdom.middleware.moteur.eval;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.format.ResolverStyle;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;

import static ma.eqdom.middleware.moteur.eval.ErreurTransformation.Categorie.FORMAT;
import static ma.eqdom.middleware.moteur.eval.ErreurTransformation.Categorie.STRUCTURE;
import static ma.eqdom.middleware.moteur.eval.ErreurTransformation.Categorie.TRANSCO;

/**
 * Catalogue des transformations utilisables dans les fiches de flux (colonne « Transfo »).
 * Chaque transformation est une fonction pure : valeur d'entrée + arguments → valeur de sortie.
 * Les règles propres à un flux et inexprimables par ce catalogue sont des extensions nommées (ex. statutImpaye).
 */
public final class Fonctions {

    @FunctionalInterface
    public interface Fonction { String appliquer(String valeur, List<String> args, Contexte ctx); }

    public record Description(String nom, String syntaxe, String role) {}

    private static final Map<String, Fonction> FONCTIONS = new LinkedHashMap<>();
    private static final List<Description> CATALOGUE = new ArrayList<>();

    private static void def(String nom, String syntaxe, String role, Fonction f) {
        FONCTIONS.put(nom, f);
        CATALOGUE.add(new Description(nom, syntaxe, role));
    }

    static {
        def("date", "date(formatEntree,formatSortie)", "Reformate une date (ex. date(yyyy-MM-dd,dd/MM/yyyy))", (v, a, c) -> {
            if (v.isEmpty() || v.matches("0+")) return "";
            return LocalDate.parse(v, strict(a.get(0))).format(DateTimeFormatter.ofPattern(a.get(1)));
        });
        def("format", "format(motif)", "Formate une date/heure technique (ex. {@dateTraitement|format(yyyyMMdd)})", (v, a, c) -> {
            if (v.isEmpty()) return "";
            return (v.length() <= 10 ? LocalDate.parse(v).atStartOfDay() : LocalDateTime.parse(v)).format(DateTimeFormatter.ofPattern(a.get(0)));
        });
        def("horodatage", "horodatage()", "Horodatage ISO 8601 UTC du traitement", (v, a, c) -> c.dateTraitement().withNano(0) + "Z");
        def("diviser", "diviser(n)", "Divise un montant (centimes ÷ 100, millièmes ÷ 1000)", (v, a, c) -> v.isEmpty() ? "" : nombre(v).divide(new BigDecimal(a.get(0))).toPlainString());
        def("decimal", "decimal(n)", "n décimales, arrondi HALF_UP, point décimal", (v, a, c) -> v.isEmpty() ? "" : nombre(v).setScale(Integer.parseInt(a.get(0)), RoundingMode.HALF_UP).toPlainString());
        def("sansZerosTete", "sansZerosTete()", "Retire les zéros de tête d'un identifiant numérique", (v, a, c) -> v.replaceFirst("^0+(?=\\d)", ""));
        def("completerGauche", "completerGauche(longueur,caractere)", "Complète à gauche jusqu'à la longueur (sans tronquer)", (v, a, c) -> {
            int n = Integer.parseInt(a.get(0)); String ch = a.size() > 1 ? a.get(1) : "0";
            return v.isEmpty() || v.length() >= n ? v : ch.repeat(n - v.length()) + v;
        });
        def("sousChaine", "sousChaine(debut,fin)", "Extrait une partie (ex. 3 premiers caractères : sousChaine(0,3))", (v, a, c) -> {
            int d = Integer.parseInt(a.get(0)), f = Integer.parseInt(a.get(1));
            if (v.isEmpty()) return "";
            if (v.length() < f) throw new ErreurTransformation(FORMAT, "longueur " + v.length() + " insuffisante pour sousChaine(" + d + "," + f + ")");
            return v.substring(d, f);
        });
        def("transco", "transco(table)", "Table de correspondance du § 7 ; valeur absente = rejet (aucune valeur par défaut)", (v, a, c) -> {
            if (v.isEmpty()) return "";
            Map<String, String> t = c.transco(a.get(0));
            if (!t.containsKey(v)) throw new ErreurTransformation(TRANSCO, "« " + v + " » absent de la table " + a.get(0));
            return t.get(v);
        });
        def("siEgal", "siEgal(valeur,autreChamp)", "Si la valeur vaut X, prend la valeur d'un autre champ (ex. DDT → ATYPEC)", (v, a, c) -> v.equals(a.get(0)) ? c.valeur(a.get(1)) : v);
        def("defaut", "defaut(valeur)", "Valeur par défaut si vide (ex. defaut(0.00))", (v, a, c) -> v.isEmpty() ? a.get(0) : v);
        def("vide", "vide()", "Toujours vide (renseigné par le système cible)", (v, a, c) -> "");
        def("majuscules", "majuscules()", "Met en majuscules", (v, a, c) -> v.toUpperCase());
        def("telephoneInternational", "telephoneInternational(indicatif)", "0XXXXXXXXX → indicatif + XXXXXXXXX", (v, a, c) -> v.matches("0\\d{9}") ? a.get(0) + v.substring(1) : v);
        def("joursDepuis", "joursDepuis(champDebut,format)", "max(0, valeur − champDebut) en jours", (v, a, c) -> {
            String debut = c.valeur(a.get(0));
            if (v.isEmpty() || debut.isEmpty() || v.matches("0+") || debut.matches("0+")) return "";
            var f = strict(a.get(1));
            return String.valueOf(Math.max(0, ChronoUnit.DAYS.between(LocalDate.parse(debut, f), LocalDate.parse(v, f))));
        });
        // Extension FIMP-01 (§ 7 de la fiche) : expression d'extraction du statut de l'impayé.
        def("statutImpaye", "statutImpaye(champRegle,champRestant)", "Extension FIMP-01 : RSTRGL=0 → PAYE ; MNTREG>0 et RSTRGL>0 → PARTIEL_PAYE ; sinon IMPAYE", (v, a, c) -> {
            String reg = c.valeur(a.get(0)), rest = c.valeur(a.get(1));
            if (reg.isEmpty() || rest.isEmpty()) return "";
            BigDecimal r = nombre(reg), s = nombre(rest);
            return s.signum() == 0 ? "PAYE" : r.signum() > 0 ? "PARTIEL_PAYE" : "IMPAYE";
        });
    }

    private Fonctions() {}

    public static List<Description> catalogue() { return CATALOGUE; }

    private static DateTimeFormatter strict(String motif) {
        return DateTimeFormatter.ofPattern(motif.replace("yyyy", "uuuu")).withResolverStyle(ResolverStyle.STRICT);
    }

    static BigDecimal nombre(String v) {
        try { return new BigDecimal(v.trim()); }
        catch (NumberFormatException e) { throw new ErreurTransformation(FORMAT, "« " + v + " » n'est pas un nombre"); }
    }

    /** Applique une transformation « nom(arg1,arg2) ». */
    public static String appliquer(String appel, String valeur, Contexte ctx) {
        Matcher m = java.util.regex.Pattern.compile("^\\s*(\\w+)\\s*(?:\\((.*)\\))?\\s*$").matcher(appel);
        if (!m.matches()) throw new ErreurTransformation(STRUCTURE, "transformation illisible : " + appel);
        Fonction f = FONCTIONS.get(m.group(1));
        if (f == null) throw new ErreurTransformation(STRUCTURE, "transformation inconnue : " + m.group(1));
        List<String> args = new ArrayList<>();
        if (m.group(2) != null && !m.group(2).isBlank()) for (String s : m.group(2).split(",", -1)) args.add(s.trim());
        try {
            return f.appliquer(valeur == null ? "" : valeur, args, ctx);
        } catch (DateTimeParseException e) {
            throw new ErreurTransformation(FORMAT, "date « " + valeur + " » non conforme au format attendu");
        } catch (IndexOutOfBoundsException e) {
            throw new ErreurTransformation(STRUCTURE, "arguments manquants pour " + appel);
        }
    }
}
