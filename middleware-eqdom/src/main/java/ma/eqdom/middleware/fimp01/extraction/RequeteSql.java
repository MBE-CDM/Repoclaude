package ma.eqdom.middleware.fimp01.extraction;

import ma.eqdom.middleware.fimp01.config.Fimp01Properties;
import org.springframework.core.io.ResourceLoader;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterUtils;
import org.springframework.jdbc.core.namedparam.ParsedSql;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Requêtes versionnées dans des fichiers .sql. Les noms physiques des tables (PO-06) sont injectés depuis la
 * configuration après validation stricte d'identifiant ; toutes les VALEURS sont des paramètres liés
 * (:dateArrete, :codesSociete – liste développée).
 */
@Component
public class RequeteSql {
    private static final Pattern IDENTIFIANT = Pattern.compile("^[A-Za-z_][A-Za-z0-9_$#]{0,127}(\\.[A-Za-z_][A-Za-z0-9_$#]{0,127})?$");
    private final Fimp01Properties props;
    private final ResourceLoader resources;

    public RequeteSql(Fimp01Properties props, ResourceLoader resources) { this.props = props; this.resources = resources; }

    public record Preparee(String sql, Object[] parametres) {}

    public Preparee extraction(LocalDate dateArrete) { return preparer(props.extraction().requete(), dateArrete); }

    public Preparee disponibilite(LocalDate dateArrete) { return preparer(props.extraction().requeteDisponibilite(), dateArrete); }

    Preparee preparer(String ressource, LocalDate dateArrete) {
        String sql = charger(ressource);
        var i = props.infocentre();
        for (var e : Map.of("table-impayes", i.tableImpayes(), "table-contrat", i.tableContrat(), "table-tiers", i.tableTiers()).entrySet()) {
            if (!IDENTIFIANT.matcher(e.getValue()).matches()) throw new IllegalStateException("Nom de table invalide pour " + e.getKey() + " : " + e.getValue());
            sql = sql.replace("${" + e.getKey() + "}", e.getValue());
        }
        // DATEXT est un 9(8) numérique SSAAMMJJ.
        var params = new MapSqlParameterSource()
                .addValue("dateArrete", Long.parseLong(dateArrete.format(DateTimeFormatter.BASIC_ISO_DATE)))
                .addValue("codesSociete", props.extraction().codesSociete());
        ParsedSql parsed = NamedParameterUtils.parseSqlStatement(sql);
        // Les listes (IN) sont développées en autant de « ? » : on aplatit les valeurs dans le même ordre.
        java.util.List<Object> valeurs = new java.util.ArrayList<>();
        for (Object v : NamedParameterUtils.buildValueArray(parsed, params, null)) {
            if (v instanceof java.util.Collection<?> c) valeurs.addAll(c); else valeurs.add(v);
        }
        return new Preparee(NamedParameterUtils.substituteNamedParameters(parsed, params), valeurs.toArray());
    }

    private String charger(String ressource) {
        try (var in = resources.getResource(ressource).getInputStream()) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8).trim().replaceFirst(";\\s*$", "");
        } catch (IOException e) {
            throw new UncheckedIOException("Requête introuvable : " + ressource, e);
        }
    }
}
