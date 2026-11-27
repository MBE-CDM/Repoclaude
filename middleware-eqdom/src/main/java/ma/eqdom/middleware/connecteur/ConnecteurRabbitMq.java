package ma.eqdom.middleware.connecteur;

import com.rabbitmq.client.Channel;
import ma.eqdom.middleware.moteur.modele.DefinitionFlux;
import ma.eqdom.middleware.moteur.modele.ResultatTest;
import org.springframework.amqp.core.AcknowledgeMode;
import org.springframework.amqp.core.Binding;
import org.springframework.amqp.core.BindingBuilder;
import org.springframework.amqp.core.DirectExchange;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.MessageBuilder;
import org.springframework.amqp.core.MessageDeliveryMode;
import org.springframework.amqp.core.Queue;
import org.springframework.amqp.core.QueueBuilder;
import org.springframework.amqp.core.TopicExchange;
import org.springframework.amqp.rabbit.connection.ConnectionFactory;
import org.springframework.amqp.rabbit.core.RabbitAdmin;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.amqp.rabbit.listener.SimpleMessageListenerContainer;
import org.springframework.amqp.rabbit.listener.api.ChannelAwareMessageListener;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.scheduling.support.CronTrigger;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.util.Properties;
import java.util.concurrent.ScheduledFuture;

/**
 * Listener RabbitMQ d'un flux (CI-A : XLoan publie 1 message par échéance) :
 * <ul>
 *   <li>consommation de la file de la fiche, prefetch, acquittement MANUEL ;</li>
 *   <li>message conforme : ajouté au lot en cours (persisté) puis ACK ;</li>
 *   <li>doublon technique : ACK, ligne non ajoutée, journalisé ;</li>
 *   <li>message non conforme (E001–E004) : NACK sans requeue → DLX → DLQ ;</li>
 *   <li>erreur technique : retry 1 s / 3 s / 9 s puis NACK → DLQ ;</li>
 *   <li>clôture du lot au cut-off (cron) ou manuelle depuis la console, puis dépôt du fichier (CI-B).</li>
 * </ul>
 */
public class ConnecteurRabbitMq extends ConnecteurFlux {
    private final ConnectionFactory cf;
    private final TaskScheduler planificateur;
    private SimpleMessageListenerContainer conteneur;
    private ScheduledFuture<?> cutoff;

    public ConnecteurRabbitMq(DefinitionFlux def, ConnecteursProperties props, StockageFlux stockage, DepotFichier depot, Clock horloge,
                              ConnectionFactory cf, TaskScheduler planificateur) {
        super(def, props, stockage, depot, horloge);
        this.cf = cf; this.planificateur = planificateur;
    }

    private DefinitionFlux.Amqp amqp() {
        DefinitionFlux.Amqp a = def.entree().amqp();
        if (a == null || a.queue() == null) throw new IllegalStateException("Topologie RabbitMQ absente de la définition (entree.amqp.queue)");
        return a;
    }

    @Override public String typeListener() { return "Listener RabbitMQ"; }

    @Override public String listener() {
        var a = def.entree().amqp();
        return a == null ? "file non définie" : "file " + a.queue() + " ← exchange " + a.exchange() + " / " + a.routingKey() + " · DLQ " + a.dlq();
    }

    /** Déclare la topologie de la fiche : exchange (topic), file avec DLX, DLX (direct) et DLQ. Idempotent. */
    public void declarerTopologie() {
        var a = amqp();
        RabbitAdmin admin = new RabbitAdmin(cf);
        String dlx = a.dlx() == null ? a.queue() + ".dlx" : a.dlx(), dlq = a.dlq() == null ? a.queue() + ".dlq" : a.dlq();
        admin.declareExchange(new DirectExchange(dlx, true, false));
        admin.declareQueue(QueueBuilder.durable(dlq).build());
        admin.declareBinding(new Binding(dlq, Binding.DestinationType.QUEUE, dlx, dlq, null));
        admin.declareQueue(QueueBuilder.durable(a.queue()).withArgument("x-dead-letter-exchange", dlx).withArgument("x-dead-letter-routing-key", dlq).build());
        if (a.exchange() != null) {
            admin.declareExchange(new TopicExchange(a.exchange(), true, false));
            admin.declareBinding(BindingBuilder.bind(new Queue(a.queue())).to(new TopicExchange(a.exchange())).with(a.routingKey() == null ? "#" : a.routingKey()));
        }
    }

    @Override
    public synchronized void demarrer() {
        if (etat == Etat.DEMARRE) return;
        try {
            cf.createConnection().close(); // vérifie l'accès au broker avant de démarrer
            declarerTopologie();
            conteneur = new SimpleMessageListenerContainer(cf);
            conteneur.setQueueNames(amqp().queue());
            conteneur.setAcknowledgeMode(AcknowledgeMode.MANUAL);
            conteneur.setPrefetchCount(amqp().prefetch() == null ? 10 : amqp().prefetch());
            conteneur.setConcurrentConsumers(1); // ordre de réception conservé dans le lot
            conteneur.setDefaultRequeueRejected(false);
            conteneur.setMessageListener((ChannelAwareMessageListener) this::surMessage);
            conteneur.start();
            String cron = props.flux(def.code()).cutoff();
            if (cron != null && !cron.isBlank()) cutoff = planificateur.schedule(() -> cloturerLot("cut-off " + cron), new CronTrigger(cron));
            etat = Etat.DEMARRE; erreur = null;
            journaliser("LISTENER", amqp().queue(), "DEMARRE", null, "écoute de " + amqp().queue() + (cron == null || cron.isBlank() ? " ; clôture du lot manuelle" : " ; cut-off " + cron));
        } catch (Exception e) {
            etat = Etat.ERREUR;
            erreur = "RabbitMQ injoignable ou topologie refusée : " + racine(e);
            journaliser("LISTENER", null, "ERREUR", code("technique"), erreur);
            if (conteneur != null) conteneur.stop();
        }
    }

    @Override
    public synchronized void arreter() {
        if (conteneur != null) conteneur.stop();
        if (cutoff != null) cutoff.cancel(false);
        conteneur = null; cutoff = null;
        if (etat != Etat.ERREUR) journaliser("LISTENER", null, "ARRETE", null, "listener arrêté ; lot en cours conservé");
        etat = Etat.ARRETE;
    }

    private void surMessage(Message m, Channel canal) throws Exception {
        long tag = m.getMessageProperties().getDeliveryTag();
        String corps = new String(m.getBody(), StandardCharsets.UTF_8);
        Exception derniere = null;
        for (int tentative = 1; tentative <= props.retry().size() + 1; tentative++) {
            try {
                ResultatTest.Unite u = recevoir(corps, "MESSAGE");
                if ("REJETE".equals(u.statut)) canal.basicNack(tag, false, false); // → DLX → DLQ, sans retry
                else canal.basicAck(tag, false);                                 // accepté (persisté) ou doublon
                return;
            } catch (Exception e) {
                derniere = e;
                if (tentative <= props.retry().size()) attendre(props.retry().get(tentative - 1));
            }
        }
        compter("erreursTechniques");
        journaliser("MESSAGE", m.getMessageProperties().getMessageId(), "ERREUR", code("technique"), "erreur technique après retries → DLQ : " + racine(derniere));
        canal.basicNack(tag, false, false);
    }

    /** Publie un message sur l'exchange de la fiche, comme le ferait XLoan (test depuis la console). */
    public void publier(String json) {
        var a = amqp();
        declarerTopologie();
        Message msg = MessageBuilder.withBody(json.getBytes(StandardCharsets.UTF_8)).setContentType("application/json")
                .setDeliveryMode(MessageDeliveryMode.PERSISTENT).setAppId("console-middleware").build();
        new RabbitTemplate(cf).send(a.exchange() == null ? "" : a.exchange(), a.exchange() == null ? a.queue() : a.routingKey(), msg);
    }

    /** Nombre de messages en DLQ (et en attente dans la file). */
    public long[] profondeurs() {
        try {
            var a = amqp();
            RabbitAdmin admin = new RabbitAdmin(cf);
            Properties q = admin.getQueueProperties(a.queue()), d = admin.getQueueProperties(a.dlq() == null ? a.queue() + ".dlq" : a.dlq());
            return new long[]{q == null ? -1 : ((Number) q.get(RabbitAdmin.QUEUE_MESSAGE_COUNT)).longValue(), d == null ? -1 : ((Number) d.get(RabbitAdmin.QUEUE_MESSAGE_COUNT)).longValue()};
        } catch (Exception e) { return new long[]{-1, -1}; }
    }

    /** Récupère (et retire) les messages de la DLQ pour analyse, ou les republie dans la file après correction. */
    public java.util.List<String> lireDlq(int max) {
        var a = amqp();
        RabbitTemplate t = new RabbitTemplate(cf);
        java.util.List<String> l = new java.util.ArrayList<>();
        Message m;
        while (l.size() < max && (m = t.receive(a.dlq() == null ? a.queue() + ".dlq" : a.dlq(), 500)) != null) l.add(new String(m.getBody(), StandardCharsets.UTF_8));
        return l;
    }

    @Override
    public synchronized java.util.Map<String, Object> vue() {
        var m = super.vue();
        if (etat != Etat.ERREUR) {
            long[] p = profondeurs();
            m.put("fileEnAttente", p[0]);
            m.put("dlq", p[1]);
        }
        return m;
    }

    static String racine(Throwable e) {
        Throwable t = e;
        while (t != null && t.getCause() != null && t.getCause() != t) t = t.getCause();
        return t == null ? "" : t.getClass().getSimpleName() + (t.getMessage() == null ? "" : " : " + t.getMessage());
    }
}
