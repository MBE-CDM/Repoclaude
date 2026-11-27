package ma.eqdom.middleware.fimp01.config;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

import java.math.BigDecimal;
import java.nio.file.Path;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Configuration externe du flux FIMP-01 (préfixe {@code fimp01}). Rien n'est codé en dur :
 * les points ouverts de la fiche restent des paramètres (TODO PO-xx).
 */
@Validated
@ConfigurationProperties(prefix = "fimp01")
public record Fimp01Properties(
        @NotNull Pattern pattern,
        String fuseauHoraire,
        @Valid @NotNull Extraction extraction,
        @Valid @NotNull Infocentre infocentre,
        Fichier fichier,
        Conversion conversion,
        Transco transco,
        BatchCsv batchCsv,
        Rabbitmq rabbitmq,
        Rest rest,
        @NotNull Path repertoireTravail,
        Archive archive,
        Supervision supervision) {

    /** Les trois patterns d'échange vers le Hub. */
    public enum Pattern {
        /** Pattern 1 – RabbitMQ, messages JSON, asynchrone. */
        RABBITMQ_JSON,
        /** Pattern 2 – API REST JSON, synchrone. */
        REST_JSON,
        /** Pattern 3 – fichier CSV déposé par SFTP ou CFT, asynchrone. */
        BATCH_CSV
    }

    public Fimp01Properties {
        fuseauHoraire = fuseauHoraire == null ? "Africa/Casablanca" : fuseauHoraire;
        fichier = fichier == null ? new Fichier(null, null, null, null) : fichier;
        conversion = conversion == null ? new Conversion(null, null) : conversion;
        transco = transco == null ? new Transco(null, null, null) : transco;
        archive = archive == null ? new Archive(null) : archive;
        supervision = supervision == null ? new Supervision(null, null) : supervision;
    }

    public record Extraction(
            /** null = J-1 ; valeur forcée pour un rejeu (RT08). */
            LocalDate dateArrete,
            /** LISTE : un seul code aujourd'hui, plusieurs possibles (RT01, AT-07). */
            @NotEmpty List<String> codesSociete,
            String requete,
            String requeteDisponibilite,
            Integer tailleChunk,
            Integer fetchSize,
            Attente attenteChargement,
            Retry retry) {
        public Extraction {
            requete = requete == null ? "classpath:sql/extraction.sql" : requete;
            requeteDisponibilite = requeteDisponibilite == null ? "classpath:sql/disponibilite.sql" : requeteDisponibilite;
            tailleChunk = tailleChunk == null ? 1000 : tailleChunk;
            fetchSize = fetchSize == null ? 1000 : fetchSize;
            attenteChargement = attenteChargement == null ? new Attente(null, null) : attenteChargement;
            retry = retry == null ? new Retry(null, null) : retry;
        }
    }

    /** Attente du chargement Infocentre : contrôle périodique jusqu'à l'heure limite (TODO PO-06 : heure limite). */
    public record Attente(LocalTime heureLimite, Duration intervalle) {
        public Attente { intervalle = intervalle == null ? Duration.ofMinutes(10) : intervalle; }
    }

    public record Retry(Integer tentatives, List<Duration> delais) {
        public Retry {
            tentatives = tentatives == null ? 3 : tentatives;
            delais = delais == null ? List.of(Duration.ofMinutes(1), Duration.ofMinutes(3), Duration.ofMinutes(9)) : delais;
        }
        public Duration delai(int tentative) {
            return delais.isEmpty() ? Duration.ZERO : delais.get(Math.min(tentative - 1, delais.size() - 1));
        }
    }

    /** Infocentre (CI-IMP-A) : compte de service en lecture seule. Noms physiques : TODO PO-06. */
    public record Infocentre(
            @NotNull String url, String username, String password, String driverClassName,
            String tableImpayes, String tableContrat, String tableTiers) {
        public Infocentre {
            tableImpayes = tableImpayes == null ? "STAPCNT" : tableImpayes;
            tableContrat = tableContrat == null ? "REF_CONTRAT" : tableContrat;
            tableTiers = tableTiers == null ? "REF_TIERS" : tableTiers;
        }
    }

    /** Format du CSV (CI-IMP-B). Encodage : TODO PO-07. */
    public record Fichier(String separateur, String encodage, FinDeLigne finDeLigne, ColonneSupplementaire colonneSupplementaire) {
        public Fichier {
            separateur = separateur == null ? ";" : separateur;
            encodage = encodage == null ? "UTF-8" : encodage;
            finDeLigne = finDeLigne == null ? FinDeLigne.CRLF : finDeLigne;
        }
        public char separateurChar() { return separateur.charAt(0); }
    }

    public enum FinDeLigne {
        CRLF("\r\n"), LF("\n");
        public final String valeur;
        FinDeLigne(String v) { this.valeur = v; }
    }

    /**
     * Colonne 28 du CI Hub (PO-01) : retirée par décision projet. Ce paramètre, vide par défaut,
     * permet de la rétablir sans changement de code si le Hub l'exige.
     */
    public record ColonneSupplementaire(String nom, String valeur) {}

    public record Conversion(BigDecimal diviseurMontant, String indicatifTelephone) {
        public Conversion {
            diviseurMontant = diviseurMontant == null ? new BigDecimal("1000") : diviseurMontant;
            indicatifTelephone = indicatifTelephone == null ? "+212" : indicatifTelephone;
        }
    }

    /** Tables de correspondance du § 7 de la fiche. TODO PO-08 : codes produit CM, CP, CP_SG, LA. */
    public record Transco(Map<String, String> typeImpaye, Map<String, String> clientType, Map<String, String> typeProduit) {
        public Transco {
            typeImpaye = typeImpaye == null ? ordered("ECH", "ECHEANCE", "FIR", "INTERET", "FRS", "FRAIS", "APU", "AUTRE") : typeImpaye;
            clientType = clientType == null ? ordered("PP", "PHYSIQUE", "PM", "MORAL") : clientType;
            typeProduit = typeProduit == null ? ordered("CA", "AUTO") : typeProduit;
        }
        private static Map<String, String> ordered(String... kv) {
            Map<String, String> m = new LinkedHashMap<>();
            for (int i = 0; i < kv.length; i += 2) m.put(kv[i], kv[i + 1]);
            return m;
        }
    }

    /* ---------------- Pattern 3 – Batch CSV (SFTP / CFT) ---------------- */
    public record BatchCsv(@NotNull Transport transport, Sftp sftp, Cft cft, Retry retry) {
        public enum Transport { SFTP, CFT }
        public BatchCsv { retry = retry == null ? new Retry(null, null) : retry; }
    }

    /** SFTP du Hub : authentification par clé dédiée (§ 10). Répertoires : TODO PO-07. */
    public record Sftp(String host, Integer port, String user, Path cleePrivee, String passphrase, String password,
                       String empreinteHote, String repertoireDepot, String repertoireRetours, Duration timeout) {
        public Sftp {
            port = port == null ? 22 : port;
            repertoireDepot = repertoireDepot == null ? "/in/impayes" : repertoireDepot;
            repertoireRetours = repertoireRetours == null ? "/out/impayes" : repertoireRetours;
            timeout = timeout == null ? Duration.ofSeconds(30) : timeout;
        }
    }

    /**
     * Axway Transfer CFT : envoi par la commande {@code CFTUTL SEND}. Jetons des arguments :
     * {fichier} {nom} {part} {idf} {parm}. Les retours du Hub sont reçus par CFT dans {@code repertoireReception}.
     */
    public record Cft(String commande, List<String> arguments, String part, String idf, String parm,
                      Path repertoireReception, Duration timeout) {
        public Cft {
            commande = commande == null ? "CFTUTL" : commande;
            arguments = arguments == null ? List.of("SEND", "PART={part}", "IDF={idf}", "FNAME={fichier}", "NFNAME={nom}", "PARM={parm}") : arguments;
            parm = parm == null ? "FIMP01" : parm;
            timeout = timeout == null ? Duration.ofMinutes(5) : timeout;
        }
    }

    /* ---------------- Pattern 1 – RabbitMQ JSON (connexion : spring.rabbitmq.*) ---------------- */
    public record Rabbitmq(String exchange, String typeExchange, String routingKey, Integer tailleLot,
                           String fileRetours, Boolean declarer, Duration delaiConfirmation, Retry retry) {
        public Rabbitmq {
            exchange = exchange == null ? "hub.paiement.impayes" : exchange;
            typeExchange = typeExchange == null ? "topic" : typeExchange;
            routingKey = routingKey == null ? "impayes.photo" : routingKey;
            tailleLot = tailleLot == null ? 500 : tailleLot;
            fileRetours = fileRetours == null ? "fimp01.impayes.retours" : fileRetours;
            declarer = declarer == null ? Boolean.TRUE : declarer;
            delaiConfirmation = delaiConfirmation == null ? Duration.ofSeconds(30) : delaiConfirmation;
            retry = retry == null ? new Retry(null, null) : retry;
        }
    }

    /* ---------------- Pattern 2 – API REST JSON synchrone ---------------- */
    public record Rest(String urlBase, Chemins chemins, Integer tailleLot, Duration timeout, Auth auth, Retry retry) {
        public Rest {
            chemins = chemins == null ? new Chemins(null, null, null) : chemins;
            tailleLot = tailleLot == null ? 500 : tailleLot;
            timeout = timeout == null ? Duration.ofSeconds(60) : timeout;
            auth = auth == null ? new Auth(Auth.Type.AUCUNE, null, null, null, null, null, null) : auth;
            retry = retry == null ? new Retry(null, null) : retry;
        }
    }

    public record Chemins(String photo, String lot, String cloture) {
        public Chemins {
            photo = photo == null ? "/api/v1/impayes/photos/{dateArrete}" : photo;
            lot = lot == null ? "/api/v1/impayes/photos/{dateArrete}/lots/{sequence}" : lot;
            cloture = cloture == null ? "/api/v1/impayes/photos/{dateArrete}/cloture" : cloture;
        }
    }

    public record Auth(Type type, String jeton, String enteteCle, String urlJeton, String clientId, String clientSecret, String scope) {
        public enum Type { AUCUNE, BEARER, CLE_API, OAUTH2 }
    }

    public record Archive(Integer retentionJours) {
        public Archive { retentionJours = retentionJours == null ? 90 : retentionJours; }
    }

    public record Supervision(String webhookAlerte, Double seuilRejet) {
        public Supervision { seuilRejet = seuilRejet == null ? 0.05 : seuilRejet; }
    }
}
