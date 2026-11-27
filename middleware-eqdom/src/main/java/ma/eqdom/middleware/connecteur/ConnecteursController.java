package ma.eqdom.middleware.connecteur;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Pilotage des connecteurs depuis la console, et point d'entrée des connecteurs API (/api/**). */
@RestController
@ConditionalOnProperty(prefix = "middleware.connecteurs", name = "actif", havingValue = "true")
public class ConnecteursController {
    private final GestionnaireConnecteurs g;

    private final org.springframework.beans.factory.ObjectProvider<org.springframework.amqp.rabbit.connection.ConnectionFactory> rabbit;

    public ConnecteursController(GestionnaireConnecteurs g, org.springframework.beans.factory.ObjectProvider<org.springframework.amqp.rabbit.connection.ConnectionFactory> rabbit) {
        this.g = g; this.rabbit = rabbit;
    }

    /** État de la connexion au broker RabbitMQ (affiché dans la console). */
    @GetMapping("/console/api/rabbitmq")
    public Map<String, Object> rabbitmq() {
        Map<String, Object> m = new LinkedHashMap<>();
        var cf = rabbit.getIfAvailable();
        if (cf == null) { m.put("connecte", false); m.put("erreur", "aucune configuration RabbitMQ"); return m; }
        m.put("adresse", cf.getHost() + ":" + cf.getPort() + " vhost " + cf.getVirtualHost() + " (utilisateur " + cf.getUsername() + ")");
        try { cf.createConnection().close(); m.put("connecte", true); m.put("files", g.declarerTopologies()); }
        catch (Exception e) { m.put("connecte", false); m.put("erreur", ConnecteurRabbitMq.racine(e)); }
        return m;
    }

    private ConnecteurFlux c(String code) {
        return g.get(code).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "connecteur inconnu : " + code));
    }

    @GetMapping("/console/api/connecteurs")
    public List<Map<String, Object>> liste() { return g.tous().stream().map(ConnecteurFlux::vue).toList(); }

    @GetMapping("/console/api/connecteurs/{code}")
    public Map<String, Object> detail(@PathVariable String code) { return c(code).vue(); }

    @PostMapping("/console/api/connecteurs/{code}/demarrer")
    public Map<String, Object> demarrer(@PathVariable String code) { ConnecteurFlux x = c(code); x.demarrer(); return x.vue(); }

    @PostMapping("/console/api/connecteurs/{code}/arreter")
    public Map<String, Object> arreter(@PathVariable String code) { ConnecteurFlux x = c(code); x.arreter(); return x.vue(); }

    @PostMapping("/console/api/connecteurs/{code}/cloturer")
    public Map<String, Object> cloturer(@PathVariable String code) {
        ConnecteurFlux x = c(code);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("lot", x.cloturerLot("clôture manuelle (console)"));
        m.put("connecteur", x.vue());
        return m;
    }

    @PostMapping("/console/api/connecteurs/{code}/lots/{nom}/redeposer")
    public StockageFlux.Lot redeposer(@PathVariable String code, @PathVariable String nom) {
        try { return c(code).redeposer(nom); } catch (IllegalArgumentException e) { throw new ResponseStatusException(HttpStatus.NOT_FOUND, e.getMessage()); }
    }

    @GetMapping(value = "/console/api/connecteurs/{code}/lots/{nom}", produces = MediaType.TEXT_PLAIN_VALUE)
    public String lot(@PathVariable String code, @PathVariable String nom) {
        String f = c(code).stockage.fichier(nom);
        if (f == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "lot inconnu : " + nom);
        return f;
    }

    /**
     * Injecte une entrée de test par le vrai canal du connecteur : publication RabbitMQ (comme XLoan, un message par objet
     * d'un tableau JSON), dépôt d'un lot + .ok dans le répertoire surveillé, ou appel de l'API exposée.
     */
    @PostMapping(value = "/console/api/connecteurs/{code}/injecter", consumes = MediaType.ALL_VALUE)
    public Map<String, Object> injecter(@PathVariable String code, @RequestParam(required = false) String nom, @RequestBody String corps) throws Exception {
        ConnecteurFlux x = c(code);
        Map<String, Object> m = new LinkedHashMap<>();
        if (x instanceof ConnecteurRabbitMq r) {
                com.fasterxml.jackson.databind.JsonNode n;
                try { n = ma.eqdom.middleware.moteur.MoteurTest.JSON.readTree(corps); }
                catch (Exception e) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "JSON invalide : " + e.getMessage()); }
                int i = 0;
                try {
                    if (n.isArray()) for (var e : n) { r.publier(e.toString()); i++; }
                    else { r.publier(corps); i = 1; }
                } catch (Exception e) {
                    throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "RabbitMQ injoignable (" + rabbitmq().get("adresse") + ") : " + ConnecteurRabbitMq.racine(e));
                }
                m.put("resultat", i + " message(s) publié(s) sur l'exchange " + r.definition().entree().amqp().exchange() + " (routing key " + r.definition().entree().amqp().routingKey() + ") → file " + r.definition().entree().amqp().queue()
                        + (x.etat() == ConnecteurFlux.Etat.DEMARRE ? ". Le listener est démarré : il les consomme aussitôt (la file se vide, voir les compteurs et le journal)."
                                                                   : ". Le listener est arrêté : les messages restent dans la file jusqu'au démarrage."));
        } else if (x instanceof ConnecteurRepertoire d) {
                if (x.etat() != ConnecteurFlux.Etat.DEMARRE) throw new ResponseStatusException(HttpStatus.CONFLICT, "démarrer le connecteur avant de déposer un lot");
                String f = d.deposerTest(nom == null || nom.isBlank() ? "LOT_TEST_" + System.currentTimeMillis() + ".csv" : nom, corps);
                d.scruter();
                m.put("resultat", "lot déposé puis traité : " + f);
        } else if (x instanceof ConnecteurApi a) {
                ConnecteurApi.Reponse rep = a.recevoirRequete(corps);
                m.put("resultat", "HTTP " + rep.statut());
                m.put("reponse", rep.corps());
        } else throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "connecteur non pilotable");
        m.put("connecteur", x.vue());
        return m;
    }

    @PostMapping("/console/api/connecteurs/{code}/dlq/vider")
    public List<String> dlq(@PathVariable String code, @RequestParam(defaultValue = "20") int max) {
        if (!(c(code) instanceof ConnecteurRabbitMq r)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "pas de DLQ pour ce connecteur");
        return r.lireDlq(max);
    }

    /** Point d'entrée réel des connecteurs API (CI-A synchrone). */
    @PostMapping(value = "/api/**", consumes = MediaType.APPLICATION_JSON_VALUE, produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<String> api(HttpServletRequest req, @RequestBody String corps) {
        String chemin = req.getRequestURI().substring(req.getContextPath().length());
        ConnecteurApi a = g.api(chemin).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "aucun connecteur API sur " + chemin));
        ConnecteurApi.Reponse r = a.recevoirRequete(corps);
        return ResponseEntity.status(r.statut()).contentType(MediaType.APPLICATION_JSON).body(r.corps());
    }
}
