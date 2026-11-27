package ma.eqdom.middleware.fimp01.mapping;

import ma.eqdom.middleware.fimp01.config.Fimp01Properties;

import java.util.ArrayList;
import java.util.List;

/** Entête exact du fichier impayes_YYYYMMDD.csv : 27 colonnes du CI Hub (+ colonne supplémentaire si configurée). */
public final class EnteteHub {
    private EnteteHub() {}

    public static List<String> colonnes(Fimp01Properties.Fichier f) {
        var sup = f.colonneSupplementaire();
        if (sup == null || sup.nom() == null || sup.nom().isBlank()) return ColonneHub.NOMS;
        List<String> l = new ArrayList<>(ColonneHub.NOMS);
        l.add(sup.nom());
        return List.copyOf(l);
    }

    public static String ligne(Fimp01Properties.Fichier f) {
        return String.join(f.separateur(), colonnes(f));
    }
}
