package ma.eqdom.middleware.fimp01.config;

import com.zaxxer.hikari.HikariDataSource;
import ma.eqdom.middleware.fimp01.job.Repertoires;
import ma.eqdom.middleware.fimp01.livraison.Livraison;
import ma.eqdom.middleware.fimp01.livraison.MessagesJson;
import ma.eqdom.middleware.fimp01.livraison.amqp.LivraisonRabbit;
import ma.eqdom.middleware.fimp01.livraison.fichier.LivraisonBatchCsv;
import ma.eqdom.middleware.fimp01.livraison.fichier.TransportCft;
import ma.eqdom.middleware.fimp01.livraison.fichier.TransportSftp;
import ma.eqdom.middleware.fimp01.livraison.rest.LivraisonRest;
import ma.eqdom.middleware.fimp01.mapping.MapperImpaye;
import org.springframework.amqp.rabbit.connection.ConnectionFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.autoconfigure.batch.BatchDataSource;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.autoconfigure.jdbc.DataSourceProperties;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;

import javax.sql.DataSource;
import java.nio.charset.Charset;
import java.time.Clock;
import java.time.ZoneId;

/** Assemblage : sources de données, horloge, mapping, et choix du pattern de livraison selon la configuration. */
@Configuration
public class Fimp01Config {

    /** Métadonnées Spring Batch : base embarquée, indépendante de l'Infocentre (aucune écriture sur l'Infocentre). */
    @Bean @Primary @ConfigurationProperties("spring.datasource")
    public DataSourceProperties batchDataSourceProperties() { return new DataSourceProperties(); }

    @Bean @Primary @BatchDataSource
    public DataSource batchDataSource(DataSourceProperties p) { return p.initializeDataSourceBuilder().build(); }

    /** Infocentre (CI-IMP-A) : compte de service, connexions en lecture seule. */
    @Bean(name = "infocentreDataSource", destroyMethod = "close")
    public HikariDataSource infocentreDataSource(Fimp01Properties props) {
        var i = props.infocentre();
        HikariDataSource ds = new HikariDataSource();
        ds.setPoolName("infocentre");
        ds.setJdbcUrl(i.url());
        ds.setUsername(i.username());
        ds.setPassword(i.password());
        if (i.driverClassName() != null) ds.setDriverClassName(i.driverClassName());
        ds.setReadOnly(true);
        ds.setMaximumPoolSize(2);
        ds.setInitializationFailTimeout(-1); // l'indisponibilité est gérée par le job (E001), pas au démarrage
        return ds;
    }

    @Bean @ConditionalOnMissingBean
    public Clock horloge(Fimp01Properties props) { return Clock.system(ZoneId.of(props.fuseauHoraire())); }

    @Bean @ConditionalOnMissingBean
    public Attente attente() { return Attente.REELLE; }

    @Bean
    public MapperImpaye mapperImpaye(Fimp01Properties props) { return new MapperImpaye(props); }

    @Bean
    public MessagesJson messagesJson(Clock horloge) { return new MessagesJson(horloge); }

    @Bean
    public Livraison livraison(Fimp01Properties props, ObjectProvider<ConnectionFactory> rabbit, MessagesJson messages, Attente attente, Repertoires reps) {
        valider(props);
        return switch (props.pattern()) {
            case RABBITMQ_JSON -> new LivraisonRabbit(props, rabbit.getObject(), messages, attente, reps);
            case REST_JSON -> new LivraisonRest(props, messages, attente);
            case BATCH_CSV -> new LivraisonBatchCsv(props, props.batchCsv().transport() == Fimp01Properties.BatchCsv.Transport.SFTP
                    ? new TransportSftp(props.batchCsv().sftp()) : new TransportCft(props.batchCsv().cft()), attente, reps);
        };
    }

    /** Contrôles de démarrage : le job refuse de démarrer sur une configuration incomplète. */
    static void valider(Fimp01Properties p) {
        var f = p.fichier();
        if (f.separateur().length() != 1) throw new IllegalStateException("fimp01.fichier.separateur doit être un seul caractère");
        Charset.forName(f.encodage());
        var sup = f.colonneSupplementaire();
        if (sup != null && (sup.nom() == null || sup.nom().isBlank()) && sup.valeur() != null)
            throw new IllegalStateException("fimp01.fichier.colonne-supplementaire : nom obligatoire si une valeur est fournie (PO-01)");
        switch (p.pattern()) {
            case BATCH_CSV -> {
                if (p.batchCsv() == null) throw new IllegalStateException("fimp01.batch-csv obligatoire pour le pattern BATCH_CSV");
                if (p.batchCsv().transport() == Fimp01Properties.BatchCsv.Transport.SFTP && (p.batchCsv().sftp() == null || p.batchCsv().sftp().host() == null))
                    throw new IllegalStateException("fimp01.batch-csv.sftp.host obligatoire (transport SFTP)");
                if (p.batchCsv().transport() == Fimp01Properties.BatchCsv.Transport.CFT && (p.batchCsv().cft() == null || p.batchCsv().cft().part() == null || p.batchCsv().cft().idf() == null))
                    throw new IllegalStateException("fimp01.batch-csv.cft.part et idf obligatoires (transport CFT)");
            }
            case REST_JSON -> { if (p.rest() == null || p.rest().urlBase() == null) throw new IllegalStateException("fimp01.rest.url-base obligatoire pour le pattern REST_JSON"); }
            case RABBITMQ_JSON -> { if (p.rabbitmq() == null) throw new IllegalStateException("fimp01.rabbitmq obligatoire pour le pattern RABBITMQ_JSON"); }
        }
    }
}
