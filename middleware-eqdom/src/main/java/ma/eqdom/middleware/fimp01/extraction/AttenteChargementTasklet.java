package ma.eqdom.middleware.fimp01.extraction;

import ma.eqdom.middleware.fimp01.config.Attente;
import ma.eqdom.middleware.fimp01.config.Fimp01Properties;
import ma.eqdom.middleware.fimp01.job.SuiviPhoto;
import ma.eqdom.middleware.fimp01.supervision.CodeErreur;
import ma.eqdom.middleware.fimp01.supervision.Fimp01Exception;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.batch.core.StepContribution;
import org.springframework.batch.core.scope.context.ChunkContext;
import org.springframework.batch.core.step.tasklet.Tasklet;
import org.springframework.batch.repeat.RepeatStatus;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import javax.sql.DataSource;
import java.time.Clock;
import java.time.LocalTime;
import java.time.ZoneId;

/**
 * Étape 1 : attente du chargement de l'Infocentre pour la date d'arrêté (fiche § 4).
 * Tant que la requête de disponibilité ne renvoie rien (ou échoue), on attend jusqu'à l'heure limite ;
 * au-delà : arrêt sans dépôt, FIMP01-E001.
 */
@Component
public class AttenteChargementTasklet implements Tasklet {
    private static final Logger LOG = LoggerFactory.getLogger(AttenteChargementTasklet.class);
    private final Fimp01Properties props;
    private final RequeteSql requetes;
    private final JdbcTemplate jdbc;
    private final Clock horloge;
    private final Attente attente;
    private final SuiviPhoto suivi;

    public AttenteChargementTasklet(Fimp01Properties props, RequeteSql requetes, @Qualifier("infocentreDataSource") DataSource ds,
                                    Clock horloge, Attente attente, SuiviPhoto suivi) {
        this.props = props; this.requetes = requetes; this.jdbc = new JdbcTemplate(ds); this.horloge = horloge; this.attente = attente; this.suivi = suivi;
    }

    @Override
    public RepeatStatus execute(StepContribution contribution, ChunkContext chunkContext) throws Exception {
        var p = requetes.disponibilite(suivi.dateArrete());
        var cfg = props.extraction().attenteChargement();
        int verification = 0;
        while (true) {
            verification++;
            try {
                Long n = jdbc.queryForObject(p.sql(), Long.class, p.parametres());
                if (n != null && n > 0) { LOG.info("Infocentre chargé pour le {} ({} lignes, vérification {})", suivi.dateArrete(), n, verification); return RepeatStatus.FINISHED; }
                LOG.warn("Infocentre non chargé pour le {} (vérification {})", suivi.dateArrete(), verification);
            } catch (Exception e) {
                LOG.warn("Infocentre indisponible (vérification {}) : {}", verification, e.getMessage());
            }
            LocalTime maintenant = LocalTime.now(horloge.withZone(ZoneId.of(props.fuseauHoraire())));
            if (cfg.heureLimite() == null || !maintenant.isBefore(cfg.heureLimite())) {
                throw new Fimp01Exception(CodeErreur.E001, "Infocentre non chargé pour le " + suivi.dateArrete()
                        + (cfg.heureLimite() == null ? "" : " à l'heure limite " + cfg.heureLimite()) + " : arrêt sans dépôt");
            }
            attente.attendre(cfg.intervalle());
        }
    }
}
