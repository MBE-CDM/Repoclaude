package ma.eqdom.middleware.fimp01.mapping;

import ma.eqdom.middleware.fimp01.controle.Anomalie;

import java.util.Collections;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;

/** Une ligne au format du Hub (27 colonnes) et les anomalies relevées pendant le mapping et les contrôles. */
public record LigneHub(Map<ColonneHub, String> valeurs, List<Anomalie> anomalies, long numeroLigne) {

    public LigneHub {
        valeurs = Collections.unmodifiableMap(new EnumMap<>(valeurs));
        anomalies = List.copyOf(anomalies);
    }

    public String get(ColonneHub c) { return valeurs.getOrDefault(c, ""); }

    public String idImpaye() { return get(ColonneHub.ID_IMPAYE); }
    public String numeroEcheance() { return get(ColonneHub.NUMERO_ECHEANCE); }

    /** Valeurs dans l'ordre de l'entête. */
    public String[] versTableau(String valeurSupplementaire) {
        int n = ColonneHub.values().length;
        String[] t = new String[valeurSupplementaire == null ? n : n + 1];
        for (ColonneHub c : ColonneHub.values()) t[c.ordinal()] = get(c);
        if (valeurSupplementaire != null) t[n] = valeurSupplementaire;
        return t;
    }
}
