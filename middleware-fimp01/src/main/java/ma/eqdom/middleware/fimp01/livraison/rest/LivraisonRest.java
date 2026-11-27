package ma.eqdom.middleware.fimp01.livraison.rest;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import ma.eqdom.middleware.fimp01.config.Attente;
import ma.eqdom.middleware.fimp01.config.Fimp01Properties;
import ma.eqdom.middleware.fimp01.fichier.LecteurPhoto;
import ma.eqdom.middleware.fimp01.job.EtatPhoto;
import ma.eqdom.middleware.fimp01.livraison.BilanIntegration;
import ma.eqdom.middleware.fimp01.livraison.ContextePhoto;
import ma.eqdom.middleware.fimp01.livraison.Livraison;
import ma.eqdom.middleware.fimp01.livraison.MessagesJson;
import ma.eqdom.middleware.fimp01.livraison.ResultatLivraison;
import ma.eqdom.middleware.fimp01.livraison.Tentatives;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Pattern 2 – API REST JSON, synchrone.
 * <pre>
 * PUT  {photo}          DEBUT_PHOTO  → 2xx (ouverture idempotente sur la date d'arrêté)
 * POST {lot}/{seq}      LOT          → 2xx { acceptees, rejets[] }   (en-tête Idempotency-Key = messageId)
 * POST {cloture}        FIN_PHOTO    → 2xx { statut, lignesIntegrees, lignesRejetees, rejets[] }
 * </pre>
 * ACK = 2xx ; 5xx, 429 et erreurs réseau → retry ; autre 4xx → refus immédiat (NACK) → E006.
 * Le bilan d'intégration est obtenu dans la même exécution (E007 immédiat).
 */
public class LivraisonRest implements Livraison {
    private static final Logger LOG = LoggerFactory.getLogger(LivraisonRest.class);
    private final Fimp01Properties props;
    private final MessagesJson messages;
    private final Attente attente;
    private final HttpClient http;
    private String jetonOauth;
    private Instant expirationJeton = Instant.EPOCH;

    public LivraisonRest(Fimp01Properties props, MessagesJson messages, Attente attente) {
        this.props = props; this.messages = messages; this.attente = attente;
        this.http = HttpClient.newBuilder().connectTimeout(props.rest().timeout()).build();
    }

    @Override public Fimp01Properties.Pattern pattern() { return Fimp01Properties.Pattern.REST_JSON; }

    private String url(String gabarit, ContextePhoto ctx, int sequence) {
        return props.rest().urlBase().replaceFirst("/$", "") + gabarit.replace("{dateArrete}", ctx.dateArrete().toString()).replace("{sequence}", String.valueOf(sequence));
    }

    @Override
    public ResultatLivraison livrer(Path photo, ContextePhoto ctx) {
        var r = props.rest();
        appeler("PUT", url(r.chemins().photo(), ctx, 0), messages.debut(ctx), ctx.photoId() + "-DEBUT", ctx);
        long acceptees = 0;
        List<BilanIntegration.Rejet> rejets = new ArrayList<>();
        long nbRejets = 0;
        int sequence = 0;
        try (LecteurPhoto l = new LecteurPhoto(photo, props.fichier())) {
            List<Map<String, String>> lot = new ArrayList<>(r.tailleLot());
            while (l.hasNext() || !lot.isEmpty()) {
                if (l.hasNext()) lot.add(l.next());
                if (lot.size() == r.tailleLot() || (!l.hasNext() && !lot.isEmpty())) {
                    sequence++;
                    JsonNode rep = appeler("POST", url(r.chemins().lot(), ctx, sequence), messages.lot(ctx, sequence, lot), MessagesJson.messageIdLot(ctx, sequence), ctx);
                    int nbRejetsLot = rep.path("rejets").size();
                    acceptees += rep.has("acceptees") ? rep.path("acceptees").asLong() : lot.size() - nbRejetsLot;
                    nbRejets += nbRejetsLot;
                    rep.path("rejets").forEach(j -> { if (rejets.size() < 10_000) rejets.add(rejet(j)); });
                    lot.clear();
                }
            }
        } catch (IOException e) {
            throw new ma.eqdom.middleware.fimp01.supervision.Fimp01Exception(ma.eqdom.middleware.fimp01.supervision.CodeErreur.E005, "relecture de la photo impossible : " + e.getMessage(), e);
        }
        JsonNode clo = appeler("POST", url(r.chemins().cloture(), ctx, sequence), messages.fin(ctx, sequence), ctx.photoId() + "-FIN", ctx);
        clo.path("rejets").forEach(j -> { if (rejets.size() < 10_000) rejets.add(rejet(j)); });
        long integrees = clo.has("lignesIntegrees") ? clo.path("lignesIntegrees").asLong() : acceptees;
        long rejetees = clo.has("lignesRejetees") ? clo.path("lignesRejetees").asLong() : nbRejets;
        LOG.info("Photo {} livrée par API REST : {} lots, statut Hub {}, {} intégrées, {} rejetées", ctx.photoId(), sequence, clo.path("statut").asText("?"), integrees, rejetees);
        return new ResultatLivraison(props.rest().urlBase(), ctx.lignes(), new BilanIntegration(integrees, rejetees, rejets, List.of("API " + url(r.chemins().cloture(), ctx, sequence))));
    }

    private static BilanIntegration.Rejet rejet(JsonNode j) {
        return new BilanIntegration.Rejet(j.path("ligne_numero").asText(null), j.path("code_erreur").asText(null), j.path("message_erreur").asText(null), j.path("id_impaye_cbs").asText(null), j.path("numero_echeance").asText(null));
    }

    private JsonNode appeler(String methode, String url, ObjectNode corps, String cleIdempotence, ContextePhoto ctx) {
        return Tentatives.executer(methode + " " + url, props.rest().retry(), attente, () -> {
            HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(url)).timeout(props.rest().timeout())
                    .header("Content-Type", "application/json").header("Accept", "application/json")
                    .header("Idempotency-Key", cleIdempotence).header("X-Trace-Id", ctx.traceId()).header("X-Flux", "FIMP01")
                    .method(methode, HttpRequest.BodyPublishers.ofByteArray(MessagesJson.JSON.writeValueAsBytes(corps)));
            authentifier(b);
            HttpResponse<String> rep = http.send(b.build(), HttpResponse.BodyHandlers.ofString());
            int s = rep.statusCode();
            if (s >= 200 && s < 300) return rep.body() == null || rep.body().isBlank() ? MessagesJson.JSON.createObjectNode() : MessagesJson.JSON.readTree(rep.body());
            String detail = "HTTP " + s + " " + (rep.body() == null ? "" : rep.body().substring(0, Math.min(300, rep.body().length())));
            if (s == 401 && props.rest().auth().type() == Fimp01Properties.Auth.Type.OAUTH2) { expirationJeton = Instant.EPOCH; throw new IOException(detail); }
            if (s == 429 || s >= 500) throw new IOException(detail);
            throw new Tentatives.NonRejouable(detail);
        });
    }

    private void authentifier(HttpRequest.Builder b) throws IOException, InterruptedException {
        var a = props.rest().auth();
        switch (a.type()) {
            case BEARER -> b.header("Authorization", "Bearer " + a.jeton());
            case CLE_API -> b.header(a.enteteCle() == null ? "X-API-Key" : a.enteteCle(), a.jeton());
            case OAUTH2 -> b.header("Authorization", "Bearer " + jetonOauth());
            case AUCUNE -> { }
        }
    }

    /** OAuth2 client credentials, jeton mis en cache jusqu'à expiration. */
    private synchronized String jetonOauth() throws IOException, InterruptedException {
        if (jetonOauth != null && Instant.now().isBefore(expirationJeton)) return jetonOauth;
        var a = props.rest().auth();
        String form = "grant_type=client_credentials&client_id=" + enc(a.clientId()) + "&client_secret=" + enc(a.clientSecret()) + (a.scope() == null ? "" : "&scope=" + enc(a.scope()));
        HttpResponse<String> r = http.send(HttpRequest.newBuilder(URI.create(a.urlJeton())).timeout(props.rest().timeout())
                .header("Content-Type", "application/x-www-form-urlencoded").POST(HttpRequest.BodyPublishers.ofString(form)).build(), HttpResponse.BodyHandlers.ofString());
        if (r.statusCode() != 200) throw new IOException("Obtention du jeton OAuth2 : HTTP " + r.statusCode());
        JsonNode j = MessagesJson.JSON.readTree(r.body());
        jetonOauth = j.path("access_token").asText();
        expirationJeton = Instant.now().plusSeconds(Math.max(30, j.path("expires_in").asLong(300) - 30));
        return jetonOauth;
    }

    private static String enc(String s) { return URLEncoder.encode(s == null ? "" : s, StandardCharsets.UTF_8); }

    /** Synchrone : le bilan a été obtenu à la clôture et enregistré dans l'état de la photo. */
    @Override
    public Optional<BilanIntegration> retours(EtatPhoto etat) { return Optional.ofNullable(etat.bilan()); }
}
