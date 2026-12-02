package ma.eqdom.middleware.fimp01.supervision;

import java.util.Set;

/**
 * Données sensibles du flux (fiche § 10) : client_nom, client_prenom, client_rs, client_cin, client_rc,
 * rib_principal_client, rib, email, telephone. Elles ne sont jamais journalisées en clair.
 */
public final class Masquage {
    public static final Set<String> CHAMPS_SENSIBLES = Set.of(
            "client_nom", "client_prenom", "client_rs", "client_cin", "client_rc", "client_centre_rc",
            "rib_principal_client", "rib", "email", "telephone");

    private Masquage() {}

    public static boolean sensible(String champ) { return CHAMPS_SENSIBLES.contains(champ); }

    /** Conserve les deux derniers caractères au plus (utile au support), masque le reste. */
    public static String masquer(String valeur) {
        if (valeur == null || valeur.isEmpty()) return valeur;
        if (valeur.length() <= 4) return "****";
        return "*".repeat(Math.min(8, valeur.length() - 2)) + valeur.substring(valeur.length() - 2);
    }

    public static String valeurJournalisable(String champ, String valeur) {
        return sensible(champ) ? masquer(valeur) : valeur;
    }
}
