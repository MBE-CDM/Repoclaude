package ma.eqdom.middleware.fimp01.mapping;

import ma.eqdom.middleware.fimp01.config.Fimp01Properties;

import java.util.Map;
import java.util.Optional;

/**
 * Transcodifications du § 7, chargées depuis la configuration. Une valeur absente d'une table
 * n'est jamais remplacée par une valeur par défaut : la colonne reste vide (anomalie E004).
 */
public class Transcodeur {
    public static final String DECHEANCE_DU_TERME = "DDT";
    private final Fimp01Properties.Transco t;

    public Transcodeur(Fimp01Properties.Transco t) { this.t = t; }

    public Optional<String> typeImpaye(String code) { return lookup(t.typeImpaye(), code); }
    public Optional<String> clientType(String code) { return lookup(t.clientType(), code); }
    public Optional<String> typeProduit(String code) { return lookup(t.typeProduit(), code); }

    private static Optional<String> lookup(Map<String, String> table, String code) {
        return code == null || code.isEmpty() ? Optional.empty() : Optional.ofNullable(table.get(code));
    }
}
