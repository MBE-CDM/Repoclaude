package ma.eqdom.middleware.moteur;

import ma.eqdom.middleware.moteur.modele.DefinitionFlux;
import ma.eqdom.middleware.moteur.modele.ResultatTest;
import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** Chaque exemple de fiche portant une sortie attendue doit produire exactement cette sortie (non-régression des fiches). */
class ExemplesFichesTest {
    static final RegistreFlux REGISTRE = new RegistreFlux(null);

    static ResultatTest executer(String flux, String exemple, Map<String, String> extra) {
        DefinitionFlux d = REGISTRE.get(flux).orElseThrow();
        var ex = d.exemples().stream().filter(e -> e.nom().equals(exemple)).findFirst().orElseThrow();
        Map<String, String> o = new HashMap<>(ex.options() == null ? Map.of() : ex.options());
        o.put("exemple", ex.nom());
        o.putAll(extra);
        return new MoteurTest(d, o).executer(ex.entree());
    }

    @Test void lesCinqFluxSontCharges() {
        assertThat(REGISTRE.tous()).extracting(DefinitionFlux::code).containsExactly("FIMP01", "FPAY01", "FPAY02", "FPAY05", "FPAY06");
    }

    @Test void chaqueExempleDeFicheProduitLaSortieAttendue() {
        for (DefinitionFlux d : REGISTRE.tous()) {
            for (var ex : d.exemples()) {
                if (ex.sortiesAttendues() == null) continue;
                ResultatTest r = executer(d.code(), ex.nom(), Map.of());
                assertThat(r.comparaisons).as(d.code() + " / " + ex.nom() + " : " + r.resume).hasSize(ex.sortiesAttendues().size());
                for (var c : r.comparaisons) assertThat(c.identique()).as(d.code() + " " + c.sortie() + " : " + c.difference() + "\nobtenu :\n" + c.obtenu()).isTrue();
            }
        }
    }
}
