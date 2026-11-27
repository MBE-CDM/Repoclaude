package ma.eqdom.middleware.connecteur;

import ma.eqdom.middleware.moteur.RegistreFlux;
import ma.eqdom.middleware.moteur.modele.DefinitionFlux;
import org.springframework.amqp.rabbit.connection.ConnectionFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.stereotype.Component;

import jakarta.annotation.PreDestroy;
import java.nio.file.Path;
import java.time.Clock;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

/**
 * Un connecteur par flux du registre : le type de listener est déduit du connecteur d'entrée de la définition (CI-A)
 * – RABBITMQ_JSON → listener de file, BATCH_CSV → répertoire surveillé, REST_JSON → API exposée, SQL → job batch.
 * Un flux ajouté par import de fiche obtient automatiquement son connecteur.
 */
@Component
@ConditionalOnProperty(prefix = "middleware.connecteurs", name = "actif", havingValue = "true")
public class GestionnaireConnecteurs {
    private final RegistreFlux registre;
    private final ConnecteursProperties props;
    private final ObjectProvider<ConnectionFactory> rabbit;
    private final DepotFichier depot;
    private final ThreadPoolTaskScheduler planificateur = new ThreadPoolTaskScheduler();
    private final Clock horloge = Clock.systemDefaultZone();
    private final Map<String, ConnecteurFlux> connecteurs = new LinkedHashMap<>();

    public GestionnaireConnecteurs(RegistreFlux registre, ConnecteursProperties props, ObjectProvider<ConnectionFactory> rabbit) {
        this.registre = registre; this.props = props; this.rabbit = rabbit;
        this.depot = new DepotFichier(props.depot());
        planificateur.setPoolSize(4);
        planificateur.setThreadNamePrefix("connecteur-");
        planificateur.initialize();
        actualiser();
    }

    /** Crée le connecteur des flux nouvellement présents dans le registre (les existants sont conservés). */
    public synchronized void actualiser() {
        for (DefinitionFlux d : registre.tous()) {
            ConnecteurFlux existant = connecteurs.get(d.code());
            if (existant != null && existant.definition() == d) continue;
            if (existant != null) existant.arreter();
            connecteurs.put(d.code(), creer(d));
        }
    }

    private ConnecteurFlux creer(DefinitionFlux d) {
        StockageFlux s = new StockageFlux(Path.of(props.repertoire()), d.code());
        return switch (d.entree().type()) {
            case RABBITMQ_JSON -> new ConnecteurRabbitMq(d, props, s, depot, horloge, rabbit.getIfAvailable(), planificateur);
            case BATCH_CSV -> new ConnecteurRepertoire(d, props, s, depot, horloge, planificateur);
            case REST_JSON -> new ConnecteurApi(d, props, s, depot, horloge);
            case SQL -> new ConnecteurBatch(d, props, s, depot, horloge);
        };
    }

    /** Crée dans RabbitMQ les exchanges, files et DLQ de tous les flux RabbitMQ (idempotent). Renvoie les files créées. */
    public synchronized java.util.List<String> declarerTopologies() {
        java.util.List<String> files = new java.util.ArrayList<>();
        for (ConnecteurFlux c : tous()) if (c instanceof ConnecteurRabbitMq r) {
            try { r.declarerTopologie(); files.add(r.definition().entree().amqp().queue()); }
            catch (Exception e) { LOG.warn("Topologie RabbitMQ de {} non déclarée : {}", c.code(), ConnecteurRabbitMq.racine(e)); }
        }
        return files;
    }

    private static final org.slf4j.Logger LOG = org.slf4j.LoggerFactory.getLogger(GestionnaireConnecteurs.class);

    @EventListener(ApplicationReadyEvent.class)
    public void demarrageAuto() {
        if (rabbit.getIfAvailable() != null) try { rabbit.getIfAvailable().createConnection().close(); declarerTopologies(); } catch (Exception e) { LOG.warn("RabbitMQ injoignable au démarrage : {}", ConnecteurRabbitMq.racine(e)); }
        for (ConnecteurFlux c : tous()) if (Boolean.TRUE.equals(props.flux(c.code()).demarrageAuto())) c.demarrer();
    }

    public synchronized Collection<ConnecteurFlux> tous() { actualiser(); return connecteurs.values(); }

    public synchronized Optional<ConnecteurFlux> get(String code) { actualiser(); return Optional.ofNullable(connecteurs.get(code)); }

    /** Connecteur API dont le chemin exposé correspond à la requête (ex. /api/fpay06/v1/paiements-recus). */
    public synchronized Optional<ConnecteurApi> api(String chemin) {
        return tous().stream().filter(c -> c instanceof ConnecteurApi a && a.chemin().equalsIgnoreCase(chemin)).map(c -> (ConnecteurApi) c).findFirst();
    }

    @PreDestroy
    public synchronized void fermer() {
        connecteurs.values().forEach(c -> { try { c.arreter(); } catch (Exception ignore) { } });
        planificateur.shutdown();
    }
}
