package ma.eqdom.middleware.moteur.fiche;

import ma.eqdom.middleware.moteur.modele.DefinitionFlux;
import java.util.Map;

/** Accès au calcul de la table attendue depuis un autre paquetage de test. */
final class ReferentielsTestAcces {
    static Map<String, String> attendu(DefinitionFlux.Referentiel r) { return ma.eqdom.middleware.moteur.ReferentielsTestPublic.attendu(r); }
}
