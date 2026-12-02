package ma.eqdom.middleware.fimp01.livraison.amqp;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import ma.eqdom.middleware.fimp01.config.Attente;
import ma.eqdom.middleware.fimp01.config.Fimp01Properties;
import ma.eqdom.middleware.fimp01.fichier.LecteurPhoto;
import ma.eqdom.middleware.fimp01.job.EtatPhoto;
import ma.eqdom.middleware.fimp01.job.Repertoires;
import ma.eqdom.middleware.fimp01.livraison.BilanIntegration;
import ma.eqdom.middleware.fimp01.livraison.ContextePhoto;
import ma.eqdom.middleware.fimp01.livraison.Livraison;
import ma.eqdom.middleware.fimp01.livraison.MessagesJson;
import ma.eqdom.middleware.fimp01.livraison.ResultatLivraison;
import ma.eqdom.middleware.fimp01.livraison.Tentatives;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.core.ExchangeBuilder;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.MessageBuilder;
import org.springframework.amqp.core.MessageDeliveryMode;
import org.springframework.amqp.core.QueueBuilder;
import org.springframework.amqp.rabbit.connection.ConnectionFactory;
import org.springframework.amqp.rabbit.connection.CorrelationData;
import org.springframework.amqp.rabbit.core.RabbitAdmin;
import org.springframework.amqp.rabbit.core.RabbitTemplate;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.TimeUnit;

/**
 * Pattern 1 – RabbitMQ JSON, asynchrone.
 * Publication persistante DEBUT_PHOTO → LOT×n → FIN_PHOTO sur l'exchange configuré, avec confirmations éditeur
 * et retours « mandatory » : ACK = toutes les publications confirmées et routées ; sinon NACK → retry → E006.
 * Les messageId sont stables (FIMP01-YYYYMMDD-seq) : un rejeu est dédoublonnable par le Hub.
 * Le bilan d'intégration arrive plus tard (BILAN_PHOTO) sur la file de retours.
 */
public class LivraisonRabbit implements Livraison {
    private static final Logger LOG = LoggerFactory.getLogger(LivraisonRabbit.class);
    private final Fimp01Properties props;
    private final RabbitTemplate template;
    private final MessagesJson messages;
    private final Attente attente;
    private final Repertoires reps;

    public LivraisonRabbit(Fimp01Properties props, ConnectionFactory cf, MessagesJson messages, Attente attente, Repertoires reps) {
        this.props = props; this.messages = messages; this.attente = attente; this.reps = reps;
        this.template = new RabbitTemplate(cf);
        this.template.setMandatory(true);
        if (props.rabbitmq().declarer()) {
            var r = props.rabbitmq();
            RabbitAdmin admin = new RabbitAdmin(cf);
            admin.declareExchange(ExchangeBuilder.topicExchange(r.exchange()).durable(true).build());
            admin.declareQueue(QueueBuilder.durable(r.fileRetours()).build());
        }
    }

    @Override public Fimp01Properties.Pattern pattern() { return Fimp01Properties.Pattern.RABBITMQ_JSON; }

    private String cible() { var r = props.rabbitmq(); return "amqp://" + r.exchange() + "/" + r.routingKey(); }

    @Override
    public ResultatLivraison livrer(Path photo, ContextePhoto ctx) {
        int lots = Tentatives.executer("Publication RabbitMQ " + ctx.photoId(), props.rabbitmq().retry(), attente, () -> publier(photo, ctx));
        LOG.info("Photo {} publiée sur {} : {} lignes en {} lots, toutes confirmées par le broker", ctx.photoId(), cible(), ctx.lignes(), lots);
        return new ResultatLivraison(cible(), ctx.lignes(), null);
    }

    private int publier(Path photo, ContextePhoto ctx) throws Exception {
        var r = props.rabbitmq();
        List<CorrelationData> enAttente = new ArrayList<>();
        envoyer(messages.debut(ctx), "DEBUT_PHOTO", ctx, enAttente);
        int sequence = 0;
        try (LecteurPhoto l = new LecteurPhoto(photo, props.fichier())) {
            List<Map<String, String>> lot = new ArrayList<>(r.tailleLot());
            while (l.hasNext()) {
                lot.add(l.next());
                if (lot.size() == r.tailleLot()) { envoyer(messages.lot(ctx, ++sequence, lot), "LOT", ctx, enAttente); lot.clear(); confirmer(enAttente); }
            }
            if (!lot.isEmpty()) envoyer(messages.lot(ctx, ++sequence, lot), "LOT", ctx, enAttente);
        }
        confirmer(enAttente); // FIN_PHOTO n'est émis que si tous les lots sont confirmés
        envoyer(messages.fin(ctx, sequence), "FIN_PHOTO", ctx, enAttente);
        confirmer(enAttente);
        return sequence;
    }

    private void envoyer(ObjectNode corps, String type, ContextePhoto ctx, List<CorrelationData> enAttente) throws IOException {
        String messageId = corps.get("entete").get("messageId").asText();
        Message m = MessageBuilder.withBody(MessagesJson.JSON.writeValueAsBytes(corps))
                .setContentType("application/json").setContentEncoding(StandardCharsets.UTF_8.name())
                .setDeliveryMode(MessageDeliveryMode.PERSISTENT).setMessageId(messageId).setCorrelationId(ctx.photoId())
                .setType(type).setAppId("middleware-fimp01")
                .setHeader("flux", "FIMP01").setHeader("dateArrete", ctx.dateArrete().toString()).setHeader("traceId", ctx.traceId()).build();
        CorrelationData cd = new CorrelationData(messageId);
        template.send(props.rabbitmq().exchange(), props.rabbitmq().routingKey(), m, cd);
        enAttente.add(cd);
    }

    private void confirmer(List<CorrelationData> enAttente) throws Exception {
        long timeout = props.rabbitmq().delaiConfirmation().toMillis();
        for (CorrelationData cd : enAttente) {
            var confirm = cd.getFuture().get(timeout, TimeUnit.MILLISECONDS);
            if (!confirm.isAck()) throw new IOException("NACK du broker pour " + cd.getId() + " : " + confirm.getReason());
            if (cd.getReturned() != null) throw new IOException("message " + cd.getId() + " non routé (" + cd.getReturned().getReplyText() + ") : aucune file liée à " + props.rabbitmq().routingKey());
        }
        enAttente.clear();
    }

    /**
     * Consomme les bilans BILAN_PHOTO disponibles sur la file de retours (asynchrone). Un bilan d'une autre date est
     * rangé dans l'état de cette date ; renvoie celui de la photo demandée s'il est présent.
     */
    @Override
    public Optional<BilanIntegration> retours(EtatPhoto etat) {
        BilanIntegration trouve = null;
        Message m;
        while ((m = template.receive(props.rabbitmq().fileRetours(), 2000)) != null) {
            try {
                JsonNode n = MessagesJson.JSON.readTree(m.getBody());
                String type = n.path("entete").path("type").asText();
                if (!"BILAN_PHOTO".equals(type)) { LOG.warn("Message de retour ignoré (type {})", type); continue; }
                LocalDate date = LocalDate.parse(n.path("entete").path("dateArrete").asText());
                List<BilanIntegration.Rejet> rejets = new ArrayList<>();
                for (JsonNode j : n.path("rejets")) rejets.add(new BilanIntegration.Rejet(j.path("ligne_numero").asText(null), j.path("code_erreur").asText(null), j.path("message_erreur").asText(null), j.path("id_impaye_cbs").asText(null), j.path("numero_echeance").asText(null)));
                BilanIntegration b = new BilanIntegration(n.path("lignesIntegrees").asLong(), n.path("lignesRejetees").asLong(), rejets, List.of(props.rabbitmq().fileRetours() + "#" + m.getMessageProperties().getMessageId()));
                if (date.equals(etat.dateArrete())) trouve = b;
                else reps.lire(date).ifPresent(e -> reps.enregistrer(e.avecBilan(b)));
            } catch (Exception e) {
                LOG.error("Message de retour illisible sur {} : {}", props.rabbitmq().fileRetours(), e.getMessage());
            }
        }
        return Optional.ofNullable(trouve);
    }
}
