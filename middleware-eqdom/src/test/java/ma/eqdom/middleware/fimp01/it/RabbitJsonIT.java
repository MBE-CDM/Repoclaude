package ma.eqdom.middleware.fimp01.it;

import com.fasterxml.jackson.databind.JsonNode;
import ma.eqdom.middleware.fimp01.livraison.MessagesJson;
import ma.eqdom.middleware.fimp01.supervision.CodeErreur;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.amqp.core.Binding;
import org.springframework.amqp.core.BindingBuilder;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.MessageBuilder;
import org.springframework.amqp.core.MessageDeliveryMode;
import org.springframework.amqp.core.Queue;
import org.springframework.amqp.core.TopicExchange;
import org.springframework.amqp.rabbit.connection.ConnectionFactory;
import org.springframework.amqp.rabbit.core.RabbitAdmin;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.RabbitMQContainer;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** Pattern 1 – RabbitMQ JSON asynchrone : publication confirmée DEBUT/LOT/FIN, bilan reçu plus tard, message non routé = NACK. */
@SpringBootTest(properties = {"fimp01.pattern=RABBITMQ_JSON", "fimp01.rabbitmq.taille-lot=2"})
@Import({BaseIT.Horloge.class, BaseIT.SansAttente.class})
class RabbitJsonIT extends BaseIT {
    static final RabbitMQContainer RABBIT = new RabbitMQContainer("rabbitmq:3.13-management-alpine");
    static { RABBIT.start(); }
    static final String FILE_HUB = "hub.impayes.entree";

    @DynamicPropertySource
    static void proprietes(DynamicPropertyRegistry r) {
        proprietesCommunes(r, nouveauRepertoire());
        r.add("spring.rabbitmq.host", RABBIT::getHost);
        r.add("spring.rabbitmq.port", RABBIT::getAmqpPort);
        r.add("spring.rabbitmq.username", RABBIT::getAdminUsername);
        r.add("spring.rabbitmq.password", RABBIT::getAdminPassword);
    }

    @Autowired ConnectionFactory cf;
    RabbitAdmin admin;
    RabbitTemplate template;

    @BeforeEach
    void lierFileDuHub() {
        admin = new RabbitAdmin(cf);
        template = new RabbitTemplate(cf);
        admin.declareQueue(new Queue(FILE_HUB, true));
        admin.declareBinding(BindingBuilder.bind(new Queue(FILE_HUB)).to(new TopicExchange("hub.paiement.impayes")).with("impayes.photo"));
        admin.purgeQueue(FILE_HUB, false);
        admin.purgeQueue("fimp01.impayes.retours", false);
        Infocentre.charge(20250124);
        Infocentre.exempleFiche();
        Infocentre.physique(2, "Alami", "Sara", "BK112233");
        Infocentre.contrat(1001, "DOS-1001", "CA", 2);
        for (int i = 1; i <= 4; i++) Infocentre.impaye("EQD", 1001, 20241201, i, 100_000, 0, 100_000, "ECH", null, 20250124);
    }

    private List<Message> recevoirTout() {
        List<Message> l = new ArrayList<>();
        Message m;
        while ((m = template.receive(FILE_HUB, 2000)) != null) l.add(m);
        return l;
    }

    @Test
    void publicationConfirmeeDebutLotsFin() throws Exception {
        var r = service.lancer(null);
        assertThat(r.statut()).isEqualTo("OK");
        assertThat(r.etat().cible()).isEqualTo("amqp://hub.paiement.impayes/impayes.photo");
        List<Message> msgs = recevoirTout();
        assertThat(msgs).extracting(m -> m.getMessageProperties().getType()).containsExactly("DEBUT_PHOTO", "LOT", "LOT", "LOT", "FIN_PHOTO");
        assertThat(msgs).extracting(m -> m.getMessageProperties().getMessageId())
                .containsExactly("FIMP01-20250124-DEBUT", "FIMP01-20250124-000001", "FIMP01-20250124-000002", "FIMP01-20250124-000003", "FIMP01-20250124-FIN");
        assertThat(msgs).allMatch(m -> m.getMessageProperties().getReceivedDeliveryMode() == MessageDeliveryMode.PERSISTENT
                && "application/json".equals(m.getMessageProperties().getContentType()) && "FIMP01-20250124".equals(m.getMessageProperties().getCorrelationId()));
        int lignes = 0;
        for (Message m : msgs.subList(1, 4)) {
            JsonNode n = MessagesJson.JSON.readTree(m.getBody());
            lignes += n.path("lignes").size();
            assertThat(n.path("lignes").get(0).path("Client_type").asText()).isEqualTo("PHYSIQUE");
        }
        assertThat(lignes).isEqualTo(5);
        JsonNode fin = MessagesJson.JSON.readTree(msgs.get(4).getBody());
        assertThat(fin.path("nbLots").asInt()).isEqualTo(3);
        assertThat(fin.path("nbLignes").asInt()).isEqualTo(5);
        assertThat(fin.path("sommeRestantDu").decimalValue()).isEqualByComparingTo(new BigDecimal("1200.00"));
        JsonNode lot = MessagesJson.JSON.readTree(msgs.get(3).getBody());
        assertThat(lot.path("lignes").get(0).path("montant_initial_echeance").decimalValue()).isEqualByComparingTo("1000.00");
        assertThat(lot.path("lignes").get(0).path("client_rs").isNull()).isTrue();

        // Asynchrone : bilan absent tant que le Hub n'a pas répondu…
        assertThat(service.collecterRetours(J_MOINS_1).statut()).isEqualTo("EN_ATTENTE");
        // …puis BILAN_PHOTO publié par le Hub sur la file de retours.
        String bilan = """
                {"entete":{"flux":"FIMP01","type":"BILAN_PHOTO","photoId":"FIMP01-20250124","dateArrete":"2025-01-24"},
                 "lignesIntegrees":4,"lignesRejetees":1,
                 "rejets":[{"ligne_numero":"2","code_erreur":"FORMAT_EMAIL","message_erreur":"email invalide","id_impaye_cbs":"1001-2-ECH","numero_echeance":"ECH-2024-0002"}]}""";
        template.send("", "fimp01.impayes.retours", MessageBuilder.withBody(bilan.getBytes(StandardCharsets.UTF_8)).setContentType("application/json").setMessageId("bilan-1").build());
        var retours = service.collecterRetours(J_MOINS_1);
        assertThat(retours.code()).isEqualTo(CodeErreur.E007);
        assertThat(retours.etat().bilan().lignesIntegrees()).isEqualTo(4);
        assertThat(retours.etat().bilan().rejets()).singleElement().satisfies(x -> assertThat(x.codeErreur()).isEqualTo("FORMAT_EMAIL"));
    }

    @Test
    void messageNonRouteNackE006PuisRedepot() {
        admin.removeBinding(new Binding(FILE_HUB, Binding.DestinationType.QUEUE, "hub.paiement.impayes", "impayes.photo", null));
        var r = service.lancer(null);
        assertThat(r.code()).isEqualTo(CodeErreur.E006);
        assertThat(r.message()).contains("non routé");
        lierFileDuHubSeulement();
        var redepot = service.redeposer(J_MOINS_1);
        assertThat(redepot.statut()).isEqualTo("OK");
        assertThat(recevoirTout()).extracting(m -> m.getMessageProperties().getType()).containsExactly("DEBUT_PHOTO", "LOT", "LOT", "LOT", "FIN_PHOTO");
    }

    private void lierFileDuHubSeulement() {
        admin.declareBinding(BindingBuilder.bind(new Queue(FILE_HUB)).to(new TopicExchange("hub.paiement.impayes")).with("impayes.photo"));
    }
}
