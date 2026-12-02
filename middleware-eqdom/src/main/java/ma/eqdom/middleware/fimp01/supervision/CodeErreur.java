package ma.eqdom.middleware.fimp01.supervision;

/** Catalogue des codes d'erreur FIMP01 (fiche § 9). */
public enum CodeErreur {
    E001("Extraction", "Infocentre non chargé, indisponible ou erreur SQL (NACK)", "Retry back-off puis arrêt sans dépôt, alerte", "Relance du job sur la même date", 10),
    E002("Extraction", "Extraction sans ligne", "Aucun fichier déposé, alerte", "Relance après analyse", 11),
    E003("Ligne", "Champ obligatoire absent ou structure non conforme", "Ligne transmise, journalisée", "Correction à la source, fichier suivant", 0),
    E004("Ligne", "Valeur absente d'une table de correspondance", "Ligne transmise sans valeur, journalisée", "Après mise à jour de la table", 0),
    E005("Fichier", "Échec de génération ou réconciliation en écart", "Retry, alerte", "Régénération", 12),
    E006("Fichier", "Transport vers le Hub indisponible ou refusé (NACK)", "3 tentatives, alerte ; photo conservée", "Redépôt à l'identique", 13),
    E007("Hub", "Lignes rejetées par le Hub", "Retours récupérés et journalisés, alerte si seuil", "Correction à la source, photo suivante", 14);

    public final String niveau, cause, traitement, rejeu;
    public final int codeSortie;

    CodeErreur(String niveau, String cause, String traitement, String rejeu, int codeSortie) {
        this.niveau = niveau; this.cause = cause; this.traitement = traitement; this.rejeu = rejeu; this.codeSortie = codeSortie;
    }

    public String complet() { return "FIMP01-" + name(); }
}
