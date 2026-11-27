package ma.eqdom.middleware.fimp01.config;

import java.time.Duration;

/** Attente entre deux tentatives (remplaçable dans les tests pour ne pas dormir). */
@FunctionalInterface
public interface Attente {
    void attendre(Duration d) throws InterruptedException;

    Attente REELLE = d -> Thread.sleep(d.toMillis());
}
