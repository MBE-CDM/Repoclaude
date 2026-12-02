package ma.eqdom.middleware.moteur.eval;

import java.util.ArrayList;
import java.util.List;

/**
 * Modèle de texte : {@code ECH-{DATECH|sousChaine(0,4)}-{NUMECH|sansZerosTete|completerGauche(4,0)}}.
 * Chaque {...} contient une référence (champ source, $cible, @variable) suivie de transformations séparées par « | ».
 * Sert aux concaténations, noms de fichiers, chemins d'API, en-têtes, clés d'idempotence et trailers.
 */
public final class Modele {
    private Modele() {}

    public static String evaluer(String modele, Contexte ctx) {
        if (modele == null) return "";
        StringBuilder out = new StringBuilder();
        int i = 0;
        while (i < modele.length()) {
            int o = modele.indexOf('{', i);
            if (o < 0) { out.append(modele, i, modele.length()); break; }
            out.append(modele, i, o);
            int f = fermeture(modele, o);
            out.append(expression(modele.substring(o + 1, f), ctx));
            i = f + 1;
        }
        return out.toString();
    }

    private static int fermeture(String s, int ouverture) {
        int prof = 0;
        for (int i = ouverture; i < s.length(); i++) {
            if (s.charAt(i) == '{') prof++;
            else if (s.charAt(i) == '}' && --prof == 0) return i;
        }
        throw new ErreurTransformation(ErreurTransformation.Categorie.STRUCTURE, "accolade non fermée dans le modèle : " + s);
    }

    /** « ref|f1(a)|f2 » : valeur de la référence puis transformations. */
    public static String expression(String expr, Contexte ctx) {
        List<String> parties = decouper(expr);
        String v = ctx.valeur(parties.get(0));
        for (int k = 1; k < parties.size(); k++) v = Fonctions.appliquer(parties.get(k), v, ctx);
        return v;
    }

    /** Découpe sur « | » hors parenthèses. */
    static List<String> decouper(String expr) {
        List<String> l = new ArrayList<>();
        int prof = 0, debut = 0;
        for (int i = 0; i < expr.length(); i++) {
            char c = expr.charAt(i);
            if (c == '(') prof++;
            else if (c == ')') prof--;
            else if (c == '|' && prof == 0) { l.add(expr.substring(debut, i).trim()); debut = i + 1; }
        }
        l.add(expr.substring(debut).trim());
        return l;
    }

    /** Condition simple : « ref == valeur », « ref != valeur », « ref in A,B », « vide(ref) », « nonVide(ref) ». */
    public static boolean condition(String cond, Contexte ctx) {
        if (cond == null || cond.isBlank()) return true;
        String c = cond.trim();
        if (c.startsWith("vide(") && c.endsWith(")")) return ctx.valeur(c.substring(5, c.length() - 1)).isEmpty();
        if (c.startsWith("nonVide(") && c.endsWith(")")) return !ctx.valeur(c.substring(8, c.length() - 1)).isEmpty();
        for (String op : new String[]{"!=", "==", " in "}) {
            int k = c.indexOf(op);
            if (k > 0) {
                String gauche = ctx.valeur(c.substring(0, k).trim());
                String droite = c.substring(k + op.length()).trim().replaceAll("^['\"]|['\"]$", "");
                return switch (op) {
                    case "==" -> gauche.equals(droite);
                    case "!=" -> !gauche.equals(droite);
                    default -> List.of(droite.split("\\s*,\\s*")).contains(gauche);
                };
            }
        }
        throw new ErreurTransformation(ErreurTransformation.Categorie.STRUCTURE, "condition illisible : " + cond);
    }
}
