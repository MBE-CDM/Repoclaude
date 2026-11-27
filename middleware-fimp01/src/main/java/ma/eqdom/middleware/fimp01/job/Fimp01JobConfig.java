package ma.eqdom.middleware.fimp01.job;

import ma.eqdom.middleware.fimp01.config.Attente;
import ma.eqdom.middleware.fimp01.config.Fimp01Properties;
import ma.eqdom.middleware.fimp01.extraction.AttenteChargementTasklet;
import ma.eqdom.middleware.fimp01.extraction.ExtractionReader;
import ma.eqdom.middleware.fimp01.extraction.LigneInfocentre;
import ma.eqdom.middleware.fimp01.extraction.RequeteSql;
import ma.eqdom.middleware.fimp01.mapping.LigneHub;
import ma.eqdom.middleware.fimp01.mapping.MapperImpaye;
import ma.eqdom.middleware.fimp01.supervision.Metriques;
import org.springframework.batch.core.Job;
import org.springframework.batch.core.Step;
import org.springframework.batch.core.configuration.annotation.StepScope;
import org.springframework.batch.core.job.builder.JobBuilder;
import org.springframework.batch.core.repository.JobRepository;
import org.springframework.batch.core.step.builder.StepBuilder;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.transaction.PlatformTransactionManager;

import javax.sql.DataSource;

/**
 * Job Spring Batch FIMP01 (fiche § 4) :
 * attenteChargement (tasklet) → extractionPhoto (chunk : curseur JDBC → mapping/contrôles → CSV) → finalisation (contrôles, livraison).
 * Un rejeu relance tout le job pour la date (photo complète, régénérée à l'identique) : pas de reprise au milieu d'un chunk.
 */
@Configuration
public class Fimp01JobConfig {

    @Bean
    public Job fimp01Job(JobRepository repo, Step attenteChargement, Step extractionPhoto, Step finalisation) {
        return new JobBuilder("fimp01", repo).start(attenteChargement).next(extractionPhoto).next(finalisation).build();
    }

    @Bean
    public Step attenteChargement(JobRepository repo, PlatformTransactionManager tx, AttenteChargementTasklet t) {
        return new StepBuilder("attenteChargement", repo).tasklet(t, tx).allowStartIfComplete(true).build();
    }

    @Bean
    public Step extractionPhoto(JobRepository repo, PlatformTransactionManager tx, Fimp01Properties props,
                                ExtractionReader reader, ImpayeProcessor processor, PhotoItemWriter writer) {
        return new StepBuilder("extractionPhoto", repo).<LigneInfocentre, LigneHub>chunk(props.extraction().tailleChunk(), tx)
                .reader(reader).processor(processor).writer(writer).allowStartIfComplete(true).build();
    }

    @Bean
    public Step finalisation(JobRepository repo, PlatformTransactionManager tx, FinalisationTasklet t) {
        return new StepBuilder("finalisation", repo).tasklet(t, tx).allowStartIfComplete(true).build();
    }

    @Bean @StepScope
    public ExtractionReader extractionReader(@Qualifier("infocentreDataSource") DataSource ds, RequeteSql requetes, Fimp01Properties props, Attente attente, SuiviPhoto suivi) {
        return new ExtractionReader(ds, requetes, props, attente, suivi);
    }

    @Bean @StepScope
    public ImpayeProcessor impayeProcessor(MapperImpaye mapper, SuiviPhoto suivi, Metriques metriques) {
        return new ImpayeProcessor(mapper, suivi, metriques);
    }

    @Bean @StepScope
    public PhotoItemWriter photoItemWriter(Fimp01Properties props, Repertoires reps, SuiviPhoto suivi) {
        return new PhotoItemWriter(props, reps, suivi);
    }
}
