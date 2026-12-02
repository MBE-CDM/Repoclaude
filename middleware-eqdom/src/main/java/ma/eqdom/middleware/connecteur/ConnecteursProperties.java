package ma.eqdom.middleware.connecteur;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.time.Duration;
import java.util.List;
import java.util.Map;

/**
 * Configuration des connecteurs (préfixe middleware.connecteurs). Les noms de files, répertoires et chemins viennent
 * de la définition de chaque flux (fiche) ; ici uniquement ce qui dépend de l'environnement.
 */
@ConfigurationProperties(prefix = "middleware.connecteurs")
public record ConnecteursProperties(
        /** Active la gestion des connecteurs (listeners). */
        Boolean actif,
        /** Répertoire des données des connecteurs : lots en cours, clés de doublon, archives, historiques. */
        String repertoire,
        /** Racine locale des répertoires d'entrée surveillés (serveur SFTP du middleware : /in/fpay-02 …). */
        String racineEntree,
        Depot depot,
        /** Délais de retry des erreurs techniques (1 s, 3 s, 9 s par défaut). */
        List<Duration> retry,
        /** Fréquence de scrutation des répertoires d'entrée. */
        Duration scrutation,
        /** Mode des appels REST sortants : SIMULATION (réponses de la définition) tant que les API cibles ne sont pas livrées. */
        String modeRest,
        Map<String, Flux> flux) {

    public ConnecteursProperties {
        actif = actif == null ? Boolean.TRUE : actif;
        repertoire = repertoire == null ? "donnees-connecteurs" : repertoire;
        racineEntree = racineEntree == null ? repertoire + "/sftp-middleware" : racineEntree;
        depot = depot == null ? new Depot(null, null, null, null, null, null, null) : depot;
        retry = retry == null ? List.of(Duration.ofSeconds(1), Duration.ofSeconds(3), Duration.ofSeconds(9)) : retry;
        scrutation = scrutation == null ? Duration.ofSeconds(5) : scrutation;
        modeRest = modeRest == null ? "SIMULATION" : modeRest;
        flux = flux == null ? Map.of() : flux;
    }

    /** Dépôt des fichiers chez le destinataire : LOCAL (répertoire monté / recette) ou SFTP. */
    public record Depot(String mode, String racineLocale, String host, Integer port, String user, String password, String cleePrivee) {
        public Depot {
            mode = mode == null ? "LOCAL" : mode;
            racineLocale = racineLocale == null ? "donnees-connecteurs/sftp-hub" : racineLocale;
            port = port == null ? 22 : port;
        }
    }

    /** Réglages d'un flux : démarrage automatique, heure(s) de cut-off du lot (cron Spring, 6 champs). */
    public record Flux(Boolean demarrageAuto, String cutoff) {}

    public Flux flux(String code) { return flux.getOrDefault(code, new Flux(false, null)); }
}
