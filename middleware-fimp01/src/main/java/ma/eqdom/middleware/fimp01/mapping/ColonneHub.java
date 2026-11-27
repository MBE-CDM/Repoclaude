package ma.eqdom.middleware.fimp01.mapping;

import java.util.Arrays;
import java.util.List;

/**
 * Colonnes du fichier attendu par le Hub (CI-IMP-B), dans l'ordre strict, avec le nom et la casse exacts
 * (ex. {@code Client_type}). La 28e colonne (PO-01) est retirée par décision projet ; elle peut être
 * rétablie par {@code fimp01.fichier.colonne-supplementaire} (voir {@link EnteteHub}).
 */
public enum ColonneHub {
    ID_IMPAYE("id_impaye", Obligation.O),
    NUMERO_ECHEANCE("numero_echeance", Obligation.O),
    NUMERO_CONTRAT("numero_contrat", Obligation.O),
    DOSSIER("dossier", Obligation.O),
    MONTANT_INITIAL_ECHEANCE("montant_initial_echeance", Obligation.O),
    MONTANT_DEJA_PAYE("montant_deja_paye", Obligation.O),
    MONTANT_RESTANT_DU("montant_restant_du", Obligation.O),
    DATE_ECHEANCE("date_echeance", Obligation.O),
    NB_JOURS_IMPAYE("nb_jours_impaye", Obligation.O),
    DATE_PREMIER_IMPAYE("date_premier_impaye", Obligation.O),
    STATUT_IMPAYE("statut_impaye", Obligation.O),
    TYPE_IMPAYE("type_impaye", Obligation.O),
    TYPE_PRODUIT("type_produit", Obligation.O),
    CLIENT_NOM("client_nom", Obligation.C_PHYSIQUE),
    CLIENT_PRENOM("client_prenom", Obligation.C_PHYSIQUE),
    CLIENT_RS("client_rs", Obligation.C_MORAL),
    CLIENT_TYPE("Client_type", Obligation.O),
    CLIENT_CIN("client_cin", Obligation.O),
    CLIENT_RC("client_rc", Obligation.C_MORAL),
    CLIENT_CENTRE_RC("client_centre_rc", Obligation.C_MORAL),
    RIB_PRINCIPAL_CLIENT("rib_principal_client", Obligation.O),
    EMAIL("email", Obligation.O),
    TELEPHONE("telephone", Obligation.O),
    CODE_AGENT_COMMERCIAL("code_agent_commercial", Obligation.O),
    AGENCE_ORIGINE_CONTRAT("agence_origine_contrat", Obligation.O),
    DATE_SIGNATURE_CONTRAT("date_signature_contrat", Obligation.O),
    RIB("rib", Obligation.O);

    /** O = obligatoire ; C_PHYSIQUE / C_MORAL = obligatoire selon Client_type. */
    public enum Obligation { O, C_PHYSIQUE, C_MORAL }

    public final String nom;
    public final Obligation obligation;

    ColonneHub(String nom, Obligation obligation) { this.nom = nom; this.obligation = obligation; }

    /** Les 27 noms de colonnes, dans l'ordre – constante unique partagée par le writer, le lecteur et les tests. */
    public static final List<String> NOMS = Arrays.stream(values()).map(c -> c.nom).toList();
}
