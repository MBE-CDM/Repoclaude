package ma.eqdom.middleware.connecteur;

import ma.eqdom.middleware.moteur.modele.DefinitionFlux;

import java.time.Clock;

/** Flux batch à extraction SQL (ex. FIMP-01) : pas de listener, le job est lancé par l'ordonnanceur. */
public class ConnecteurBatch extends ConnecteurFlux {
    public ConnecteurBatch(DefinitionFlux def, ConnecteursProperties props, StockageFlux stockage, DepotFichier depot, Clock horloge) {
        super(def, props, stockage, depot, horloge);
        etat = Etat.NON_PILOTABLE;
    }
    @Override public String typeListener() { return "Job batch planifié"; }
    @Override public String listener() { return "lancé par l'ordonnanceur : java -jar middleware-eqdom.jar [--date-arrete=AAAA-MM-JJ] (job " + def.code() + ")"; }
    @Override public void demarrer() { }
    @Override public void arreter() { }
}
