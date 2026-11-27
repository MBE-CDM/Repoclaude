package ma.eqdom.middleware.fimp01.job;

import ma.eqdom.middleware.fimp01.livraison.ContextePhoto;
import ma.eqdom.middleware.fimp01.livraison.Livraison;
import ma.eqdom.middleware.fimp01.livraison.ResultatLivraison;
import ma.eqdom.middleware.fimp01.retours.RetoursService;
import ma.eqdom.middleware.fimp01.supervision.Metriques;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;

/** Livraison d'une photo prête (premier dépôt ou redépôt à l'identique) via le pattern configuré. */
@Service
public class LivraisonService {
    private final Livraison livraison;
    private final Repertoires reps;
    private final RetoursService retours;
    private final Metriques metriques;
    private final Clock horloge;

    public LivraisonService(Livraison livraison, Repertoires reps, RetoursService retours, Metriques metriques, Clock horloge) {
        this.livraison = livraison; this.reps = reps; this.retours = retours; this.metriques = metriques; this.horloge = horloge;
    }

    public EtatPhoto livrer(EtatPhoto etat, Path photo) {
        BigDecimal somme = new BigDecimal(etat.sommeRestantDu());
        ContextePhoto ctx = new ContextePhoto(etat.dateArrete(), etat.traceId(), etat.fichier(), etat.lignesExtraites(), somme);
        ResultatLivraison r = livraison.livrer(photo, ctx);
        Instant quand = Instant.now(horloge);
        EtatPhoto livre = etat.avecLivraison(livraison.pattern().name(), quand, r.cible(), r.lignesLivrees(), null);
        reps.enregistrer(livre);
        metriques.lignesDeposees(r.lignesLivrees(), livraison.pattern().name());
        metriques.depot(quand, somme.movePointRight(2).longValue());
        if (r.bilanSynchrone() != null) retours.traiter(livre, r.bilanSynchrone()); // pattern synchrone (REST)
        return reps.lire(etat.dateArrete()).orElse(livre);
    }
}
