package ma.eqdom.middleware.connecteur;

import ma.eqdom.middleware.moteur.MoteurTest;
import ma.eqdom.middleware.moteur.modele.DefinitionFlux;
import ma.eqdom.middleware.moteur.modele.ResultatTest;
import org.springframework.scheduling.TaskScheduler;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.HexFormat;
import java.util.Map;
import java.util.concurrent.ScheduledFuture;
import java.util.stream.Stream;

/**
 * Listener « répertoire » d'un flux entrant par lot (CI-A : le Hub dépose un lot CSV + sémaphore .ok sur le SFTP du middleware).
 * Un lot n'est pris en charge qu'après son .ok ; un lot déjà traité (même nom ou même SHA-256) est ignoré ;
 * chaque ligne est traitée (contrôles, mapping, appel de sortie) puis un compte rendu est déposé pour l'émetteur.
 */
public class ConnecteurRepertoire extends ConnecteurFlux {
    private final TaskScheduler planificateur;
    private final DepotFichier depotRetour;
    private ScheduledFuture<?> scrutation;

    public ConnecteurRepertoire(DefinitionFlux def, ConnecteursProperties props, StockageFlux stockage, DepotFichier depot, Clock horloge, TaskScheduler planificateur) {
        super(def, props, stockage, depot, horloge);
        this.planificateur = planificateur;
        this.depotRetour = new DepotFichier(new ConnecteursProperties.Depot("LOCAL", props.racineEntree(), null, null, null, null, null));
    }

    Path repertoire() { return Path.of(props.racineEntree()).resolve((def.entree().repertoire() == null ? "in/" + def.code().toLowerCase() : def.entree().repertoire()).replaceFirst("^/", "")); }

    @Override public String typeListener() { return "Répertoire surveillé (lot + .ok)"; }
    @Override public String listener() { return repertoire().toAbsolutePath() + " (scrutation " + props.scrutation().toSeconds() + " s)" + (def.sortie().type() == DefinitionFlux.Connecteur.REST_JSON ? " · appels sortants : " + props.modeRest() : ""); }

    @Override public synchronized void demarrer() {
        if (etat == Etat.DEMARRE) return;
        try {
            Files.createDirectories(repertoire());
            scrutation = planificateur.scheduleWithFixedDelay(this::scruter, props.scrutation());
            etat = Etat.DEMARRE; erreur = null;
            journaliser("LISTENER", repertoire().toString(), "DEMARRE", null, "surveillance des lots déposés (.ok)");
        } catch (Exception e) { etat = Etat.ERREUR; erreur = e.getMessage(); }
    }

    @Override public synchronized void arreter() {
        if (scrutation != null) scrutation.cancel(false);
        scrutation = null;
        etat = Etat.ARRETE;
        journaliser("LISTENER", null, "ARRETE", null, "surveillance arrêtée");
    }

    /** Une passe de scrutation : chaque .ok dont le lot est présent est traité une fois. */
    public synchronized void scruter() {
        try (Stream<Path> s = Files.list(repertoire())) {
            for (Path ok : s.filter(p -> p.toString().endsWith(".ok")).sorted().toList()) {
                String base = ok.getFileName().toString().replaceFirst("\\.ok$", "");
                Path lot;
                try (Stream<Path> f = Files.list(repertoire())) {
                    lot = f.filter(p -> { String n = p.getFileName().toString(); return n.startsWith(base + ".") && !n.endsWith(".ok") && !n.endsWith(".tmp"); }).findFirst().orElse(null);
                }
                if (lot == null) continue;
                traiterLot(lot);
                Files.deleteIfExists(ok);
                Files.deleteIfExists(lot);
            }
        } catch (Exception e) {
            compter("erreursTechniques");
            journaliser("LOT", null, "ERREUR", null, e.getMessage());
        }
    }

    private void traiterLot(Path fichier) throws Exception {
        String nom = fichier.getFileName().toString();
        String contenu = Files.readString(fichier, StandardCharsets.UTF_8);
        String sha = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(contenu.getBytes(StandardCharsets.UTF_8)));
        stockage.conserver(nom, contenu);
        stockage.deposeAvecSucces(nom);
        if (stockage.dejaTraite(nom, sha)) {
            journaliser("LOT", nom, "IGNORE", codeDejaTraite(), "lot déjà traité (même nom ou même empreinte) : ignoré");
            return;
        }
        ResultatTest r = new MoteurTest(def, Map.of("dateTraitement", LocalDateTime.now(horloge).withNano(0).toString(), "nomLot", nom)).executer(contenu);
        if ("REJETE".equals(r.statut) && r.unites.isEmpty()) {
            compter("rejetes");
            journaliser("LOT", nom, "REJETE", null, r.resume + " → lot rejeté, aucun appel");
            String cr = "nom_lot;statut;message\r\n" + nom + ";LOT_REJETE;" + r.resume.replace(";", ",") + "\r\n";
            deposerRetour("CR_" + nom, cr);
            return;
        }
        for (ResultatTest.Unite u : r.unites) {
            compter("recus");
            switch (u.statut) {
                case "TRAITE", "ACCEPTE" -> compter("acceptes");
                case "DOUBLON" -> compter("doublons");
                case "A_REJOUER" -> compter("erreursTechniques");
                default -> compter("rejetes");
            }
            journaliser("LIGNE", nom + "#" + u.numero, u.statut, u.code, u.message);
        }
        r.sorties.stream().filter(s -> "compteRendu".equals(s.nom)).findFirst().ifPresent(s -> deposerRetour(s.destination, s.contenu));
        journaliser("LOT", nom, r.statut, null, r.resume + (def.sortie().type() == DefinitionFlux.Connecteur.REST_JSON ? " (appels " + props.modeRest() + ")" : ""));
    }

    private void deposerRetour(String nom, String contenu) {
        String rep = def.sortie().repertoire() == null ? "/out/" + def.code().toLowerCase() : def.sortie().repertoire();
        try {
            depotRetour.deposer(rep, nom, contenu, nom.replaceFirst("\\.[^.]+$", "") + ".ok");
            stockage.conserver(nom, contenu);
            stockage.deposeAvecSucces(nom);
            stockage.historiser(new StockageFlux.Lot(nom, (int) contenu.lines().count() - 1, "", java.time.Instant.now(horloge), "DEPOSE", java.time.Instant.now(horloge), depotRetour.description(rep), null));
            compter("lotsDeposes");
            journaliser("COMPTE_RENDU", nom, "DEPOSE", null, "déposé sur " + depotRetour.description(rep));
        } catch (Exception e) {
            compter("echecsDepot");
            journaliser("COMPTE_RENDU", nom, "ECHEC", null, e.getMessage());
        }
    }

    private String codeDejaTraite() {
        return def.erreurs() == null ? null : def.erreurs().stream().filter(e -> e.cause() != null && e.cause().toLowerCase().contains("déjà traité")).map(DefinitionFlux.ErreurCatalogue::code).findFirst().orElse(null);
    }

    /** Dépose un lot dans le répertoire surveillé, comme le ferait l'émetteur (test depuis la console) : fichier puis .ok. */
    public String deposerTest(String nom, String contenu) throws java.io.IOException {
        Files.createDirectories(repertoire());
        Path tmp = repertoire().resolve(nom + ".tmp");
        Files.writeString(tmp, contenu, StandardCharsets.UTF_8);
        StockageFlux.deplacerAtomique(tmp, repertoire().resolve(nom));
        Files.write(repertoire().resolve(nom.replaceFirst("\\.[^.]+$", "") + ".ok"), new byte[0]);
        journaliser("LOT", nom, "RECU", null, "lot de test déposé dans " + repertoire());
        return repertoire().resolve(nom).toString();
    }
}
