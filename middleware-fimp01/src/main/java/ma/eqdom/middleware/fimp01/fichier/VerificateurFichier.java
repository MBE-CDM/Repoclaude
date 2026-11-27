package ma.eqdom.middleware.fimp01.fichier;

import ma.eqdom.middleware.fimp01.config.Fimp01Properties;
import ma.eqdom.middleware.fimp01.mapping.ColonneHub;
import ma.eqdom.middleware.fimp01.mapping.EnteteHub;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

/**
 * Contrôle de structure du fichier généré, relu en streaming (§ 8 du prompt) : nom conforme, entête identique
 * à la constante, nombre de colonnes de chaque ligne ; calcule le nombre de lignes et la somme des restants dus
 * pour la réconciliation avant dépôt.
 */
public final class VerificateurFichier {
    private VerificateurFichier() {}

    public record Resultat(long lignes, BigDecimal sommeRestantDu, List<String> erreurs) {
        public boolean conforme() { return erreurs.isEmpty(); }
    }

    public static Resultat verifier(Path fichier, String nomAttendu, Fimp01Properties.Fichier f) throws IOException {
        List<String> erreurs = new ArrayList<>();
        if (!NommageFichier.NOM_PRODUIT.matcher(nomAttendu).matches()) erreurs.add("nom de fichier non conforme : " + nomAttendu);
        List<String> attendu = EnteteHub.colonnes(f);
        long n = 0;
        BigDecimal somme = BigDecimal.ZERO.setScale(2);
        try (LecteurPhoto l = new LecteurPhoto(fichier, f)) {
            if (!l.entete().equals(attendu)) erreurs.add("entête non conforme au CI Hub : attendu " + String.join(f.separateur(), attendu));
            while (l.hasNext()) {
                int largeur = l.largeurSuivante();
                var ligne = l.next();
                n++;
                if (largeur != attendu.size() && erreurs.size() < 20) erreurs.add("ligne " + (n + 1) + " : " + largeur + " colonnes au lieu de " + attendu.size());
                String r = ligne.getOrDefault(ColonneHub.MONTANT_RESTANT_DU.nom, "");
                if (!r.isEmpty()) somme = somme.add(new BigDecimal(r));
            }
        }
        return new Resultat(n, somme, erreurs);
    }
}
