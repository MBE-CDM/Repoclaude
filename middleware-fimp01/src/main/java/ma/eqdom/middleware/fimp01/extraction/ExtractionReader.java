package ma.eqdom.middleware.fimp01.extraction;

import ma.eqdom.middleware.fimp01.config.Attente;
import ma.eqdom.middleware.fimp01.config.Fimp01Properties;
import ma.eqdom.middleware.fimp01.job.SuiviPhoto;
import ma.eqdom.middleware.fimp01.mapping.Conversions;
import ma.eqdom.middleware.fimp01.supervision.CodeErreur;
import ma.eqdom.middleware.fimp01.supervision.Fimp01Exception;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.batch.item.ExecutionContext;
import org.springframework.batch.item.ItemStreamReader;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.ResultSetMetaData;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Lecture en curseur (streaming, fetchSize) du résultat d'extraction CI-IMP-A – jamais toute la photo en mémoire.
 * L'exécution de la requête est retentée avec back-off (1, 3, 9 min par défaut) ; échec final : E001.
 * La structure du résultat est contrôlée (alias du contrat) et la somme des restants dus est calculée
 * à la source pour la réconciliation avant dépôt.
 */
public class ExtractionReader implements ItemStreamReader<LigneInfocentre> {
    private static final Logger LOG = LoggerFactory.getLogger(ExtractionReader.class);
    private final DataSource ds;
    private final RequeteSql requetes;
    private final Fimp01Properties props;
    private final Attente attente;
    private final SuiviPhoto suivi;
    private Connection cx;
    private PreparedStatement st;
    private ResultSet rs;
    private List<String> colonnes;

    public ExtractionReader(DataSource ds, RequeteSql requetes, Fimp01Properties props, Attente attente, SuiviPhoto suivi) {
        this.ds = ds; this.requetes = requetes; this.props = props; this.attente = attente; this.suivi = suivi;
    }

    @Override
    public void open(ExecutionContext ctx) {
        var p = requetes.extraction(suivi.dateArrete());
        var retry = props.extraction().retry();
        for (int tentative = 1; ; tentative++) {
            try {
                executer(p);
                LOG.info("Requête d'extraction exécutée (tentative {}) : {}", tentative, p.sql().replaceAll("\\s+", " "));
                return;
            } catch (RuntimeException e) {
                fermer();
                throw e;
            } catch (SQLException e) {
                fermer();
                if (tentative >= retry.tentatives()) throw new Fimp01Exception(CodeErreur.E001, "Extraction Infocentre en échec après " + tentative + " tentatives : " + e.getMessage(), e);
                LOG.warn("Extraction en échec (tentative {}/{}) : {} – nouvelle tentative dans {}", tentative, retry.tentatives(), e.getMessage(), retry.delai(tentative));
                try { attente.attendre(retry.delai(tentative)); } catch (InterruptedException ie) { Thread.currentThread().interrupt(); throw new Fimp01Exception(CodeErreur.E001, "interrompu"); }
            }
        }
    }

    private void executer(RequeteSql.Preparee p) throws SQLException {
        cx = ds.getConnection();
        cx.setReadOnly(true);
        cx.setAutoCommit(false); // nécessaire au curseur côté serveur (PostgreSQL) ; aucune écriture n'est faite
        st = cx.prepareStatement(p.sql(), ResultSet.TYPE_FORWARD_ONLY, ResultSet.CONCUR_READ_ONLY);
        st.setFetchSize(props.extraction().fetchSize());
        for (int i = 0; i < p.parametres().length; i++) st.setObject(i + 1, p.parametres()[i]);
        rs = st.executeQuery();
        ResultSetMetaData md = rs.getMetaData();
        colonnes = new ArrayList<>();
        for (int i = 1; i <= md.getColumnCount(); i++) colonnes.add(md.getColumnLabel(i).toUpperCase(Locale.ROOT));
        List<String> manquantes = LigneInfocentre.COLONNES.stream().filter(c -> !colonnes.contains(c)).toList();
        if (!manquantes.isEmpty()) throw new Fimp01Exception(CodeErreur.E001, "résultat non conforme au CI-IMP-A, alias absents : " + manquantes);
    }

    @Override
    public LigneInfocentre read() {
        try {
            if (!rs.next()) return null;
            Map<String, Object> v = new HashMap<>(colonnes.size() * 2);
            for (int i = 0; i < colonnes.size(); i++) v.put(colonnes.get(i), rs.getObject(i + 1));
            LigneInfocentre l = new LigneInfocentre(v);
            suivi.ligneExtraite(montantSource(l));
            return l;
        } catch (SQLException e) {
            throw new Fimp01Exception(CodeErreur.E001, "Lecture du curseur d'extraction interrompue : " + e.getMessage(), e);
        }
    }

    /** Restant dû calculé directement depuis la source (réconciliation indépendante du mapping). */
    private java.math.BigDecimal montantSource(LigneInfocentre l) {
        try { var m = Conversions.montant(l.get("RSTRGL"), props.conversion().diviseurMontant()); return m == null ? java.math.BigDecimal.ZERO : m; }
        catch (Conversions.ConversionException e) { return java.math.BigDecimal.ZERO; }
    }

    @Override public void update(ExecutionContext ctx) {}

    @Override public void close() { fermer(); }

    private void fermer() {
        try { if (rs != null) rs.close(); } catch (SQLException ignored) {}
        try { if (st != null) st.close(); } catch (SQLException ignored) {}
        try { if (cx != null) { cx.rollback(); cx.close(); } } catch (SQLException ignored) {}
        rs = null; st = null; cx = null;
    }
}
