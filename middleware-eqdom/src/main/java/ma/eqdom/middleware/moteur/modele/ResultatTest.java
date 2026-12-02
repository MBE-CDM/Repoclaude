package ma.eqdom.middleware.moteur.modele;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** Résultat d'une exécution de test d'un flux dans la console (rien n'est envoyé : systèmes cibles simulés). */
@JsonInclude(JsonInclude.Include.NON_EMPTY)
public class ResultatTest {
    public String flux;
    public String pattern;
    /** OK, OK_AVEC_ANOMALIES, REJETE, ECHEC. */
    public String statut;
    public String resume;
    public final List<Etape> etapes = new ArrayList<>();
    public final List<Unite> unites = new ArrayList<>();
    public final List<Sortie> sorties = new ArrayList<>();
    public final List<Comparaison> comparaisons = new ArrayList<>();
    public Map<String, Object> compteurs;

    /** Étape du traitement (réception, contrôles, mapping, génération, livraison…). */
    public record Etape(String nom, String statut, String detail) {}

    /** Erreur ou anomalie avec le code de la fiche. */
    public record Anomalie(String code, String champ, String message) {}

    /** Ligne de trace du mapping : comment chaque champ cible a été obtenu. */
    public record Trace(String cible, String source, String valeurSource, String regle, String valeur, String anomalie) {}

    /** Une unité traitée : message, ligne de lot, requête, ligne SQL. */
    @JsonInclude(JsonInclude.Include.NON_EMPTY)
    public static class Unite {
        public int numero;
        public String identifiant;
        /** ACCEPTE, REJETE, DOUBLON, TRANSMIS_AVEC_ANOMALIES, TRAITE, A_REJOUER. */
        public String statut;
        public String code;
        public String message;
        public final List<Anomalie> anomalies = new ArrayList<>();
        public final List<Trace> trace = new ArrayList<>();
    }

    /** Ce que le middleware produit : fichier, sémaphore, appel API, message, réponse à l'appelant. */
    @JsonInclude(JsonInclude.Include.NON_EMPTY)
    public static class Sortie {
        public String nom;
        public String type;
        public String destination;
        public Map<String, String> entetes;
        public String contenu;
        public Integer statutSimule;
        public String reponseSimulee;
        public String commentaire;
    }

    public record Comparaison(String sortie, boolean identique, String attendu, String obtenu, String difference) {}

    public void etape(String nom, String statut, String detail) { etapes.add(new Etape(nom, statut, detail)); }
}
