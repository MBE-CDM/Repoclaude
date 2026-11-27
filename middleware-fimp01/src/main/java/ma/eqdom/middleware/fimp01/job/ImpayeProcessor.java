package ma.eqdom.middleware.fimp01.job;

import ma.eqdom.middleware.fimp01.controle.Anomalie;
import ma.eqdom.middleware.fimp01.controle.DetecteurDoublon;
import ma.eqdom.middleware.fimp01.extraction.LigneInfocentre;
import ma.eqdom.middleware.fimp01.mapping.LigneHub;
import ma.eqdom.middleware.fimp01.mapping.MapperImpaye;
import ma.eqdom.middleware.fimp01.supervision.CodeErreur;
import ma.eqdom.middleware.fimp01.supervision.Metriques;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.batch.item.ItemProcessor;

import java.util.ArrayList;
import java.util.List;

/**
 * RT02/RT03/RT05 : une ligne Infocentre → une ligne Hub. Aucune ligne n'est filtrée ni corrigée :
 * les anomalies (E003/E004, doublon d'id_impaye) sont journalisées et la ligne est transmise.
 */
public class ImpayeProcessor implements ItemProcessor<LigneInfocentre, LigneHub> {
    private static final Logger ANOMALIES = LoggerFactory.getLogger("fimp01.anomalies");
    private final MapperImpaye mapper;
    private final SuiviPhoto suivi;
    private final Metriques metriques;
    private final DetecteurDoublon doublons = new DetecteurDoublon();
    private long numero;

    public ImpayeProcessor(MapperImpaye mapper, SuiviPhoto suivi, Metriques metriques) {
        this.mapper = mapper; this.suivi = suivi; this.metriques = metriques;
    }

    @Override
    public LigneHub process(LigneInfocentre source) {
        LigneHub l = mapper.mapper(source, ++numero);
        List<Anomalie> anomalies = l.anomalies();
        if (doublons.estDoublon(l.idImpaye())) {
            anomalies = new ArrayList<>(anomalies);
            anomalies.add(new Anomalie(CodeErreur.E003, "id_impaye", "id_impaye en double dans l'extraction (ligne transmise, le Hub décide)", numero, l.idImpaye(), l.numeroEcheance()));
            l = new LigneHub(l.valeurs(), anomalies, l.numeroLigne());
        }
        for (Anomalie a : anomalies) {
            suivi.anomalie(a.code());
            metriques.anomalie(a.code());
            // Jamais de valeur sensible : uniquement code, champ, identifiants techniques.
            ANOMALIES.warn("{} ligne={} champ={} id_impaye={} numero_echeance={} : {}", a.code().complet(), a.numeroLigne(), a.champ(), a.idImpaye(), a.numeroEcheance(), a.message());
        }
        return l;
    }
}
