package ma.eqdom.middleware.moteur.eval;

import ma.eqdom.middleware.moteur.modele.DefinitionFlux.RegleMapping;
import ma.eqdom.middleware.moteur.modele.ResultatTest;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Évalue une liste de règles de mapping sur un contexte. Évaluation paresseuse et mémorisée :
 * une règle peut référencer une autre cible ($Client_type) quel que soit l'ordre des colonnes.
 * Chaque échec de transformation devient une anomalie catégorisée et une valeur vide (aucune valeur inventée).
 */
public class Evaluateur {

    public record Anomalie(ErreurTransformation.Categorie categorie, String champ, String message) {}

    private final Map<String, RegleMapping> regles = new LinkedHashMap<>();
    private final Contexte ctx;
    private final Map<String, String> valeurs = new LinkedHashMap<>();
    private final Set<String> enCours = new HashSet<>();
    private final List<Anomalie> anomalies = new ArrayList<>();
    private final List<ResultatTest.Trace> trace = new ArrayList<>();
    private final Map<String, String> anomalieParChamp = new LinkedHashMap<>();

    public Evaluateur(List<RegleMapping> regles, Contexte ctx) {
        for (RegleMapping r : regles) this.regles.put(r.cible(), r);
        this.ctx = ctx;
        ctx.resolveurCible(this::valeur);
    }

    /** Évalue toutes les règles dans l'ordre déclaré (ordre des colonnes / des champs). */
    public Map<String, String> evaluerTout() {
        for (String c : regles.keySet()) valeur(c);
        for (RegleMapping r : regles.values()) controlerObligatoire(r);
        // Trace dans l'ordre des colonnes
        trace.sort((a, b) -> ordre(a.cible()) - ordre(b.cible()));
        LinkedHashMap<String, String> ordonne = new LinkedHashMap<>();
        for (String c : regles.keySet()) ordonne.put(c, valeurs.get(c));
        return ordonne;
    }

    private int ordre(String cible) { int i = 0; for (String c : regles.keySet()) { if (c.equals(cible)) return i; i++; } return i; }

    public String valeur(String cible) {
        if (valeurs.containsKey(cible)) return valeurs.get(cible);
        RegleMapping r = regles.get(cible);
        if (r == null) throw new ErreurTransformation(ErreurTransformation.Categorie.STRUCTURE, "champ cible inconnu : $" + cible);
        if (!enCours.add(cible)) throw new ErreurTransformation(ErreurTransformation.Categorie.STRUCTURE, "référence circulaire sur $" + cible);
        String v = "", valeurSource = "", regle = description(r), erreur = null;
        try {
            if (!Modele.condition(r.condition(), ctx)) {
                v = "";
                regle = regle + " ; condition fausse (" + r.condition() + ") → vide";
            } else {
                if (r.constante() != null) v = r.constante();
                else if (r.modele() != null) v = Modele.evaluer(r.modele(), ctx);
                else if (r.source() != null) v = ctx.valeur(r.source());
                valeurSource = r.source() != null ? ctx.valeur(r.source()) : v;
                if (r.transformations() != null) for (String t : r.transformations()) v = Fonctions.appliquer(t, v, ctx);
            }
        } catch (ErreurTransformation e) {
            v = "";
            erreur = e.getMessage();
            anomalies.add(new Anomalie(e.categorie(), cible, cible + " : " + e.getMessage()));
            anomalieParChamp.put(cible, e.getMessage());
        } finally {
            enCours.remove(cible);
        }
        valeurs.put(cible, v);
        trace.add(new ResultatTest.Trace(cible, r.source() != null ? r.source() : r.modele() != null ? r.modele() : r.constante() != null ? "constante" : "—",
                valeurSource, regle, v, erreur));
        return v;
    }

    private void controlerObligatoire(RegleMapping r) {
        boolean requis = Boolean.TRUE.equals(r.obligatoire());
        if (r.obligatoireSi() != null) {
            try { requis = Modele.condition(r.obligatoireSi(), ctx); } catch (ErreurTransformation e) { requis = true; }
        }
        if (requis && valeurs.getOrDefault(r.cible(), "").isEmpty() && !anomalieParChamp.containsKey(r.cible())) {
            anomalies.add(new Anomalie(ErreurTransformation.Categorie.OBLIGATOIRE, r.cible(), r.cible() + " : champ obligatoire absent"));
        }
    }

    private static String description(RegleMapping r) {
        List<String> p = new ArrayList<>();
        if (r.constante() != null) p.add("constante « " + r.constante() + " »");
        else if (r.modele() != null) p.add("modèle " + r.modele());
        else if (r.source() != null) p.add("direct");
        else p.add("vide");
        if (r.transformations() != null && !r.transformations().isEmpty()) p.add(String.join(" → ", r.transformations()));
        return String.join(" ; ", p);
    }

    public List<Anomalie> anomalies() { return anomalies; }
    public List<ResultatTest.Trace> trace() { return trace; }
    public RegleMapping regle(String cible) { return regles.get(cible); }
}
