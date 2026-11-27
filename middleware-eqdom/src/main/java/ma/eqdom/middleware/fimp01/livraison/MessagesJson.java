package ma.eqdom.middleware.fimp01.livraison;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.databind.json.JsonMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.fasterxml.jackson.core.JsonGenerator;
import ma.eqdom.middleware.fimp01.mapping.ColonneHub;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Contrat JSON commun aux patterns 1 (RabbitMQ) et 2 (REST) – proposition validée par le projet, à confirmer
 * avec l'équipe Hub. Les lignes reprennent les 27 colonnes du CI-IMP-B, mêmes noms et même casse :
 * montants en nombres décimaux exacts (2 décimales), nb_jours_impaye entier, champ vide → null.
 *
 * <pre>
 * entete : { flux, version, type, photoId, messageId, traceId, dateArrete, horodatage }
 * DEBUT_PHOTO : { entete, nbLignesAnnoncees, sommeRestantDuAnnoncee }
 * LOT         : { entete, sequence, nbLignes, lignes: [ {27 colonnes} ] }
 * FIN_PHOTO   : { entete, nbLots, nbLignes, sommeRestantDu }
 * </pre>
 * Le Hub n'applique la photo (et le versioning DISPARU_PHOTO) qu'à réception de FIN_PHOTO / de la clôture.
 */
public class MessagesJson {
    public static final String VERSION = "1.0";
    private static final Set<String> MONTANTS = Set.of("montant_initial_echeance", "montant_deja_paye", "montant_restant_du");
    public static final ObjectMapper JSON = JsonMapper.builder()
            .enable(JsonGenerator.Feature.WRITE_BIGDECIMAL_AS_PLAIN)
            .disable(SerializationFeature.INDENT_OUTPUT).build();

    private final Clock horloge;

    public MessagesJson(Clock horloge) { this.horloge = horloge; }

    public ObjectNode entete(ContextePhoto ctx, String type, String messageId) {
        ObjectNode e = JSON.createObjectNode();
        e.put("flux", "FIMP01").put("version", VERSION).put("type", type).put("photoId", ctx.photoId())
                .put("messageId", messageId).put("traceId", ctx.traceId()).put("dateArrete", ctx.dateArrete().toString())
                .put("horodatage", Instant.now(horloge).toString());
        return e;
    }

    public ObjectNode debut(ContextePhoto ctx) {
        ObjectNode m = JSON.createObjectNode();
        m.set("entete", entete(ctx, "DEBUT_PHOTO", ctx.photoId() + "-DEBUT"));
        m.put("nbLignesAnnoncees", ctx.lignes()).put("sommeRestantDuAnnoncee", ctx.sommeRestantDu());
        return m;
    }

    public ObjectNode lot(ContextePhoto ctx, int sequence, List<Map<String, String>> lignes) {
        ObjectNode m = JSON.createObjectNode();
        m.set("entete", entete(ctx, "LOT", messageIdLot(ctx, sequence)));
        m.put("sequence", sequence).put("nbLignes", lignes.size());
        ArrayNode a = m.putArray("lignes");
        for (Map<String, String> l : lignes) a.add(ligne(l));
        return m;
    }

    public ObjectNode fin(ContextePhoto ctx, int nbLots) {
        ObjectNode m = JSON.createObjectNode();
        m.set("entete", entete(ctx, "FIN_PHOTO", ctx.photoId() + "-FIN"));
        m.put("nbLots", nbLots).put("nbLignes", ctx.lignes()).put("sommeRestantDu", ctx.sommeRestantDu());
        return m;
    }

    public static String messageIdLot(ContextePhoto ctx, int sequence) { return ctx.photoId() + "-" + String.format("%06d", sequence); }

    /** Ligne CSV (nom de colonne → valeur) → objet JSON typé, dans l'ordre du CI. */
    public static ObjectNode ligne(Map<String, String> l) {
        ObjectNode o = JSON.createObjectNode();
        for (String col : ColonneHub.NOMS) {
            String v = l.getOrDefault(col, "");
            if (v.isEmpty()) o.putNull(col);
            else if (MONTANTS.contains(col)) { try { o.put(col, new BigDecimal(v)); } catch (NumberFormatException e) { o.put(col, v); } }
            else if (col.equals("nb_jours_impaye")) { try { o.put(col, Long.parseLong(v)); } catch (NumberFormatException e) { o.put(col, v); } }
            else o.put(col, v);
        }
        return o;
    }
}
