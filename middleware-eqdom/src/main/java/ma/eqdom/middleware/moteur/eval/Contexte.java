package ma.eqdom.middleware.moteur.eval;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;

/**
 * Données disponibles pour évaluer les règles d'une unité (message, ligne, requête) :
 * <ul>
 *   <li>{@code champ.sous.champ} ou {@code liste[0].champ} : champ de l'entrée ;</li>
 *   <li>{@code $cible} : champ cible déjà calculé (évaluation paresseuse) ;</li>
 *   <li>{@code @variable} : variable technique (dateTraitement, numLigne, nomLot, etape.API1.depositId…).</li>
 * </ul>
 */
public class Contexte {
    private final Map<String, Object> source;
    private final Map<String, String> variables = new HashMap<>();
    private final Map<String, Map<String, String>> transcos;
    private final LocalDateTime dateTraitement;
    private Function<String, String> resolveurCible = c -> { throw new ErreurTransformation(ErreurTransformation.Categorie.STRUCTURE, "champ cible inconnu : $" + c); };

    public Contexte(Map<String, Object> source, Map<String, Map<String, String>> transcos, LocalDateTime dateTraitement) {
        this.source = source == null ? Map.of() : source;
        this.transcos = transcos == null ? Map.of() : transcos;
        this.dateTraitement = dateTraitement;
        variables.put("dateTraitement", dateTraitement.toString());
    }

    public Contexte variable(String nom, String valeur) { variables.put(nom, valeur); return this; }
    public Map<String, String> variables() { return variables; }
    public LocalDateTime dateTraitement() { return dateTraitement; }
    public Map<String, Object> source() { return source; }
    public void resolveurCible(Function<String, String> f) { this.resolveurCible = f; }

    public Map<String, String> transco(String nom) {
        Map<String, String> t = transcos.get(nom);
        if (t == null) throw new ErreurTransformation(ErreurTransformation.Categorie.STRUCTURE, "table de correspondance inconnue : " + nom);
        return t;
    }

    /** Valeur textuelle d'une référence ($cible, @variable ou chemin source) ; "" si absente. */
    public String valeur(String ref) {
        if (ref == null || ref.isBlank()) return "";
        ref = ref.trim();
        if (ref.startsWith("@")) return variables.getOrDefault(ref.substring(1), "");
        if (ref.startsWith("$")) return resolveurCible.apply(ref.substring(1));
        return texte(chemin(source, ref));
    }

    /** Présence de la référence dans l'entrée (distingue absent et vide pour les contrôles). */
    public boolean present(String ref) {
        if (ref.startsWith("@") || ref.startsWith("$")) return !valeur(ref).isEmpty();
        return chemin(source, ref) != null;
    }

    @SuppressWarnings("unchecked")
    public static Object chemin(Object racine, String chemin) {
        Object cur = racine;
        for (String partie : chemin.split("\\.")) {
            if (cur == null) return null;
            String nom = partie;
            Integer index = null;
            int b = partie.indexOf('[');
            if (b > 0 && partie.endsWith("]")) { nom = partie.substring(0, b); index = Integer.parseInt(partie.substring(b + 1, partie.length() - 1)); }
            if (!(cur instanceof Map<?, ?> m)) return null;
            final String cle = nom;
            cur = m.containsKey(cle) ? m.get(cle) : ((Map<String, Object>) m).entrySet().stream()
                    .filter(e -> e.getKey().equalsIgnoreCase(cle)).map(Map.Entry::getValue).findFirst().orElse(null);
            if (index != null) cur = cur instanceof List<?> l && index < l.size() ? l.get(index) : null;
        }
        return cur;
    }

    public static String texte(Object o) {
        if (o == null) return "";
        if (o instanceof BigDecimal b) return b.toPlainString();
        if (o instanceof Double d) return BigDecimal.valueOf(d).toPlainString();
        return o.toString();
    }
}
