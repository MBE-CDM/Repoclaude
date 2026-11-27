package ma.eqdom.middleware.fimp01.mapping;

import ma.eqdom.middleware.fimp01.config.Fimp01Properties;
import ma.eqdom.middleware.fimp01.controle.Anomalie;
import ma.eqdom.middleware.fimp01.controle.ControlePresence;
import ma.eqdom.middleware.fimp01.extraction.LigneInfocentre;
import ma.eqdom.middleware.fimp01.supervision.CodeErreur;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.EnumMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Function;

import static ma.eqdom.middleware.fimp01.mapping.ColonneHub.*;

/**
 * Table de correspondance champ à champ CI-IMP-A → CI-IMP-B (fiche § 6), déclarative : une règle par colonne,
 * dans l'ordre du CI Hub. Fonction pure : même ligne source ⇒ même ligne Hub (idempotence RT08).
 */
public class MapperImpaye {

    /** Règle d'une colonne : source documentaire (traçabilité) et transformation. */
    public record Regle(String source, Function<Calcul, String> transformation) {}

    private final Fimp01Properties props;
    private final Transcodeur transco;
    private final Map<ColonneHub, Regle> table;

    public MapperImpaye(Fimp01Properties props) {
        this.props = props;
        this.transco = new Transcodeur(props.transco());
        Map<ColonneHub, Regle> t = new EnumMap<>(ColonneHub.class);
        t.put(ID_IMPAYE, new Regle("NUMCNT-NUMECH-TYPECH", c -> c.numcnt.isEmpty() || c.numech.isEmpty() || c.typech.isEmpty() ? "" : c.numcnt + "-" + c.numech + "-" + c.typech));
        t.put(NUMERO_ECHEANCE, new Regle("'ECH-' + AAAA(DATECH) + '-' + NUMECH (4 chiffres min.)", c -> c.datech == null || c.numech.isEmpty() ? "" : "ECH-" + c.datech.getYear() + "-" + padGauche(c.numech, 4)));
        t.put(NUMERO_CONTRAT, new Regle("NUMCNT", c -> c.numcnt));
        t.put(DOSSIER, new Regle("réf. contrat", c -> c.texte("DOSSIER")));
        t.put(MONTANT_INITIAL_ECHEANCE, new Regle("MNTIMP ÷ 1000 (PO-04)", c -> Conversions.format(c.mntimp)));
        t.put(MONTANT_DEJA_PAYE, new Regle("MNTREG ÷ 1000", c -> Conversions.format(c.mntreg)));
        t.put(MONTANT_RESTANT_DU, new Regle("RSTRGL ÷ 1000", c -> Conversions.format(c.rstrgl)));
        t.put(DATE_ECHEANCE, new Regle("DATECH", c -> Conversions.iso(c.datech)));
        t.put(NB_JOURS_IMPAYE, new Regle("max(0, DATEXT − DATECH) (PO-05)", c -> c.vue("NB_JOURS_IMPAYE") != null ? c.vue("NB_JOURS_IMPAYE") : ExpressionsExtraction.nbJours(c.datext, c.datech)));
        t.put(DATE_PREMIER_IMPAYE, new Regle("DATIMP", c -> Conversions.iso(c.date("DATIMP"))));
        t.put(STATUT_IMPAYE, new Regle("MNTREG, RSTRGL (PO-05)", c -> c.vue("STATUT_IMPAYE") != null ? c.vue("STATUT_IMPAYE") : ExpressionsExtraction.statut(c.mntreg, c.rstrgl)));
        t.put(TYPE_IMPAYE, new Regle("TYPECH (ATYPEC si DDT) – transco", Calcul::typeImpaye));
        t.put(TYPE_PRODUIT, new Regle("réf. contrat – transco produit", c -> c.transco(TYPE_PRODUIT, "CODE_PRODUIT", transco::typeProduit)));
        t.put(CLIENT_NOM, new Regle("réf. tiers ; vide si MORAL", c -> c.moral() ? "" : c.texte("NOM")));
        t.put(CLIENT_PRENOM, new Regle("réf. tiers ; vide si MORAL", c -> c.moral() ? "" : c.texte("PRENOM")));
        t.put(CLIENT_RS, new Regle("réf. tiers ; vide si PHYSIQUE", c -> c.physique() ? "" : c.texte("RAISON_SOCIALE")));
        t.put(CLIENT_TYPE, new Regle("réf. tiers – transco PP/PM", c -> c.clientType));
        t.put(CLIENT_CIN, new Regle("réf. tiers", c -> c.texte("CIN")));
        t.put(CLIENT_RC, new Regle("réf. tiers ; vide si PHYSIQUE", c -> c.physique() ? "" : c.texte("RC")));
        t.put(CLIENT_CENTRE_RC, new Regle("réf. tiers ; vide si PHYSIQUE", c -> c.physique() ? "" : c.texte("CENTRE_RC")));
        t.put(RIB_PRINCIPAL_CLIENT, new Regle("réf. tiers", c -> c.texte("RIB_PRINCIPAL")));
        t.put(EMAIL, new Regle("réf. tiers", c -> c.texte("EMAIL")));
        t.put(TELEPHONE, new Regle("réf. tiers – format international (+212)", c -> Conversions.telephone(c.texte("TELEPHONE"), props.conversion().indicatifTelephone())));
        t.put(CODE_AGENT_COMMERCIAL, new Regle("réf. contrat", c -> c.texte("CODE_AGENT")));
        t.put(AGENCE_ORIGINE_CONTRAT, new Regle("réf. contrat", c -> c.texte("AGENCE_ORIGINE")));
        t.put(DATE_SIGNATURE_CONTRAT, new Regle("réf. contrat – AAAAMMJJ → yyyy-MM-dd", c -> Conversions.iso(c.date("DATE_SIGNATURE"))));
        t.put(RIB, new Regle("réf. contrat – RIB de prélèvement", c -> c.texte("RIB_PRELEVEMENT")));
        if (t.size() != ColonneHub.values().length) throw new IllegalStateException("Table de mapping incomplète");
        this.table = Collections.unmodifiableMap(t);
    }

    public Map<ColonneHub, Regle> table() { return table; }

    public LigneHub mapper(LigneInfocentre source, long numeroLigne) {
        Calcul c = new Calcul(source, numeroLigne);
        Map<ColonneHub, String> v = new EnumMap<>(ColonneHub.class);
        for (ColonneHub col : ColonneHub.values()) v.put(col, table.get(col).transformation().apply(c));
        List<Anomalie> anomalies = new ArrayList<>(c.anomalies);
        anomalies.addAll(ControlePresence.controler(v, c.anomalies, numeroLigne));
        String id = v.get(ID_IMPAYE), ne = v.get(NUMERO_ECHEANCE);
        return new LigneHub(v, anomalies.stream().map(a -> a.avecIdentifiants(id, ne)).toList(), numeroLigne);
    }

    private static String padGauche(String s, int n) { return s.length() >= n ? s : "0".repeat(n - s.length()) + s; }

    /** Valeurs intermédiaires d'une ligne ; chaque conversion en échec donne une colonne vide et une anomalie E003. */
    public final class Calcul {
        final LigneInfocentre l;
        final long numeroLigne;
        final List<Anomalie> anomalies = new ArrayList<>();
        final String numcnt, numech, typech, clientType;
        final LocalDate datech, datext;
        final BigDecimal mntimp, mntreg, rstrgl;

        Calcul(LigneInfocentre l, long numeroLigne) {
            this.l = l; this.numeroLigne = numeroLigne;
            numcnt = Conversions.sansZerosTete(l.get("NUMCNT"));
            numech = Conversions.sansZerosTete(l.get("NUMECH"));
            typech = Conversions.texte(l.get("TYPECH"));
            datech = date("DATECH", DATE_ECHEANCE.nom);
            datext = date("DATEXT", NB_JOURS_IMPAYE.nom);
            BigDecimal div = props.conversion().diviseurMontant();
            mntimp = montant("MNTIMP", MONTANT_INITIAL_ECHEANCE.nom, div);
            mntreg = montant("MNTREG", MONTANT_DEJA_PAYE.nom, div);
            rstrgl = montant("RSTRGL", MONTANT_RESTANT_DU.nom, div);
            clientType = transco(CLIENT_TYPE, "NATURE_PERSONNE", transco::clientType);
        }

        String texte(String alias) { return Conversions.texte(l.get(alias)); }

        String vue(String alias) {
            Object o = l.get(alias);
            return Conversions.vide(o) ? null : Conversions.texte(o instanceof BigDecimal b ? b.toPlainString() : o);
        }

        boolean physique() { return "PHYSIQUE".equals(clientType); }
        boolean moral() { return "MORAL".equals(clientType); }

        LocalDate date(String alias) { return date(alias, champCible(alias)); }

        private LocalDate date(String alias, String champ) {
            try { return Conversions.date(l.get(alias)); }
            catch (Conversions.ConversionException e) { anomalie(CodeErreur.E003, champ, alias + " : " + e.getMessage()); return null; }
        }

        private BigDecimal montant(String alias, String champ, BigDecimal div) {
            try { return Conversions.montant(l.get(alias), div); }
            catch (Conversions.ConversionException e) { anomalie(CodeErreur.E003, champ, alias + " : " + e.getMessage()); return null; }
        }

        String transco(ColonneHub col, String alias, Function<String, java.util.Optional<String>> f) {
            String code = Conversions.texte(l.get(alias)).trim().toUpperCase(Locale.ROOT);
            if (code.isEmpty()) return "";
            return f.apply(code).orElseGet(() -> { anomalie(CodeErreur.E004, col.nom, alias + " « " + code + " » absent de la table de correspondance"); return ""; });
        }

        String typeImpaye() {
            if (!Transcodeur.DECHEANCE_DU_TERME.equals(typech)) return transco(TYPE_IMPAYE, "TYPECH", transco::typeImpaye);
            String avant = Conversions.texte(l.get("ATYPEC")).trim();
            if (avant.isEmpty()) { anomalie(CodeErreur.E003, TYPE_IMPAYE.nom, "ATYPEC absent pour une déchéance du terme (DDT)"); return ""; }
            return transco(TYPE_IMPAYE, "ATYPEC", transco::typeImpaye);
        }

        void anomalie(CodeErreur code, String champ, String message) { anomalies.add(new Anomalie(code, champ, message, numeroLigne, null, null)); }

        private String champCible(String alias) {
            return switch (alias) { case "DATIMP" -> DATE_PREMIER_IMPAYE.nom; case "DATE_SIGNATURE" -> DATE_SIGNATURE_CONTRAT.nom; default -> alias; };
        }
    }
}
