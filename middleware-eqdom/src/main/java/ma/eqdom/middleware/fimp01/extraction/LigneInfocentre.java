package ma.eqdom.middleware.fimp01.extraction;

import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;

/**
 * Une ligne du résultat d'extraction (CI-IMP-A) : champs STAPCNT lus et référentiels joints, par alias.
 * Les alias constituent le contrat entre la requête SQL et le Middleware.
 */
public record LigneInfocentre(Map<String, Object> valeurs) {

    /** Alias attendus en sortie de la requête d'extraction. */
    public static final List<String> COLONNES = List.of(
            "CODSOC", "NUMCNT", "DATECH", "NUMECH", "CODDEV", "MNTIMP", "MNTREG", "RSTRGL", "DATIMP", "TYPECH", "ATYPEC", "DATEXT",
            "DOSSIER", "CODE_PRODUIT", "CODE_AGENT", "AGENCE_ORIGINE", "DATE_SIGNATURE", "RIB_PRELEVEMENT",
            "NATURE_PERSONNE", "NOM", "PRENOM", "RAISON_SOCIALE", "CIN", "RC", "CENTRE_RC", "EMAIL", "TELEPHONE", "RIB_PRINCIPAL");
    /** Colonnes facultatives fournies par une vue Infocentre (PO-05). */
    public static final List<String> COLONNES_VUE = List.of("STATUT_IMPAYE", "NB_JOURS_IMPAYE");

    public LigneInfocentre {
        Map<String, Object> m = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
        m.putAll(valeurs);
        valeurs = Collections.unmodifiableMap(m);
    }

    public Object get(String alias) { return valeurs.get(alias.toUpperCase(Locale.ROOT)); }

    public boolean contient(String alias) { return valeurs.containsKey(alias); }
}
