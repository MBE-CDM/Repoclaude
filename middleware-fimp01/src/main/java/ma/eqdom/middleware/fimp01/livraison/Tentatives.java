package ma.eqdom.middleware.fimp01.livraison;

import ma.eqdom.middleware.fimp01.config.Attente;
import ma.eqdom.middleware.fimp01.config.Fimp01Properties;
import ma.eqdom.middleware.fimp01.supervision.CodeErreur;
import ma.eqdom.middleware.fimp01.supervision.Fimp01Exception;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.concurrent.Callable;

/** Politique de retry des transports (3 tentatives, back-off configurable) ; échec final : E006 (NACK). */
public final class Tentatives {
    private static final Logger LOG = LoggerFactory.getLogger(Tentatives.class);

    /** Erreur non rejouable (ex. refus 4xx du Hub) : arrêt immédiat. */
    public static class NonRejouable extends RuntimeException {
        public NonRejouable(String m) { super(m); }
    }

    private Tentatives() {}

    public static <T> T executer(String operation, Fimp01Properties.Retry retry, Attente attente, Callable<T> action) {
        for (int tentative = 1; ; tentative++) {
            try {
                return action.call();
            } catch (NonRejouable e) {
                throw new Fimp01Exception(CodeErreur.E006, operation + " refusé (NACK, sans retry) : " + e.getMessage(), e);
            } catch (Fimp01Exception e) {
                throw e;
            } catch (Exception e) {
                if (tentative >= retry.tentatives()) throw new Fimp01Exception(CodeErreur.E006, operation + " en échec après " + tentative + " tentatives : " + e.getMessage(), e);
                LOG.warn("{} en échec (tentative {}/{}) : {} – nouvel essai dans {}", operation, tentative, retry.tentatives(), e.getMessage(), retry.delai(tentative));
                try { attente.attendre(retry.delai(tentative)); }
                catch (InterruptedException ie) { Thread.currentThread().interrupt(); throw new Fimp01Exception(CodeErreur.E006, operation + " interrompu", ie); }
            }
        }
    }
}
