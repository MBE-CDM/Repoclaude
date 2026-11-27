package ma.eqdom.middleware.fimp01.supervision;

import com.fasterxml.jackson.databind.ObjectMapper;
import ma.eqdom.middleware.fimp01.config.Fimp01Properties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * Alertes (fiche § 12) : toujours journalisées au niveau ERROR avec le marqueur « ALERTE »,
 * et envoyées au webhook de supervision s'il est configuré.
 */
@Service
public class AlerteService {
    private static final Logger LOG = LoggerFactory.getLogger(AlerteService.class);
    private final Fimp01Properties props;
    private final ObjectMapper json;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    /** Historique en mémoire (exploitation et tests). */
    private final List<Map<String, Object>> emises = new CopyOnWriteArrayList<>();

    public AlerteService(Fimp01Properties props, ObjectMapper json) { this.props = props; this.json = json; }

    public void alerter(CodeErreur code, String message) {
        Map<String, Object> a = new LinkedHashMap<>();
        a.put("flux", "FIMP01");
        a.put("code", code.complet());
        a.put("niveau", code.niveau);
        a.put("message", message);
        a.put("traceId", MDC.get("traceId"));
        a.put("dateArrete", MDC.get("dateArrete"));
        a.put("fichier", MDC.get("fichier"));
        a.put("horodatage", Instant.now().toString());
        emises.add(a);
        LOG.error("ALERTE {} – {}", code.complet(), message);
        String url = props.supervision().webhookAlerte();
        if (url == null || url.isBlank()) return;
        try {
            HttpRequest rq = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(10))
                    .header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(a))).build();
            HttpResponse<Void> r = http.send(rq, HttpResponse.BodyHandlers.discarding());
            if (r.statusCode() >= 300) LOG.warn("Webhook d'alerte : HTTP {}", r.statusCode());
        } catch (Exception e) {
            LOG.warn("Webhook d'alerte injoignable : {}", e.getMessage());
        }
    }

    public List<Map<String, Object>> emises() { return emises; }
}
