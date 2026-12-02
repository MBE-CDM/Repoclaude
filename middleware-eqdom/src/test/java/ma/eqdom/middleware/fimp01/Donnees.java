package ma.eqdom.middleware.fimp01;

import ma.eqdom.middleware.fimp01.config.Fimp01Properties;
import ma.eqdom.middleware.fimp01.extraction.LigneInfocentre;

import java.nio.file.Path;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Jeux de données de test : l'exemple de la fiche (§ 6) et une configuration par défaut. */
public final class Donnees {
    private Donnees() {}

    public static Fimp01Properties props(Path travail) {
        return new Fimp01Properties(Fimp01Properties.Pattern.BATCH_CSV, null,
                new Fimp01Properties.Extraction(null, List.of("EQD"), null, null, null, null, null, null),
                new Fimp01Properties.Infocentre("jdbc:h2:mem:x", null, null, null, null, null, null),
                null, null, null, null, null, null, travail, null, null);
    }

    /** CI-IMP-A – ligne d'exemple de la fiche (contrat 998877, échéance du 14/01/2025, extraction du 24/01/2025). */
    public static Map<String, Object> exempleFiche() {
        Map<String, Object> m = new HashMap<>();
        m.put("CODSOC", "EQD"); m.put("NUMCNT", "000000000998877"); m.put("DATECH", "20250114"); m.put("NUMECH", "0000001");
        m.put("CODDEV", "MAD"); m.put("MNTIMP", "000000000001000000"); m.put("MNTREG", "000000000000200000"); m.put("RSTRGL", "000000000000800000");
        m.put("DATIMP", "20250114"); m.put("TYPECH", "ECH"); m.put("ATYPEC", null); m.put("DATEXT", "20250124");
        m.put("DOSSIER", "DOS-01"); m.put("CODE_PRODUIT", "CA"); m.put("CODE_AGENT", "AG001"); m.put("AGENCE_ORIGINE", "AGENCE_CASA");
        m.put("DATE_SIGNATURE", "20240501"); m.put("RIB_PRELEVEMENT", "123456789012345678901234");
        // L'exemple CI-IMP-B attend « Doe » / « John » : valeurs transmises en direct, sans changement de casse.
        m.put("NATURE_PERSONNE", "PP"); m.put("NOM", "Doe"); m.put("PRENOM", "John"); m.put("RAISON_SOCIALE", null);
        m.put("CIN", "AB123456"); m.put("RC", null); m.put("CENTRE_RC", null); m.put("EMAIL", "mohamed@email.com");
        m.put("TELEPHONE", "0600000000"); m.put("RIB_PRINCIPAL", "123456789012345678901234");
        return m;
    }

    public static LigneInfocentre ligne(Map<String, Object> m) { return new LigneInfocentre(m); }

    public static LigneInfocentre exemple(Object... surcharges) {
        Map<String, Object> m = exempleFiche();
        for (int i = 0; i < surcharges.length; i += 2) m.put((String) surcharges[i], surcharges[i + 1]);
        return new LigneInfocentre(m);
    }
}
