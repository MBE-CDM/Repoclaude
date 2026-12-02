package ma.eqdom.middleware.moteur.modele;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.List;
import java.util.Map;

/**
 * Définition déclarative d'un flux (une fiche unitaire = un fichier flux/&lt;CODE&gt;.yml).
 * Un flux = connecteur d'entrée (CI-A) + contrôles + mapping/transcodifications + connecteur de sortie (CI-B).
 */
@JsonIgnoreProperties(ignoreUnknown = true)
@JsonInclude(JsonInclude.Include.NON_NULL)
public record DefinitionFlux(
        String code,
        String libelle,
        String version,
        String fiche,
        /** VALIDE (relu) ou BROUILLON (généré par l'import d'une fiche, à relire). */
        String statut,
        Pattern pattern,
        Entree entree,
        Sortie sortie,
        /** Mapping vers les colonnes du fichier ou le corps du message de sortie (hors étapes API). */
        List<RegleMapping> mapping,
        /** Tables de correspondance (§ 7) : nom → (clé → valeur). */
        Map<String, Map<String, String>> transcos,
        CodesErreur codesErreur,
        List<ErreurCatalogue> erreurs,
        List<String> champsSensibles,
        List<Exemple> exemples,
        List<String> notes,
        /** Tables de correspondance telles qu'écrites dans la fiche (§ 7), avec leurs libellés : référence documentaire de « transcos ». */
        Map<String, Referentiel> referentiels) {

    /** Constructeur sans référentiels (définitions antérieures). */
    public DefinitionFlux(String code, String libelle, String version, String fiche, String statut, Pattern pattern, Entree entree, Sortie sortie,
                          List<RegleMapping> mapping, Map<String, Map<String, String>> transcos, CodesErreur codesErreur, List<ErreurCatalogue> erreurs,
                          List<String> champsSensibles, List<Exemple> exemples, List<String> notes) {
        this(code, libelle, version, fiche, statut, pattern, entree, sortie, mapping, transcos, codesErreur, erreurs, champsSensibles, exemples, notes, null);
    }

    /**
     * Table de correspondance de la fiche : colonnes et lignes recopiées à l'identique, colonne clé (valeur reçue) et colonne
     * valeur (code transmis). Quand une cellule de la fiche porte plusieurs codes (« CP et CP_SG »), « choix » indique le code retenu.
     */
    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Referentiel(String description, List<String> colonnes, String colonneCle, String colonneValeur,
                              List<List<String>> lignes, Map<String, String> choix, String pointOuvert) {}

    /** Type de connecteur (les trois patterns d'échange + l'extraction SQL). */
    public enum Connecteur { RABBITMQ_JSON, REST_JSON, BATCH_CSV, SQL }

    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Pattern(Connecteur entree, Connecteur sortie, String cardinalite, String description) {}

    /** CI-A : ce que le middleware reçoit. */
    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Entree(Connecteur type, String endpoint, String mode,
                         /** BATCH_CSV : structure du lot reçu. */
                         Lot lot,
                         List<ChampEntree> champs,
                         /** Modèle de la clé de doublon / d'idempotence (ex. {eventId}). */
                         String cleDoublon,
                         /** REJETER : l'unité non conforme est rejetée ; TRANSMETTRE : transmise et journalisée (passe-plat). */
                         String politiqueAnomalie,
                         /** RABBITMQ_JSON : topologie de la fiche (listener du connecteur). */
                         Amqp amqp,
                         /** BATCH_CSV / REST_JSON : répertoire surveillé ou chemin de l'API exposée par le middleware. */
                         String repertoire) {}

    /** Topologie RabbitMQ d'un flux entrant (§ 5 de la fiche). */
    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Amqp(String exchange, String routingKey, String queue, String dlx, String dlq, Integer prefetch) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Lot(String separateur, List<String> colonnes, Boolean trailer, String champSomme) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record ChampEntree(String nom, String type, Boolean obligatoire, Integer longueurMax, Integer longueur,
                              String format, String regex, List<String> valeurs, String obligatoireSi) {}

    /** CI-B : ce que le middleware produit. */
    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Sortie(Connecteur type, String endpoint, String mode,
                         Fichier fichier,
                         /** REST_JSON : appels successifs (1 étape = 1 API). */
                         List<EtapeApi> etapes,
                         /** Compte rendu renvoyé à l'émetteur (ex. FPAY-02). */
                         Fichier compteRendu,
                         /** Réponse du middleware quand il expose une API (ex. FPAY-06). */
                         ReponseExposee reponse,
                         /** BATCH_CSV : répertoire de dépôt chez le destinataire (ex. /in/fpay-01) ; compte rendu : répertoire de retour. */
                         String repertoire) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Fichier(String nom, String separateur, String finDeLigne, Boolean entete,
                          /** Colonnes du compte rendu (pour le fichier principal : le mapping). */
                          List<RegleMapping> colonnes,
                          String trailer, String semaphore) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record EtapeApi(String nom, String methode, String chemin, Map<String, String> entetes,
                           List<RegleMapping> corps,
                           /** Valeurs extraites de la réponse : variable → chemin JSON (ex. depositId → /depositId). */
                           Map<String, String> extraire,
                           Codes codes,
                           /** Code d'erreur de la fiche en cas de rejet fonctionnel de cette étape. */
                           String codeRejet,
                           Integer tentatives,
                           /** Réponse simulée par défaut dans la console. */
                           Simulation simulation) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Codes(List<Integer> succes, List<Integer> rejet, List<Integer> retry) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Simulation(Integer statut, String corps) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record ReponseExposee(Integer statutSucces,
                                 /** Statut HTTP par catégorie : validation, transco, doublon, rejetCible, technique. */
                                 Map<String, Integer> statuts,
                                 List<RegleMapping> corps) {}

    /**
     * Règle de mapping d'un champ cible. La valeur vient (par ordre de priorité) de : constante, modele, source.
     * Les transformations s'appliquent ensuite, dans l'ordre. Une condition fausse donne une valeur vide.
     */
    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record RegleMapping(String cible, String source, String modele, String constante,
                               List<String> transformations, String condition,
                               /** Type JSON en sortie : STRING (défaut), NUMBER, INTEGER. */
                               String type,
                               Boolean obligatoire,
                               /** Obligatoire seulement si cette condition est vraie (ex. $Client_type == PHYSIQUE). */
                               String obligatoireSi,
                               String description) {}

    /** Codes d'erreur de la fiche à utiliser pour chaque catégorie de contrôle technique. */
    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record CodesErreur(String structure, String obligatoire, String format, String transco, String doublon,
                              String technique, String lot, String trailer, String deploiement) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record ErreurCatalogue(String code, String niveau, String cause, String traitement, String rejeu) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Exemple(String nom, String origine, String entree, List<SortieAttendue> sortiesAttendues,
                          Map<String, String> options) {}

    /** Sortie attendue (tirée de la fiche) : nom de la sortie produite (ex. lot, A1#1) et contenu. */
    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record SortieAttendue(String sortie, String contenu) {}
}
