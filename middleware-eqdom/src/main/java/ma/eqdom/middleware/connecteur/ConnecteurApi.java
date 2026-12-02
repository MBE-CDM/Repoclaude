package ma.eqdom.middleware.connecteur;

import com.fasterxml.jackson.core.type.TypeReference;
import ma.eqdom.middleware.moteur.MoteurTest;
import ma.eqdom.middleware.moteur.eval.Contexte;
import ma.eqdom.middleware.moteur.eval.Modele;
import ma.eqdom.middleware.moteur.modele.DefinitionFlux;
import ma.eqdom.middleware.moteur.modele.ResultatTest;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.HexFormat;
import java.util.Map;

/**
 * Listener « API » d'un flux entrant synchrone (CI-A : l'émetteur appelle l'API exposée par le middleware, ex. FPAY-06).
 * La requête est contrôlée, mappée, la sortie est exécutée, et la réponse HTTP est renvoyée immédiatement.
 * Idempotence : un paiement déjà traité renvoie 409 avec les références existantes.
 */
public class ConnecteurApi extends ConnecteurFlux {

    public record Reponse(int statut, String corps) {}

    public ConnecteurApi(DefinitionFlux def, ConnecteursProperties props, StockageFlux stockage, DepotFichier depot, Clock horloge) {
        super(def, props, stockage, depot, horloge);
    }

    public String chemin() { return "/api" + (def.entree().repertoire() == null ? "/" + def.code().toLowerCase() + "/messages" : def.entree().repertoire()); }

    @Override public String typeListener() { return "API exposée (synchrone)"; }
    @Override public String listener() { return "POST " + chemin() + (def.sortie().type() == DefinitionFlux.Connecteur.REST_JSON ? " · appels sortants : " + props.modeRest() : ""); }

    @Override public synchronized void demarrer() { etat = Etat.DEMARRE; erreur = null; journaliser("LISTENER", chemin(), "DEMARRE", null, "API ouverte : POST " + chemin()); }
    @Override public synchronized void arreter() { etat = Etat.ARRETE; journaliser("LISTENER", chemin(), "ARRETE", null, "API fermée (503 renvoyé aux appelants)"); }

    public synchronized Reponse recevoirRequete(String corps) {
        if (etat != Etat.DEMARRE) return new Reponse(503, "{\"status\":\"RETRY_LATER\",\"errorMessage\":\"connecteur " + def.code() + " arrêté\"}");
        compter("recus");
        String cle = cle(corps);
        Path deja = cle == null ? null : stockage.dossier().resolve("reponses").resolve(cle + ".json");
        try {
            if (deja != null && Files.exists(deja)) {
                compter("doublons");
                journaliser("REQUETE", null, "DOUBLON", null, "déjà traité : 409 avec les références existantes");
                String prec = Files.readString(deja, StandardCharsets.UTF_8).replace("\"VALIDATED\"", "\"ALREADY_INTEGRATED\"");
                return new Reponse(409, prec);
            }
            ResultatTest r = new MoteurTest(def, Map.of("dateTraitement", LocalDateTime.now(horloge).withNano(0).toString())).executer(corps);
            ResultatTest.Unite u = r.unites.isEmpty() ? null : r.unites.get(0);
            ResultatTest.Sortie rep = r.sorties.stream().filter(s -> "REPONSE".equals(s.type)).findFirst().orElse(null);
            int statut = rep == null ? ("REJETE".equals(r.statut) ? 400 : 200) : rep.statutSimule;
            String reponse = rep == null ? "{\"status\":\"REJECTED\",\"errorMessage\":" + MoteurTest.JSON.writeValueAsString(r.resume) + "}" : rep.contenu;
            if (u != null) {
                switch (u.statut) {
                    case "TRAITE" -> { compter("acceptes"); if (deja != null) { Files.createDirectories(deja.getParent()); Files.writeString(deja, reponse); } }
                    case "A_REJOUER" -> compter("erreursTechniques");
                    case "DOUBLON" -> compter("doublons");
                    default -> compter("rejetes");
                }
            } else compter("rejetes");
            journaliser("REQUETE", u == null ? null : u.identifiant, u == null ? r.statut : u.statut, u == null ? null : u.code, "HTTP " + statut + (u == null || u.message == null ? "" : " – " + u.message));
            return new Reponse(statut, reponse);
        } catch (Exception e) {
            compter("erreursTechniques");
            journaliser("REQUETE", null, "ERREUR", code("technique"), e.getMessage());
            return new Reponse(503, "{\"status\":\"RETRY_LATER\",\"errorCode\":\"" + code("technique") + "\"}");
        }
    }

    /** Clé d'idempotence de la requête (modèle cleDoublon de la fiche), hachée pour le nom de fichier. */
    private String cle(String corps) {
        if (def.entree().cleDoublon() == null) return null;
        try {
            Map<String, Object> m = MoteurTest.JSON.readValue(corps, new TypeReference<Map<String, Object>>() {});
            String c = Modele.evaluer(def.entree().cleDoublon().split("\\s*;\\s*")[0], new Contexte(m, def.transcos(), LocalDateTime.now(horloge)));
            return c.replace("|", "").isBlank() ? null : HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(c.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) { return null; }
    }
}
