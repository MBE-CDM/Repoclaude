package ma.eqdom.middleware.fimp01.job;

import ma.eqdom.middleware.fimp01.supervision.CodeErreur;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.EnumMap;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;

/** Compteurs de l'exécution en cours (un job FIMP01 à la fois par JVM) : extraction et anomalies. */
@Component
public class SuiviPhoto {
    private LocalDate dateArrete;
    private String traceId;
    private final AtomicLong lignesExtraites = new AtomicLong();
    private BigDecimal sommeSource = BigDecimal.ZERO.setScale(2);
    private final Map<CodeErreur, Long> anomalies = new EnumMap<>(CodeErreur.class);

    public synchronized void demarrer(LocalDate dateArrete, String traceId) {
        this.dateArrete = dateArrete; this.traceId = traceId;
        lignesExtraites.set(0); sommeSource = BigDecimal.ZERO.setScale(2); anomalies.clear();
    }

    public synchronized void ligneExtraite(BigDecimal restantDu) { lignesExtraites.incrementAndGet(); sommeSource = sommeSource.add(restantDu); }
    public synchronized void anomalie(CodeErreur c) { anomalies.merge(c, 1L, Long::sum); }

    public LocalDate dateArrete() { return dateArrete; }
    public String traceId() { return traceId; }
    public long lignesExtraites() { return lignesExtraites.get(); }
    public synchronized BigDecimal sommeSource() { return sommeSource; }
    public synchronized Map<String, Long> anomaliesParCode() {
        Map<String, Long> m = new java.util.TreeMap<>();
        anomalies.forEach((k, v) -> m.put(k.complet(), v));
        return m;
    }
}
