package ma.eqdom.middleware.fimp01.controle;

import ma.eqdom.middleware.fimp01.mapping.ColonneHub;
import ma.eqdom.middleware.fimp01.supervision.CodeErreur;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Contrôle de présence (oui / non) des colonnes obligatoires du CI Hub (§ 8 du prompt, RT05) :
 * colonnes O toujours ; client_nom et client_prenom si PHYSIQUE ; client_rs, client_rc et client_centre_rc si MORAL.
 * Aucun contrôle de format, de cohérence ni de doublon métier : ils appartiennent au Hub.
 */
public final class ControlePresence {
    private ControlePresence() {}

    public static List<Anomalie> controler(Map<ColonneHub, String> v, List<Anomalie> dejaRelevees, long numeroLigne) {
        String clientType = v.getOrDefault(ColonneHub.CLIENT_TYPE, "");
        List<Anomalie> out = new ArrayList<>();
        for (ColonneHub c : ColonneHub.values()) {
            boolean requise = switch (c.obligation) {
                case O -> true;
                case C_PHYSIQUE -> "PHYSIQUE".equals(clientType);
                case C_MORAL -> "MORAL".equals(clientType);
            };
            if (!requise || !v.getOrDefault(c, "").isEmpty()) continue;
            if (dejaRelevees.stream().anyMatch(a -> a.champ().equals(c.nom))) continue; // déjà tracée (E003 conversion / E004)
            out.add(new Anomalie(CodeErreur.E003, c.nom, "champ obligatoire " + c.nom + " absent", numeroLigne, null, null));
        }
        return out;
    }
}
