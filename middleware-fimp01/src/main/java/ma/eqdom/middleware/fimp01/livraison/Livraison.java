package ma.eqdom.middleware.fimp01.livraison;

import ma.eqdom.middleware.fimp01.config.Fimp01Properties.Pattern;
import ma.eqdom.middleware.fimp01.job.EtatPhoto;

import java.nio.file.Path;

/**
 * Port de livraison au Hub. Trois implémentations, une par pattern d'échange :
 * <ul>
 *   <li>{@link Pattern#RABBITMQ_JSON} – asynchrone : ACK = confirmation du broker ; bilan reçu plus tard sur une file ;</li>
 *   <li>{@link Pattern#REST_JSON} – synchrone : ACK = réponses 2xx ; bilan renvoyé immédiatement à la clôture ;</li>
 *   <li>{@link Pattern#BATCH_CSV} – asynchrone : ACK = fichier .csv présent (SFTP) ou transfert CFT accepté ; bilan dans les fichiers retour.</li>
 * </ul>
 * Toutes partent du même fichier photo local, déjà contrôlé et réconcilié : rien de partiel n'atteint le Hub.
 */
public interface Livraison {

    Pattern pattern();

    /** Livre la photo ; lève une Fimp01Exception E006 en cas de NACK après les tentatives. */
    ResultatLivraison livrer(Path photo, ContextePhoto ctx);

    /** Récupère le bilan d'intégration du Hub (empty tant qu'il n'est pas disponible). */
    java.util.Optional<BilanIntegration> retours(EtatPhoto etat);
}
