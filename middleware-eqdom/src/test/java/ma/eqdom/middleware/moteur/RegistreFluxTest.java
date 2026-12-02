package ma.eqdom.middleware.moteur;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Path;

import static org.assertj.core.api.Assertions.assertThat;

/** Un flux importé qui porte le code d'un flux livré le remplace : c'est signalé, et réversible. */
class RegistreFluxTest {
    @TempDir Path dir;

    @Test void importRemplacantLaVersionLivreePuisRetour() {
        var registre = new RegistreFlux(dir);
        assertThat(registre.origine("FPAY01")).isEqualTo("LIVRE");
        var livree = registre.get("FPAY01").orElseThrow();
        var importee = RegistreFlux.lire(RegistreFlux.ecrire(livree).replace("statut: VALIDE", "statut: BROUILLON"));
        registre.enregistrer(importee);
        assertThat(registre.origine("FPAY01")).isEqualTo("IMPORTE_REMPLACE_LIVRE");
        assertThat(registre.get("FPAY01").orElseThrow().statut()).isEqualTo("BROUILLON");
        assertThat(new RegistreFlux(dir).origine("FPAY01")).as("après redémarrage").isEqualTo("IMPORTE_REMPLACE_LIVRE");

        assertThat(registre.supprimerImport("FPAY01")).isTrue();
        assertThat(registre.origine("FPAY01")).isEqualTo("LIVRE");
        assertThat(registre.get("FPAY01").orElseThrow().statut()).isEqualTo("VALIDE");
    }
}
