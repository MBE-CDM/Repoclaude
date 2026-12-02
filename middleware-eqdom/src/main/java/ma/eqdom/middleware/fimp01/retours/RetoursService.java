package ma.eqdom.middleware.fimp01.retours;

import ma.eqdom.middleware.fimp01.config.Fimp01Properties;
import ma.eqdom.middleware.fimp01.job.EtatPhoto;
import ma.eqdom.middleware.fimp01.job.Repertoires;
import ma.eqdom.middleware.fimp01.livraison.BilanIntegration;
import ma.eqdom.middleware.fimp01.livraison.Livraison;
import ma.eqdom.middleware.fimp01.supervision.AlerteService;
import ma.eqdom.middleware.fimp01.supervision.CodeErreur;
import ma.eqdom.middleware.fimp01.supervision.Metriques;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.util.Optional;

/**
 * Retours du Hub (E007) et réconciliation après intégration : lignes livrées = lignes intégrées + lignes rejetées.
 * Les rejets sont journalisés (identifiants techniques et motif uniquement) ; alerte si écart ou taux de rejet
 * au-dessus du seuil configuré.
 */
@Service
public class RetoursService {
    private static final Logger LOG = LoggerFactory.getLogger(RetoursService.class);
    private static final Logger REJETS = LoggerFactory.getLogger("fimp01.rejets.hub");

    public enum Statut { EN_ATTENTE, INTEGRE, INTEGRE_AVEC_REJETS }
    public record Resultat(Statut statut, BilanIntegration bilan, boolean reconcilie) {}

    private final Fimp01Properties props;
    private final Repertoires reps;
    private final Livraison livraison;
    private final AlerteService alertes;
    private final Metriques metriques;

    public RetoursService(Fimp01Properties props, Repertoires reps, Livraison livraison, AlerteService alertes, Metriques metriques) {
        this.props = props; this.reps = reps; this.livraison = livraison; this.alertes = alertes; this.metriques = metriques;
    }

    public Resultat collecter(LocalDate dateArrete) {
        EtatPhoto etat = reps.lire(dateArrete).orElseThrow(() -> new IllegalStateException("Aucune photo générée pour le " + dateArrete));
        if (etat.livreLe() == null) throw new IllegalStateException("La photo du " + dateArrete + " n'a pas été livrée");
        MDC.put("dateArrete", dateArrete.toString());
        MDC.put("fichier", etat.fichier());
        Optional<BilanIntegration> b = livraison.retours(etat);
        if (b.isEmpty()) { LOG.info("Retours du Hub non encore disponibles pour le {}", dateArrete); return new Resultat(Statut.EN_ATTENTE, null, false); }
        return traiter(etat, b.get());
    }

    public Resultat traiter(EtatPhoto etat, BilanIntegration b) {
        reps.enregistrer(etat.avecBilan(b));
        long livrees = etat.lignesLivrees() == null ? etat.lignesExtraites() : etat.lignesLivrees();
        boolean reconcilie = livrees == b.lignesIntegrees() + b.lignesRejetees();
        metriques.lignesHub(b.lignesIntegrees(), b.lignesRejetees());
        LOG.info("Bilan Hub : livrées={} intégrées={} rejetées={} réconciliation={} sources={}", livrees, b.lignesIntegrees(), b.lignesRejetees(), reconcilie ? "OK" : "ÉCART", b.sources());
        for (var r : b.rejets()) REJETS.warn("{} ligne={} code_erreur={} id_impaye={} numero_echeance={} : {}", CodeErreur.E007.complet(), r.ligneNumero(), r.codeErreur(), r.idImpayeCbs(), r.numeroEcheance(), r.messageErreur());
        if (!reconcilie) alertes.alerter(CodeErreur.E007, "Réconciliation après intégration en écart : livrées " + livrees + " ≠ intégrées " + b.lignesIntegrees() + " + rejetées " + b.lignesRejetees());
        double taux = livrees == 0 ? 0 : (double) b.lignesRejetees() / livrees;
        if (b.lignesRejetees() > 0 && taux > props.supervision().seuilRejet())
            alertes.alerter(CodeErreur.E007, String.format("Hausse anormale des rejets du Hub : %d lignes (%.2f %% > seuil %.2f %%)", b.lignesRejetees(), taux * 100, props.supervision().seuilRejet() * 100));
        return new Resultat(b.lignesRejetees() > 0 ? Statut.INTEGRE_AVEC_REJETS : Statut.INTEGRE, b, reconcilie);
    }
}
