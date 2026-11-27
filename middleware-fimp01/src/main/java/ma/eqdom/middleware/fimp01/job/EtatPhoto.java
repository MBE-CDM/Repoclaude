package ma.eqdom.middleware.fimp01.job;

import ma.eqdom.middleware.fimp01.livraison.BilanIntegration;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;

/** État persistant d'une photo (clé : date d'arrêté) : génération, livraison et retours du Hub. */
public record EtatPhoto(
        LocalDate dateArrete, String fichier, String traceId, String pattern,
        long lignesExtraites, String sommeRestantDu, Map<String, Long> anomaliesParCode,
        Instant genereLe, Instant livreLe, String cible, Long lignesLivrees,
        BilanIntegration bilan) {

    public EtatPhoto avecLivraison(String pattern, Instant quand, String cible, long lignes, BilanIntegration bilanSynchrone) {
        return new EtatPhoto(dateArrete, fichier, traceId, pattern, lignesExtraites, sommeRestantDu, anomaliesParCode, genereLe, quand, cible, lignes, bilanSynchrone);
    }

    public EtatPhoto avecBilan(BilanIntegration b) {
        return new EtatPhoto(dateArrete, fichier, traceId, pattern, lignesExtraites, sommeRestantDu, anomaliesParCode, genereLe, livreLe, cible, lignesLivrees, b);
    }
}
