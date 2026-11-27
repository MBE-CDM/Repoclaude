package ma.eqdom.middleware.fimp01.supervision;

import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.atomic.AtomicLong;

/** Indicateurs du flux (fiche § 12) exposés via Micrometer (actuator /metrics, Prometheus…). */
@Component
public class Metriques {
    private final MeterRegistry registry;
    private final AtomicLong heureDepot = new AtomicLong();
    private final AtomicLong derniereSommeCentimes = new AtomicLong();

    public Metriques(MeterRegistry registry) {
        this.registry = registry;
        registry.gauge("fimp01.depot.heure.epoch", heureDepot);
        registry.gauge("fimp01.somme.restant.du.centimes", derniereSommeCentimes);
    }

    public void lignesExtraites(long n) { registry.counter("fimp01.lignes.extraites").increment(n); }
    public void lignesDeposees(long n, String pattern) { registry.counter("fimp01.lignes.deposees", "pattern", pattern).increment(n); }
    public void anomalie(CodeErreur code) { registry.counter("fimp01.anomalies", "code", code.complet()).increment(); }
    public void lignesHub(long integrees, long rejetees) {
        registry.counter("fimp01.hub.lignes.integrees").increment(integrees);
        registry.counter("fimp01.hub.lignes.rejetees").increment(rejetees);
    }
    public void execution(String statut) { registry.counter("fimp01.executions", "statut", statut).increment(); }
    public void duree(Duration d) { Timer.builder("fimp01.duree").register(registry).record(d); }
    public void depot(Instant quand, long sommeCentimes) { heureDepot.set(quand.getEpochSecond()); derniereSommeCentimes.set(sommeCentimes); }
    public double compteur(String nom, String... tags) { var c = registry.find(nom).tags(tags).counter(); return c == null ? 0 : c.count(); }
}
