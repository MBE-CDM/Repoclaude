package ma.eqdom.middleware.moteur;

import ma.eqdom.middleware.moteur.modele.DefinitionFlux;
import java.util.Map;

public final class ReferentielsTestPublic {
    public static Map<String, String> attendu(DefinitionFlux.Referentiel r) { return ReferentielsTest.attendu(r); }
}
