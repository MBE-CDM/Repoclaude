package ma.eqdom.middleware.fimp01.livraison.fichier;

import ma.eqdom.middleware.fimp01.config.Attente;
import ma.eqdom.middleware.fimp01.config.Fimp01Properties;
import ma.eqdom.middleware.fimp01.fichier.LecteurPhoto;
import ma.eqdom.middleware.fimp01.job.EtatPhoto;
import ma.eqdom.middleware.fimp01.job.Repertoires;
import ma.eqdom.middleware.fimp01.livraison.BilanIntegration;
import ma.eqdom.middleware.fimp01.livraison.ContextePhoto;
import ma.eqdom.middleware.fimp01.livraison.Livraison;
import ma.eqdom.middleware.fimp01.livraison.ResultatLivraison;
import ma.eqdom.middleware.fimp01.livraison.Tentatives;
import ma.eqdom.middleware.fimp01.supervision.CodeErreur;
import ma.eqdom.middleware.fimp01.supervision.Fimp01Exception;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Pattern 3 – Batch CSV, asynchrone : dépôt du fichier impayes_YYYYMMDD.csv par SFTP ou CFT,
 * puis lecture différée des fichiers import_impayes_errors_* / import_impayes_archive_* produits par le Hub
 * (parsés par NOM de colonne, PO-09). Le Middleware ne produit jamais de fichier import_impayes_*.
 */
public class LivraisonBatchCsv implements Livraison {
    private static final Logger LOG = LoggerFactory.getLogger(LivraisonBatchCsv.class);
    private static final int REJETS_DETAILLES_MAX = 10_000;
    private final Fimp01Properties props;
    private final TransportFichier transport;
    private final Attente attente;
    private final Repertoires reps;

    public LivraisonBatchCsv(Fimp01Properties props, TransportFichier transport, Attente attente, Repertoires reps) {
        this.props = props; this.transport = transport; this.attente = attente; this.reps = reps;
    }

    @Override public Fimp01Properties.Pattern pattern() { return Fimp01Properties.Pattern.BATCH_CSV; }

    @Override
    public ResultatLivraison livrer(Path photo, ContextePhoto ctx) {
        long taille = Tentatives.executer("Dépôt " + ctx.nomFichier() + " vers " + transport.description(), props.batchCsv().retry(), attente,
                () -> transport.deposer(photo, ctx.nomFichier()));
        LOG.info("Fichier {} déposé ({} octets, {} lignes) sur {}", ctx.nomFichier(), taille, ctx.lignes(), transport.description());
        return new ResultatLivraison(transport.description(), ctx.lignes(), null);
    }

    @Override
    public Optional<BilanIntegration> retours(EtatPhoto etat) {
        try {
            var depuis = etat.livreLe().minus(Duration.ofMinutes(1));
            var fichiers = new ArrayList<>(transport.listerRetours().stream().filter(f -> !f.modifieLe().isBefore(depuis)).toList());
            fichiers.sort(Comparator.comparing(TransportFichier.FichierDistant::modifieLe));
            if (fichiers.isEmpty()) return Optional.empty();
            long integrees = 0, rejetees = 0;
            List<BilanIntegration.Rejet> rejets = new ArrayList<>();
            for (var f : fichiers) {
                Path local = reps.retours().resolve(f.nom());
                transport.recuperer(f.nom(), local);
                boolean erreurs = f.nom().toLowerCase().contains("_errors_");
                try (LecteurPhoto l = new LecteurPhoto(local, props.fichier())) {
                    long n = 0;
                    while (l.hasNext()) {
                        Map<String, String> r = l.next();
                        n++;
                        if (erreurs && rejets.size() < REJETS_DETAILLES_MAX) rejets.add(new BilanIntegration.Rejet(r.get("ligne_numero"), r.get("code_erreur"), r.get("message_erreur"), r.get("id_impaye_cbs"), r.get("numero_echeance")));
                    }
                    if (erreurs) rejetees += n; else integrees += n;
                    LOG.info("Fichier retour Hub {} : {} lignes ({})", f.nom(), n, erreurs ? "erreurs" : "archive");
                }
            }
            return Optional.of(new BilanIntegration(integrees, rejetees, rejets, fichiers.stream().map(TransportFichier.FichierDistant::nom).toList()));
        } catch (IOException e) {
            throw new Fimp01Exception(CodeErreur.E006, "Récupération des fichiers retour impossible sur " + transport.description() + " : " + e.getMessage(), e);
        }
    }
}
