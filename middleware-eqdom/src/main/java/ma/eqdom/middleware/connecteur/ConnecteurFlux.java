package ma.eqdom.middleware.connecteur;

import ma.eqdom.middleware.moteur.MoteurTest;
import ma.eqdom.middleware.moteur.modele.DefinitionFlux;
import ma.eqdom.middleware.moteur.modele.ResultatTest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Connecteur d'un flux : listener du connecteur d'entrée (CI-A) + traitement (moteur commun) + connecteur de sortie (CI-B).
 * Un connecteur par flux, piloté depuis la console (démarrer, arrêter, clôturer le lot, redéposer).
 */
public abstract class ConnecteurFlux {
    public enum Etat { ARRETE, DEMARRE, ERREUR, NON_PILOTABLE }

    /** Événement du journal du connecteur (identifiants techniques et codes uniquement : aucune donnée sensible). */
    public record Evenement(Instant horodatage, String type, String identifiant, String statut, String code, String message) {}

    protected static final Logger LOG = LoggerFactory.getLogger(ConnecteurFlux.class);
    protected final DefinitionFlux def;
    protected final ConnecteursProperties props;
    protected final StockageFlux stockage;
    protected final DepotFichier depot;
    protected final Clock horloge;
    protected volatile Etat etat = Etat.ARRETE;
    protected volatile String erreur;
    private final Map<String, AtomicLong> compteurs = new LinkedHashMap<>();
    private final Deque<Evenement> journal = new ArrayDeque<>();

    protected ConnecteurFlux(DefinitionFlux def, ConnecteursProperties props, StockageFlux stockage, DepotFichier depot, Clock horloge) {
        this.def = def; this.props = props; this.stockage = stockage; this.depot = depot; this.horloge = horloge;
        for (String c : List.of("recus", "acceptes", "rejetes", "doublons", "erreursTechniques", "lotsDeposes", "echecsDepot")) compteurs.put(c, new AtomicLong());
    }

    public String code() { return def.code(); }
    public DefinitionFlux definition() { return def; }
    public Etat etat() { return etat; }

    /** Libellé du listener (file RabbitMQ, répertoire surveillé, chemin d'API…). */
    public abstract String listener();
    public abstract String typeListener();

    public abstract void demarrer();
    public abstract void arreter();

    protected void compter(String c) { compteurs.get(c).incrementAndGet(); }

    protected synchronized void journaliser(String type, String identifiant, String statut, String code, String message) {
        journal.addFirst(new Evenement(Instant.now(horloge), type, identifiant, statut, code, message));
        while (journal.size() > 100) journal.removeLast();
        LOG.info("[{}] {} {} {} {} {}", def.code(), type, statut, identifiant == null ? "" : identifiant, code == null ? "" : code, message == null ? "" : message);
    }

    /* ---------------- Lot (sortie BATCH_CSV) ---------------- */

    /** Traite un message et, s'il est conforme, l'ajoute au lot en cours (persisté avant l'ACK). */
    protected synchronized ResultatTest.Unite recevoir(String message, String origine) {
        compter("recus");
        int numero = stockage.lotEnCours().size() + 1;
        List<String> clesVues = new ArrayList<>();
        MoteurTest moteur = new MoteurTest(def, Map.of("dateTraitement", LocalDateTime.now(horloge).toString()));
        MoteurTest.Traitement t = moteur.traiterMessage(message, numero, k -> { if (stockage.contient(k)) return false; clesVues.add(k); return true; });
        ResultatTest.Unite u = t.unite();
        switch (u.statut) {
            case "ACCEPTE", "TRANSMIS_AVEC_ANOMALIES" -> {
                stockage.ajouter(new StockageFlux.LigneLot(numero, Instant.now(horloge), u.identifiant, t.ligne()));
                stockage.enregistrer(clesVues);
                compter("acceptes");
                journaliser(origine, u.identifiant, u.statut, null, "ajouté au lot en cours (ligne " + numero + ")");
            }
            case "DOUBLON" -> { compter("doublons"); journaliser(origine, u.identifiant, "DOUBLON", u.code, "ACK – ligne non ajoutée"); }
            default -> { compter("rejetes"); journaliser(origine, u.identifiant, u.statut, u.code, u.message); }
        }
        return u;
    }

    /** Clôture le lot en cours : génération (entête, lignes, trailer), contrôle de cohérence, dépôt atomique avec retry. */
    public synchronized StockageFlux.Lot cloturerLot(String declencheur) {
        List<StockageFlux.LigneLot> lignes = stockage.lotEnCours();
        if (lignes.isEmpty()) {
            journaliser("CLOTURE", null, "AUCUN", null, "lot vide : aucun fichier produit (" + declencheur + ")");
            return null;
        }
        LocalDateTime maintenant = LocalDateTime.now(horloge).withNano(0);
        String sequence = stockage.sequenceSuivante(maintenant.toLocalDate());
        MoteurTest.FichierLot f = MoteurTest.genererLot(def, lignes.stream().map(StockageFlux.LigneLot::ligne).toList(), maintenant, sequence);
        // RT05 : le trailer doit correspondre au contenu du lot, sinon le fichier n'est pas déposé
        String trailer = f.contenu().lines().filter(l -> l.startsWith("TRAILER")).findFirst().orElse(null);
        if (trailer != null && !trailer.startsWith("TRAILER;" + lignes.size() + ";")) {
            StockageFlux.Lot ko = new StockageFlux.Lot(f.nom(), f.lignes(), f.sommeMontant(), Instant.now(horloge), "TRAILER_INCOHERENT", null, null, code("trailer") + " – trailer incohérent avec le lot");
            stockage.historiser(ko);
            journaliser("CLOTURE", f.nom(), "ECHEC", code("trailer"), "trailer incohérent : fichier non déposé");
            return ko;
        }
        stockage.conserver(f.nom(), f.contenu());
        stockage.viderLotEnCours();
        oublierClesDuLot();
        journaliser("CLOTURE", f.nom(), "OK", null, f.lignes() + " ligne(s), somme " + f.sommeMontant() + " (" + declencheur + ")");
        return deposer(f.nom(), f.contenu(), f.lignes(), f.sommeMontant());
    }

    /** Redépôt à l'identique d'un lot conservé (après un échec de dépôt). */
    public synchronized StockageFlux.Lot redeposer(String nom) {
        String contenu = stockage.fichier(nom);
        if (contenu == null) throw new IllegalArgumentException("Lot inconnu : " + nom);
        StockageFlux.Lot ancien = stockage.lots().stream().filter(l -> l.nom().equals(nom)).findFirst().orElse(null);
        return deposer(nom, contenu, ancien == null ? 0 : ancien.lignes(), ancien == null ? "" : ancien.somme());
    }

    private StockageFlux.Lot deposer(String nom, String contenu, int nb, String somme) {
        String repertoire = def.sortie().repertoire() == null ? "/" : def.sortie().repertoire();
        String sem = def.sortie().fichier() == null || def.sortie().fichier().semaphore() == null ? null : nom.replaceFirst("\\.[^.]+$", "") + def.sortie().fichier().semaphore();
        Exception derniere = null;
        for (int tentative = 1; tentative <= props.retry().size() + 1; tentative++) {
            try {
                depot.deposer(repertoire, nom, contenu, sem);
                StockageFlux.Lot ok = new StockageFlux.Lot(nom, nb, somme, Instant.now(horloge), "DEPOSE", Instant.now(horloge), depot.description(repertoire), null);
                stockage.historiser(ok);
                stockage.deposeAvecSucces(nom);
                compter("lotsDeposes");
                journaliser("DEPOT", nom, "DEPOSE", null, "déposé sur " + depot.description(repertoire) + (sem == null ? "" : " + " + sem));
                return ok;
            } catch (Exception e) {
                derniere = e;
                if (tentative <= props.retry().size()) attendre(props.retry().get(tentative - 1));
            }
        }
        compter("echecsDepot");
        StockageFlux.Lot ko = new StockageFlux.Lot(nom, nb, somme, Instant.now(horloge), "ECHEC_DEPOT", null, depot.description(repertoire),
                code("deploiement") + " – " + (derniere == null ? "" : derniere.getMessage()));
        stockage.historiser(ko);
        journaliser("DEPOT", nom, "ECHEC", code("deploiement"), "dépôt en échec après " + (props.retry().size() + 1) + " tentatives : fichier conservé pour redépôt");
        return ko;
    }

    /** Clés « dans le lot » (toutes sauf la première, technique et globale – ex. eventId) : oubliées à la clôture. */
    private void oublierClesDuLot() {
        if (def.entree().cleDoublon() == null) return;
        String[] modeles = def.entree().cleDoublon().split("\\s*;\\s*");
        for (int i = 1; i < modeles.length; i++) stockage.oublierCles(modeles[i] + "=");
    }

    protected String code(String categorie) {
        var c = def.codesErreur();
        if (c == null) return null;
        String v = switch (categorie) {
            case "trailer" -> c.trailer();
            case "deploiement" -> c.deploiement();
            case "technique" -> c.technique();
            default -> null;
        };
        return v == null ? null : v.contains("-") ? v : def.code() + "-" + v;
    }

    protected static void attendre(Duration d) {
        try { Thread.sleep(d.toMillis()); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }

    /** Vue d'ensemble pour la console. */
    public synchronized Map<String, Object> vue() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("code", def.code());
        m.put("libelle", def.libelle());
        m.put("statutDefinition", def.statut());
        m.put("pattern", def.pattern());
        m.put("typeListener", typeListener());
        m.put("listener", listener());
        m.put("etat", etat);
        m.put("erreur", erreur);
        Map<String, Long> c = new LinkedHashMap<>();
        compteurs.forEach((k, v) -> c.put(k, v.get()));
        m.put("compteurs", c);
        if (def.sortie().type() == DefinitionFlux.Connecteur.BATCH_CSV && def.entree().type() != DefinitionFlux.Connecteur.SQL) {
            List<StockageFlux.LigneLot> l = stockage.lotEnCours();
            Map<String, Object> lot = new LinkedHashMap<>();
            lot.put("lignes", l.size());
            lot.put("depuis", l.isEmpty() ? null : l.get(0).recuLe());
            lot.put("somme", l.stream().map(x -> x.ligne().getOrDefault("montant", "0")).filter(v -> v.matches("-?\\d+(\\.\\d+)?"))
                    .map(java.math.BigDecimal::new).reduce(java.math.BigDecimal.ZERO, java.math.BigDecimal::add).toPlainString());
            lot.put("cutoff", props.flux(def.code()).cutoff());
            lot.put("depot", depot.description(def.sortie().repertoire() == null ? "/" : def.sortie().repertoire()));
            m.put("lotEnCours", lot);
        }
        m.put("lots", stockage.lots().stream().limit(20).toList());
        m.put("journal", new ArrayList<>(journal).subList(0, Math.min(30, journal.size())));
        return m;
    }
}
