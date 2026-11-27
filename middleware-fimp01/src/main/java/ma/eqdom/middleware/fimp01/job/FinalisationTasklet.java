package ma.eqdom.middleware.fimp01.job;

import ma.eqdom.middleware.fimp01.config.Fimp01Properties;
import ma.eqdom.middleware.fimp01.fichier.NommageFichier;
import ma.eqdom.middleware.fimp01.fichier.VerificateurFichier;
import ma.eqdom.middleware.fimp01.supervision.CodeErreur;
import ma.eqdom.middleware.fimp01.supervision.Fimp01Exception;
import ma.eqdom.middleware.fimp01.supervision.Metriques;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.batch.core.StepContribution;
import org.springframework.batch.core.scope.context.ChunkContext;
import org.springframework.batch.core.step.tasklet.Tasklet;
import org.springframework.batch.repeat.RepeatStatus;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.Clock;
import java.time.Instant;

/**
 * Étape 3 : contrôles avant dépôt puis livraison.
 * <ol>
 *   <li>0 ligne extraite → aucun fichier, E002 (RT06) : on ne livre jamais une photo vide (DISPARU_PHOTO massif) ;</li>
 *   <li>structure du fichier (nom, entête exact, largeur des lignes) → sinon E005 ;</li>
 *   <li>réconciliation : nombre de lignes et somme des restants dus du fichier = extraction → sinon E005 ;</li>
 *   <li>renommage local atomique .tmp → .csv, archivage ;</li>
 *   <li>livraison via le pattern configuré (E006 en cas de NACK après retry ; photo conservée pour redépôt).</li>
 * </ol>
 */
@Component
public class FinalisationTasklet implements Tasklet {
    private static final Logger LOG = LoggerFactory.getLogger(FinalisationTasklet.class);
    private final Fimp01Properties props;
    private final Repertoires reps;
    private final SuiviPhoto suivi;
    private final LivraisonService livraison;
    private final Metriques metriques;
    private final Clock horloge;

    public FinalisationTasklet(Fimp01Properties props, Repertoires reps, SuiviPhoto suivi, LivraisonService livraison, Metriques metriques, Clock horloge) {
        this.props = props; this.reps = reps; this.suivi = suivi; this.livraison = livraison; this.metriques = metriques; this.horloge = horloge;
    }

    @Override
    public RepeatStatus execute(StepContribution contribution, ChunkContext chunkContext) throws IOException {
        var date = suivi.dateArrete();
        String nom = NommageFichier.nom(date);
        Path tmp = reps.enCours().resolve(NommageFichier.temporaire(date));
        metriques.lignesExtraites(suivi.lignesExtraites());

        if (suivi.lignesExtraites() == 0) {
            Files.deleteIfExists(tmp);
            throw new Fimp01Exception(CodeErreur.E002, "Extraction sans ligne pour le " + date + " : aucun fichier livré (évite un DISPARU_PHOTO massif)");
        }
        var v = VerificateurFichier.verifier(tmp, nom, props.fichier());
        if (!v.conforme()) throw new Fimp01Exception(CodeErreur.E005, "Fichier non conforme au CI Hub : " + String.join(" ; ", v.erreurs()));
        if (v.lignes() != suivi.lignesExtraites() || v.sommeRestantDu().compareTo(suivi.sommeSource()) != 0) {
            throw new Fimp01Exception(CodeErreur.E005, "Réconciliation avant dépôt en écart : fichier " + v.lignes() + " lignes / " + v.sommeRestantDu()
                    + " ; extraction " + suivi.lignesExtraites() + " lignes / " + suivi.sommeSource());
        }
        Path photo = reps.photo(date);
        Files.move(tmp, photo, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
        Files.copy(photo, reps.archive().resolve(nom), StandardCopyOption.REPLACE_EXISTING);
        LOG.info("Photo {} générée et réconciliée : {} lignes, somme des restants dus {}, anomalies {}", nom, v.lignes(), v.sommeRestantDu(), suivi.anomaliesParCode());

        EtatPhoto etat = new EtatPhoto(date, nom, suivi.traceId(), props.pattern().name(), v.lignes(), v.sommeRestantDu().toPlainString(),
                suivi.anomaliesParCode(), Instant.now(horloge), null, null, null, null);
        reps.enregistrer(etat);
        livraison.livrer(etat, photo);
        return RepeatStatus.FINISHED;
    }
}
